import db from '@adonisjs/lucid/services/db';
import Recharge from '#models/recharge';
import Wallet from '#models/wallet';
import { recharge_status } from '../enums/enums.js';
import { queueWebhook } from './webhookHelper.js';

// Message a recharge row carries from the debit until its final result is saved.
// While a row still has it (and is recent), a vendor call may be running.
export const IN_PROCESS_MESSAGE = 'Recharge request accepted';
// A vendor answered, then something broke before the answer was saved. An admin has to check it.
export const NEEDS_CHECK_MESSAGE = 'Error after vendor reply - needs check';
const IN_PROCESS_MINUTES = 5; // longer than the 120 s vendor timeout

// Round money to 2 decimals (matches the decimal(12,2) columns).
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// True while handleRecharge may still be waiting for a vendor, so nobody else should decide
// the result. After 5 minutes it is treated as abandoned (e.g. the app was restarted).
export const isInProcess = (recharge) => {
    if (recharge.status !== recharge_status[0] || recharge.message !== IN_PROCESS_MESSAGE) return false;
    const ageMinutes = -recharge.updatedAt.diffNow('minutes').minutes;
    return ageMinutes > -1 && ageMinutes < IN_PROCESS_MINUTES;
};

// recharges.responses → array of entries. Old rows that are not valid JSON are kept as text.
export const parseLog = (text) => {
    if (!text) return [];
    try {
        const parsed = JSON.parse(text);
        return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
        return [{ previous: text }];
    }
};

// Entries → indented JSON for recharges.responses, kept inside the TEXT column (~64 KB).
// If too big: drop the indentation, then shorten long vendor replies, then keep the last 5.
const fits = (text) => Buffer.byteLength(text, 'utf8') <= 60000;
export const formatLog = (entries) => {
    const pretty = JSON.stringify(entries, null, 2);
    if (fits(pretty)) return pretty;
    const compact = JSON.stringify(entries);
    if (fits(compact)) return compact;
    const short = entries.map((e) => {
        const r = typeof e?.response === 'string' ? e.response : JSON.stringify(e?.response ?? null);
        return { ...e, response: r && r.length > 2000 ? `[shortened] ${r.slice(0, 2000)}` : e?.response };
    });
    const shortText = JSON.stringify(short);
    return fits(shortText) ? shortText : JSON.stringify(short.slice(-5));
};

// The part of settleRecharge that runs inside a transaction, on a recharge row that is already
// locked (FOR UPDATE). Also used for vendor callbacks (vendorCallbackHelper.js).
// The client's callback is queued in the same transaction, so it always matches what was saved.
export const settleLocked = async (trx, row, { status, message, response_time }) => {
    const debited = Number(row.debited_amount);
    if ([recharge_status[2], recharge_status[4]].includes(status) && debited > 0) {
        const wallet = await Wallet.query({ client: trx }).where('user_id', row.user_id).forUpdate().firstOrFail();
        wallet.balance = round2(Number(wallet.balance) + debited);
        await wallet.save();
        row.debited_amount = '0';
        // A recharge that was finished long ago keeps its own closing balance (as in an admin refund).
        row.closing_bal = (row.status === recharge_status[0] ? wallet.balance : round2(Number(row.closing_bal) + debited)).toString();
    }
    row.status = status;
    row.message = message;
    if (response_time) row.response_time = response_time;
    await row.save();
    if (status !== recharge_status[0]) await queueWebhook(row, { trx });
    return row;
};

// Save the final result of a recharge, and refund it if it Failed, in ONE transaction:
// either both are saved or neither is, so "Failed" can never be stored without the refund.
// The recharge row is locked first and only a Pending recharge is touched, so a recharge
// that was already decided (by an admin, or by an earlier try) can't be refunded twice.
// Returns the row as it is in the database afterwards.
// Lock order everywhere: recharge row first, then wallet row (avoids deadlocks).
export const settleRecharge = (rechargeId, result) => db.transaction(async (trx) => {
    const row = await Recharge.query({ client: trx }).where('id', rechargeId).forUpdate().firstOrFail();
    if (row.status !== recharge_status[0]) return row;
    return settleLocked(trx, row, result);
});
