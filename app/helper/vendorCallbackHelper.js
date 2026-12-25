import db from '@adonisjs/lucid/services/db';
import Recharge from '#models/recharge';
import { recharge_status } from '../enums/enums.js';
import { IN_PROCESS_MESSAGE, NEEDS_CHECK_MESSAGE, formatLog, isInProcess, parseLog, settleLocked } from './rechargeHelper.js';
import { hmacSha256, readPath, sameSecret } from './textHelper.js';

// ─────────────────────────────────────────────────────────────────────────────
// INCOMING callbacks: vendor → ArcPay24
//
// Every recharge API has its own secret address: /vendor-callback/<key>. The admin gives it to
// the vendor and says which field names that vendor uses (Recharge APIs → Edit).
//
//   Pending  + vendor Success → Success
//   Pending  + vendor Failed  → Failed, refunded
//   Success  + vendor Failed  → Failed, refunded     (the vendor reversed the recharge)
//   Disputed + vendor Failed  → Refunded             (the vendor accepted the dispute)
// Every change also queues our own client's callback (settleLocked → queueWebhook):
// vendor C → ArcPay24 → client Z.
//
// Not done alone, saved as "needs_review" for the admin (API → Callback logs):
//   Failed / Refunded + vendor Success → would charge the client again. It can also be an old
//     callback that arrives late, after the vendor already reversed the recharge.
//   Disputed + vendor Success → can be the first Success callback, sent again.
//   Failed after an admin charged the client again by hand → the admin already decided.
// When the admin then changes the status, the client gets his callback too.
// Sending the same callback twice changes nothing.
// ─────────────────────────────────────────────────────────────────────────────

const [PENDING, SUCCESS, FAILED, DISPUTED, REFUNDED] = recharge_status;

const list = (value) => String(value ?? '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
const cut = (value, max) => (value === null || value === undefined || value === '' || typeof value === 'object' ? null : String(value).slice(0, max));

// The callback's own success / failed codes, or the API's normal codes if none are set.
export const readCallbackStatus = (value, api) => {
    const status = String(value ?? '').trim().toLowerCase();
    if (!status) return null;
    const success = list(api.callback_success_codes).length ? list(api.callback_success_codes) : [...list(api.success_codes), 'success'];
    const failed = list(api.callback_failed_codes).length ? list(api.callback_failed_codes) : [...list(api.failed_codes), 'failed', 'fail'];
    if (success.includes(status) && failed.includes(status)) return null; // wrong setting: can't tell
    if (success.includes(status)) return SUCCESS;
    if (failed.includes(status)) return FAILED;
    return PENDING;
};

// Who is calling? Returns '' when fine, otherwise why it is refused.
export const refuseReason = (api, { ip, rawBody, signature }) => {
    const allowed = list(api.callback_ips);
    if (allowed.length && !allowed.includes(String(ip ?? '').toLowerCase().replace(/^::ffff:/, ''))) return `IP address ${ip} is not in the allowed list`;
    if (api.callback_secret) {
        if (!rawBody) return 'A signed POST is required (a signing secret is set)';
        const sent = String(signature ?? '').trim().toLowerCase().replace(/^sha256=/, '');
        if (!sent) return `Header ${api.callback_signature_header || 'X-Signature'} is missing`;
        if (!sameSecret(sent, hmacSha256(rawBody, api.callback_secret))) return 'Wrong signature';
    }
    return '';
};

// What to do with one callback, for a recharge row that is locked. Changes nothing itself.
const decide = (row, api, callback) => {
    if (isInProcess(row)) return { result: 'deferred', note: 'The recharge is still running. Checked again in a few seconds.' };
    // The app stopped or broke in the middle of this recharge, so we don't know for sure which
    // vendor did it: the saved api_id may be an earlier vendor that had already failed.
    const abandoned = row.status === PENDING && [IN_PROCESS_MESSAGE, NEEDS_CHECK_MESSAGE].includes(row.message);
    const { status } = callback;
    if (!abandoned && row.api_id && Number(row.api_id) !== Number(api.id)) {
        return status === SUCCESS
            ? { result: 'needs_review', note: 'This vendor says Success, but the recharge was finished by another API. Possible double recharge.' }
            : { result: 'no_change', note: 'The recharge was finished by another API.' };
    }
    if (!abandoned && callback.vendor_ref && row.vendor_id && callback.vendor_ref !== row.vendor_id) {
        return { result: 'needs_review', note: `Vendor id ${callback.vendor_ref} is not the saved one (${row.vendor_id}).` };
    }
    if (status === PENDING) return { result: 'no_change', note: `"${callback.vendor_status}" is not one of the success or failed codes.` };
    if (row.status === status || (row.status === REFUNDED && status === FAILED)) {
        if (status === SUCCESS && callback.live_id && !row.live_id) return { result: 'applied', addLiveId: true, note: 'Live id added' };
        return { result: 'duplicate', note: `Already ${row.status}` };
    }
    if (row.status === PENDING) {
        if (abandoned && status === FAILED) return { result: 'needs_review', note: 'The app stopped during this recharge, so another vendor may have been called. Check before refunding.' };
        return { result: 'applied', settle: status, note: status === FAILED ? 'Failed, refunded' : 'Success' };
    }
    if (status === FAILED) { // the recharge is Success or Disputed
        if (parseLog(row.responses).some((entry) => entry?.type === 'admin-change')) {
            return { result: 'needs_review', note: `An admin set this recharge to ${row.status} by hand, vendor now says Failed. No money was moved.` };
        }
        return row.status === DISPUTED
            ? { result: 'applied', settle: REFUNDED, note: 'Dispute accepted by the vendor, refunded' }
            : { result: 'applied', settle: FAILED, note: 'Reversed by the vendor (was Success), refunded' };
    }
    return { result: 'needs_review', note: `Recharge is ${row.status}, vendor now says ${status}. No money was moved.` };
};

// Match a saved callback to its recharge and apply it. Safe to run again.
export const applyCallback = async (callback, api) => {
    const outcome = await db.transaction(async (trx) => {
        const query = Recharge.query({ client: trx }).forUpdate();
        if (callback.our_ref && /^\d{1,18}$/.test(callback.our_ref)) query.where('id', callback.our_ref);
        else if (!callback.our_ref && callback.vendor_ref) query.where('api_id', api.id).where('vendor_id', callback.vendor_ref).orderBy('id', 'desc');
        else return { result: 'not_found', note: callback.our_ref ? `"${callback.our_ref}" is not one of our recharge ids` : 'No recharge id in the callback. Check the field names.' };
        const row = await query.first();
        if (!row) return { result: 'not_found', note: 'No recharge with this id' };
        if (!callback.status) return { result: 'needs_review', rechargeId: row.id, note: 'No readable status in the callback. Check the field names and codes.' };
        const decision = decide(row, api, callback);
        if (decision.result === 'applied') {
            if (callback.live_id) row.live_id = callback.live_id;
            if (callback.vendor_ref) row.vendor_id = callback.vendor_ref;
            if (decision.settle) row.api_id = api.id;
            row.responses = formatLog([...parseLog(row.responses), {
                type: 'vendor-callback', api: api.name, received: callback.payload, time: new Date().toISOString(),
            }]);
            await settleLocked(trx, row, {
                status: decision.settle ?? row.status,
                message: { [SUCCESS]: 'Recharge successful.', [FAILED]: 'Recharge failed.', [REFUNDED]: 'Recharge refunded.' }[decision.settle] ?? row.message,
            });
        }
        return { ...decision, rechargeId: row.id };
    });
    await db.from('vendor_callbacks').where('id', callback.id).update({
        recharge_id: outcome.rechargeId ?? null,
        result: outcome.result,
        note: outcome.note?.slice(0, 255) ?? null,
        processed_at: outcome.result === 'deferred' ? null : new Date(),
    });
    return outcome;
};

const saveCallback = async (values) => {
    const inserted = await db.table('vendor_callbacks').insert({ ...values, created_at: new Date() });
    return Number(Array.isArray(inserted) ? inserted[0] : inserted);
};

// A callback arrived. It is saved first, so it is never lost, then applied.
export const receiveCallback = async (api, { data, rawBody, method, ip, signature }) => {
    const payload = (rawBody && !Object.keys(data).length ? rawBody : JSON.stringify(data)).slice(0, 20000);
    const base = { api_id: api.id, method, ip: cut(ip, 60), payload };
    const refused = refuseReason(api, { ip, rawBody, signature });
    if (refused) {
        await saveCallback({ ...base, result: 'refused', note: refused.slice(0, 255), processed_at: new Date() });
        return { refused };
    }
    const rawStatus = readPath(data, api.callback_status_key || api.status_key);
    const callback = {
        ...base,
        our_ref: cut(readPath(data, api.callback_ref_key), 100),
        vendor_ref: cut(readPath(data, api.callback_vendor_id_key), 100),
        live_id: cut(readPath(data, api.callback_liveid_key), 100),
        vendor_status: cut(rawStatus, 100),
        status: readCallbackStatus(cut(rawStatus, 100), api),
        result: 'deferred', // until it is applied; the worker picks it up if the app stops here
    };
    callback.id = await saveCallback(callback);
    return applyCallback(callback, api);
};

// Callbacks that came while their recharge was still running. Called by the worker.
let applying = false;
export const applyDeferredCallbacks = async () => {
    if (applying) return;
    applying = true;
    try {
        const waiting = await db.from('vendor_callbacks').where('result', 'deferred').orderBy('id').limit(100);
        for (const callback of waiting) {
            try {
                const api = await db.from('recharge_apis').where('id', callback.api_id).first();
                if (api) await applyCallback(callback, api);
                else await db.from('vendor_callbacks').where('id', callback.id).update({ result: 'not_found', note: 'The API was deleted', processed_at: new Date() });
            }
            catch (error) {
                console.error('[vendor-callback]', callback.id, error.message);
            }
        }
    }
    finally {
        applying = false;
    }
};
