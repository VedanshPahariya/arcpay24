import db from '@adonisjs/lucid/services/db';
import { DateTime } from 'luxon';
import { callClientUrl } from './safeHttp.js';
import { hmacSha256 } from './textHelper.js';

// ─────────────────────────────────────────────────────────────────────────────
// OUTGOING callbacks: ArcPay24 → our clients
//
// 1. queueWebhook() writes one row in webhook_deliveries, in the same database transaction as
//    the status change. So a callback is never lost, and never sent for a change that was undone.
// 2. start/callback_worker.js sends the waiting rows. An HTTP 2xx answer means delivered;
//    anything else is tried again after 1, 5, 15, 60 and 360 minutes, then marked failed.
//
// Two ways to send, chosen by the client on the Callback URL page:
//   POST  signed JSON. X-Signature = HMAC-SHA256 of the raw body with the client's own secret.
//   GET   the values are put in the URL, e.g. https://x.com/cb?ref={reqID}&status={status}
// ─────────────────────────────────────────────────────────────────────────────

const RETRY_MINUTES = [1, 5, 15, 60, 360];
export const MAX_ATTEMPTS = RETRY_MINUTES.length + 1;
const PARALLEL = 10;       // callbacks sent at the same time
const PER_CLIENT = 3;      // of these, at most this many to one client, so a slow one can't block the rest
const LOCK_SECONDS = 60;   // longer than the request timeout

export const WEBHOOK_METHODS = ['POST', 'GET'];
export const WEBHOOK_PLACEHOLDERS = ['reqID', 'resId', 'status', 'op', 'liveId', 'amount', 'account'];

const isoIndia = (date) => DateTime.fromJSDate(date).setZone('Asia/Kolkata').toFormat("yyyy-MM-dd'T'HH:mm:ssZZ");
const toDate = (value) => (value?.toJSDate ? value.toJSDate() : new Date(value ?? Date.now()));
const changedRows = (result) => Number(Array.isArray(result) ? result[0] : result);

// Same names as the /recharge-request and /recharge-status replies.
export const buildPayload = (recharge, operatorCode) => ({
    event: 'recharge.status',
    responseId: recharge.response_id,
    reqId: recharge.request_id,
    status: recharge.status,
    operator: recharge.operator_name,
    operatorCode: operatorCode ?? null,
    liveId: recharge.live_id ?? null,
    amount: Number(recharge.amount),
    account: recharge.mobile_number,
    debited: Number(recharge.debited_amount),
    updatedAt: isoIndia(toDate(recharge.updatedAt)),
    timestamp: isoIndia(new Date()),
});

// GET: fill {placeholders}; a URL without any gets the values added as ?reqId=…&status=…
export const fillUrl = (template, payload) => {
    const values = {
        reqID: payload.reqId, reqId: payload.reqId, resId: payload.responseId, status: payload.status,
        op: payload.operatorCode, liveId: payload.liveId, amount: payload.amount, account: payload.account,
    };
    if (/\{\w+\}/.test(template)) {
        return template.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? encodeURIComponent(values[name] ?? '') : whole));
    }
    const url = new URL(template);
    for (const name of ['reqId', 'resId', 'status', 'op', 'liveId', 'amount', 'account']) url.searchParams.set(name, values[name] ?? '');
    return url.href;
};

// Add a callback for the recharge's current status. Pass trx to save it together with the change.
export const queueWebhook = async (recharge, { trx } = {}) => {
    const client = trx ?? db;
    try {
        const user = await client.from('users').where('id', recharge.user_id).select('callback_url').first();
        if (!user?.callback_url) return;
        const operator = recharge.operator_id
            ? await client.from('operators').where('id', recharge.operator_id).select('operator_code').first()
            : null;
        const now = new Date();
        await client.table('webhook_deliveries').insert({
            user_id: recharge.user_id,
            recharge_id: recharge.id,
            event_status: recharge.status,
            payload: JSON.stringify(buildPayload(recharge, operator?.operator_code)),
            status: 'pending',
            attempts: 0,
            next_attempt_at: new Date(now.getTime() - 1000),
            created_at: now,
        });
        wakeWorker();
    }
    catch (error) {
        // MySQL has already undone the whole transaction in these two cases, so it must not be committed.
        if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error.code)) throw error;
        // Anything else (e.g. the table is missing) must never stop a recharge or a refund.
        console.error('[callback] could not be queued for recharge', recharge.id, error.message);
    }
};

// Send one payload to a client's URL. Never throws. ok = the client answered 2xx.
export const sendToClient = async (user, payload, deliveryId) => {
    let url = user.callback_url;
    try {
        const request = { method: user.callback_method === 'GET' ? 'GET' : 'POST', headers: { 'X-Callback-Id': String(deliveryId) } };
        if (request.method === 'GET') {
            url = fillUrl(url, payload);
        }
        else {
            request.body = JSON.stringify(payload);
            request.headers['Content-Type'] = 'application/json';
            if (user.callback_secret) request.headers['X-Signature'] = hmacSha256(request.body, user.callback_secret);
        }
        const res = await callClientUrl({ ...request, url });
        const ok = res.status >= 200 && res.status < 300;
        return { ok, url, httpStatus: res.status, error: ok ? null : `Your server answered HTTP ${res.status}`, reply: res.text };
    }
    catch (error) {
        const timedOut = ['ECONNABORTED', 'ETIMEDOUT', 'ERR_CANCELED'].includes(error.code);
        return { ok: false, url, httpStatus: null, error: timedOut ? 'No answer within 10 seconds' : (error.message || error.code || 'Could not connect'), reply: null };
    }
};

const deliver = async (row) => {
    // Claim the row. If another app process already took it, nothing changes and we stop.
    const claimed = changedRows(await db.from('webhook_deliveries')
        .where('id', row.id).where('status', 'pending').where('attempts', row.attempts).where('next_attempt_at', '<=', new Date())
        .update({ attempts: row.attempts + 1, next_attempt_at: new Date(Date.now() + LOCK_SECONDS * 1000) }));
    if (claimed !== 1) return;
    const attempts = row.attempts + 1;
    const save = (values) => db.from('webhook_deliveries').where('id', row.id).update(values);
    if (row.recharge_id) {
        // A newer status is waiting or already sent: don't send the old one after it.
        const newer = await db.from('webhook_deliveries').where('recharge_id', row.recharge_id).where('id', '>', row.id).select('id').first();
        if (newer) return save({ status: 'replaced', last_error: 'A newer status was sent instead' });
    }
    // Current settings, so a corrected URL is used for the next try too.
    const user = await db.from('users').where('id', row.user_id).select('callback_url', 'callback_method', 'callback_secret').first();
    if (!user?.callback_url) return save({ status: 'cancelled', last_error: 'The callback URL was removed' });
    const result = await sendToClient(user, JSON.parse(row.payload), row.id);
    const values = {
        url: result.url.slice(0, 2000),
        http_status: result.httpStatus,
        last_error: result.error?.slice(0, 255) ?? null,
        last_attempt_at: new Date(),
    };
    if (result.ok) return save({ ...values, status: 'delivered' });
    if (attempts >= MAX_ATTEMPTS) return save({ ...values, status: 'failed' });
    return save({ ...values, next_attempt_at: new Date(Date.now() + RETRY_MINUTES[attempts - 1] * 60000) });
};

// Send everything that is due. Called by the worker.
let sending = false;
export const sendDueWebhooks = async () => {
    if (sending) return;
    sending = true;
    try {
        for (let round = 0; round < 50; round++) {
            const due = await db.from('webhook_deliveries')
                .where('status', 'pending').where('next_attempt_at', '<=', new Date())
                .orderBy('next_attempt_at').limit(200)
                .select('id', 'user_id', 'recharge_id', 'payload', 'attempts');
            const perClient = new Map();
            const batch = due.filter((row) => {
                const count = perClient.get(row.user_id) ?? 0;
                perClient.set(row.user_id, count + 1);
                return count < PER_CLIENT;
            }).slice(0, PARALLEL);
            if (!batch.length) return;
            await Promise.all(batch.map((row) => deliver(row).catch((error) => console.error('[callback] delivery', row.id, error.message))));
        }
    }
    finally {
        sending = false;
    }
};

// Send soon after a change instead of waiting for the worker's next round.
let wakeTimer = null;
export const wakeWorker = () => {
    if (wakeTimer) return;
    wakeTimer = setTimeout(() => {
        wakeTimer = null;
        sendDueWebhooks().catch((error) => console.error('[callback]', error.message));
    }, 300);
    wakeTimer.unref();
};

// "Send again" button. userId limits it to that client's own callbacks.
export const resendWebhook = async (id, userId = null) => {
    const query = db.from('webhook_deliveries').where('id', id).whereIn('status', ['failed', 'delivered', 'cancelled', 'pending']);
    if (userId) query.where('user_id', userId);
    const changed = changedRows(await query.update({ status: 'pending', attempts: 0, next_attempt_at: new Date(Date.now() - 1000), last_error: null }));
    if (changed === 1) wakeWorker();
    return changed === 1;
};
