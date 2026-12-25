import Recharge from "#models/recharge";
import RechargeApi from "#models/recharge_api";
import User from "#models/user";
import Wallet from "#models/wallet";
import locks from '@adonisjs/lock/services/main';
import axios from 'axios';
import { recharge_status, transcation_rule_choices, user_api_switch_choices } from "../enums/enums.js";
import { generateUniqueResId } from "../helper/handlePassword.js";
import CommissionSlab from "#models/commission_slab";
import db from "@adonisjs/lucid/services/db";
import { handleTimeTakenInSec } from "../helper/handlePerformance.js";
import UserApiSwitchGroup from "#models/user_api_switch_group";
import RechargeApiOperator from "#models/recharge_api_operator";
import { queueWebhook } from "../helper/webhookHelper.js";
import { IN_PROCESS_MESSAGE, NEEDS_CHECK_MESSAGE, formatLog, parseLog, round2, settleRecharge } from "../helper/rechargeHelper.js";

// ─────────────────────────────────────────────────────────────────────────────
// CHANGES (Dec 2026) for GET /recharge-request → handleRecharge + callRechargeApis
// Search for "[FIX #n]" to find each change.
//  #2  Vendor timeout / network error / unreadable reply → Pending (no refund, no next vendor)
//  #3  Vendor calls time out after 120 seconds
//  #4  Same reqId for the same user is rejected (409) via table recharge_request_ids
//      → run database/recharge_request_ids.sql BEFORE deploying
//  #5  Vendor 'choices' amount rule works (was unreachable)
//  #6  Vendor range limits are included (>= / <=)
//  #7  Comma-separated lists (amount_accepted, success_codes, failed_codes) match exact values
//  #8  Empty amount_accepted / missing user API switch → clean "Failed" instead of a crash
//  #10 Money values rounded to 2 decimals
//  #11 recharges.responses log is valid JSON
//  #12 HTTP codes: 400 bad input, 403 inactive, 404 no wallet, 409 duplicate,
//      200 Success, 202 Pending, 422 Failed
//  #1  Result + refund are saved together (helper/rechargeHelper.js → settleRecharge), at most once
//  NOT changed (on purpose, to be done later): #9 order of checks before the wallet debit.
// ─────────────────────────────────────────────────────────────────────────────

// [FIX #3] Max time to wait for a vendor recharge API before giving up (120 seconds).
const VENDOR_TIMEOUT_MS = 120000;

// [FIX #7] Split a comma-separated setting ("100, 199,299") into exact, trimmed values.
// Replaces String.includes(), which matched partial values ("10" matched "100").
// [FIX #8] null / empty settings become an empty list instead of crashing.
const toList = (value) => String(value ?? '')
    .split(',')
    .map(v => v.trim())
    .filter(v => v.length > 0);

// [FIX #7] Exact match of one value against a comma-separated setting.
const inList = (value, listSetting) => {
    if (value === undefined || value === null) return false;
    return toList(listSetting).includes(String(value).trim());
};

// [FIX #5][FIX #6] One amount check used for operators, user API switches and vendor APIs.
// 'range'   → min_range <= amount <= max_range (limits included)
// anything else (e.g. 'choices') → amount must be one of amount_accepted
// (same as the old operator / user-switch checks, which treated every non-'range' rule as choices)
const amountFitsRule = (amount, rule) => {
    if (!rule) return false;
    if (rule.transcation_rules === transcation_rule_choices[0]) {
        return amount >= Number(rule.min_range) && amount <= Number(rule.max_range);
    }
    return inList(amount, rule.amount_accepted);
};

// [REFUND-FIX] Cut a value to fit its database column (vendors can send anything).
// A too-long value used to make the save fail AFTER the vendor had recharged.
const fit = (value, max) => (value === null || value === undefined) ? value : String(value).slice(0, max);

// What the vendor's status value means, using this API's success_codes / failed_codes.
// Codes must match exactly. Anything unknown is Pending (we can't tell what happened).
const readVendorStatus = (statusKey, api) => {
    if (inList(statusKey, api.success_codes) || ["Success", "success"].includes(statusKey)) return recharge_status[1];
    if (inList(statusKey, api.failed_codes) || ["Failed", "failed", "fail", "Fail"].includes(statusKey)) return recharge_status[2];
    return recharge_status[0];
};

// HTTP errors that mean "the vendor refused this request" (400, 401, 403, 422 …).
// Not 408 (timeout) and not 5xx (vendor or gateway broke): there the recharge may have gone through.
const isRefusal = (httpStatus) => httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408;

export default class ApiRechargesController {
    async apiBalanceCheck({ request, response }) {
        try {
            const uid = request.body().id;
            const user = await User.query()
                .where('id', uid)
                .select(['id'])
                .preload('wallet', (walletQuery) => {
                    walletQuery
                        .select(['balance']);
                })
                .first();
            if (user) {
                return response.status(200).json({
                    response: "Success",
                    message: "wallet balance fetched successfully",
                    balance: user.wallet.balance
                });
            }
            return response.status(401).json({
                response: "Error",
                message: "Unauthorized access"
            });
        }
        catch (error) {
            return response.internalServerError({ error: "Some error occured!!" });
        }
    }
    async statusCheck({ request, response }) {
        try {
            const uid = request.body().id;
            const reqData = request.only(['reqId']);
            const reqId = reqData.reqId;
            const recharge = await Recharge.query()
                .where('request_id', reqId)
                .andWhere('user_id', uid)
                .select(['status', 'live_id', 'response_id', 'amount', 'mobile_number', 'commission'])
                .first();
            if (recharge) {
                return response.status(200).json({
                    response: "Success",
                    message: `Your recharge status is ${recharge.status}`,
                    status: recharge.status,
                    liveId: recharge.live_id,
                    responseId: recharge.response_id,
                    amount: recharge.amount,
                    account: recharge.mobile_number,
                    commission: `${recharge.commission}%`
                });
            }
            return response.status(401).json({
                response: "Error",
                message: "Unauthorized access"
            });
        }
        catch (error) {
            return response.internalServerError({ error: "Some error occured!!" });
        }
    }
    // ─────────────────────────────────────────────────────────────────────
    // [DISPUTE-FIX] GET /dispute-request (Dec 2026)
    // Replies to the caller are unchanged. Background step fixed:
    //   • it selected `vendor_id` from recharge_apis (no such column) → the error was
    //     not caught inside setImmediate → EVERY dispute CRASHED the whole server
    //   • it didn't load status_key / success_codes / failed_codes but used them
    //   • the status check called the dispute URL instead of status_check_url
    //   • codes were matched as substrings ("1" matched "10")
    //   • it appended plain text to the JSON `responses` log
    //   • a vendor "Failed" set the recharge to Failed WITHOUT a refund
    // Now: the vendor's dispute + status-check replies are logged; only a vendor
    // "Success" moves the recharge back to Success; anything else leaves it
    // Disputed for an admin to decide (no automatic money movement).
    // Any error in the background step is caught and logged — it can't crash the app.
    // ─────────────────────────────────────────────────────────────────────
    async markDispute({ request, response }) {
        const { id } = request.body();
        try {
            const reqData = request.only(['resId']);
            const resId = reqData.resId;
            const recharge = await Recharge.query()
                .where('user_id', id)
                .andWhere('response_id', resId)
                .select(['id', 'status', 'api_id', 'vendor_id', 'request_id', 'operator_id', 'response_id', 'responses'])
                .first();
            if (recharge) {
                // Saved together with the client's callback, on a locked row that is still Success.
                const disputed = await db.transaction(async (trx) => {
                    const row = await Recharge.query({ client: trx }).where('id', recharge.id).forUpdate().firstOrFail();
                    if (row.status !== "Success") return false;
                    row.status = "Disputed";
                    await row.save();
                    await queueWebhook(row, { trx });
                    return true;
                });
                if (disputed) {
                    setImmediate(() => this.processDispute(recharge.id).catch((error) => {
                        console.error('[dispute] background step failed:', error.message);
                    }));
                    return response.json({
                        message: "Dispute marked successfully",
                        response: "Success",
                        status: "Disputed"
                    });
                }
                else {
                    return response.status(401).json({
                        response: "Failed",
                        message: "To mark dispute, recharge must be success."
                    });
                }
            }
            return response.status(401).json({
                response: "Error",
                message: "Unauthorized access"
            });
        }
        catch (error) {
            return response.internalServerError({ error: "Some error occured!!" });
        }
    }
    // [DISPUTE-FIX] Background part of a dispute: ask the vendor, log the replies.
    async processDispute(rechargeId) {
        const recharge = await Recharge.find(rechargeId);
        if (!recharge) return;
        const log = [];
        let vendorSaysSuccess = false;
        if (recharge.api_id) {
            const api = await RechargeApi.query()
                .where('id', recharge.api_id)
                .select(['dispute_request_url', 'status_check_url', 'api_method', 'status_key', 'success_codes', 'failed_codes'])
                .first();
            if (api && api.dispute_request_url) {
                const fill = (uri) => uri
                    .replace('{TID}', recharge.vendor_id ? String(recharge.vendor_id) : "")
                    .replace('{ReID}', recharge.id.toString());
                const call = async (uri) => {
                    try {
                        const r = api.api_method === 'POST'
                            ? await axios.post(uri, undefined, { timeout: VENDOR_TIMEOUT_MS })
                            : await axios.get(uri, { timeout: VENDOR_TIMEOUT_MS });
                        if (typeof r.data === 'string') {
                            try { return JSON.parse(r.data); } catch { return r.data; }
                        }
                        return r.data;
                    } catch (error) {
                        return { error: error.message };
                    }
                };
                const disputeUrl = fill(api.dispute_request_url);
                log.push({ type: 'dispute', url: disputeUrl, response: await call(disputeUrl), time: new Date().toISOString() });
                if (api.status_check_url) {
                    const statusUrl = fill(api.status_check_url); // was the dispute URL by mistake
                    const res = await call(statusUrl);
                    log.push({ type: 'status-check', url: statusUrl, response: res, time: new Date().toISOString() });
                    const statusKey = res && typeof res === 'object' ? res[api.status_key] : undefined;
                    vendorSaysSuccess = inList(statusKey, api.success_codes) || statusKey === "Success" || statusKey === "success";
                }
            }
        }
        if (log.length) {
            // Lock the row: an admin may be refunding this dispute at the same moment
            await db.transaction(async (trx) => {
                const fresh = await Recharge.query({ client: trx }).where('id', rechargeId).forUpdate().first();
                if (!fresh) return;
                const closed = vendorSaysSuccess && fresh.status === recharge_status[3];
                if (closed) fresh.status = recharge_status[1];
                fresh.responses = formatLog([...parseLog(fresh.responses), ...log]);
                await fresh.save();
                if (closed) await queueWebhook(fresh, { trx });
            });
        }
    }
    async callRechargeApis(apiId, account, amount, opCode, tid) {
        const t1 = performance.now();
        let liveId = null;
        let vendorId = null;
        let status;
        let finalUri = null;
        let res;
        let msg = '';
        let rawData = null;
        let httpStatus = null; // set only when the vendor answered with an HTTP error
        // [FIX #2] true once the request has been sent to the vendor. After that point we
        // can no longer be sure the vendor did NOT process the recharge.
        let requestSent = false;
        let api = null;
        // [FIX #11] Build the log entry as a real object; the caller stores it with JSON.stringify.
        const buildLog = async () => ({
            url: finalUri,
            response: rawData,
            ...(httpStatus ? { http_status: httpStatus } : {}),
            time: await handleTimeTakenInSec(t1, performance.now()),
            msg,
        });
        try {
            api = await RechargeApi.query()
                .where('id', apiId)
                .select([
                    'id', 'name', 'api_method', 'recharge_request_url', 'status_key', 'liveid_key',
                    'response_id_key', 'message_key', 'success_codes', 'failed_codes'
                ])
                .first();
            msg = "Recharge service not found.";
            if (api && opCode !== undefined) {
                const apiOperaorCode = await RechargeApiOperator.query()
                    .where('recharge_api', api.id)
                    .andWhere('operator_id', opCode)
                    .first();
                msg = "Recharge service not set for this operator.";
                if (apiOperaorCode) {
                    // [FIX #5] The 'choices' check used to sit inside the 'range' branch and could
                    // never run, so 'choices' vendors always rejected the amount.
                    // [FIX #6] Range limits are now included (>= / <=) instead of (> / <).
                    // [FIX #7] Choices are compared as exact values, not substrings.
                    const fit = amountFitsRule(amount, apiOperaorCode);
                    msg = "This amount is not allowed for this operator.";
                    if (fit === true) {
                        // Client values are URL-encoded so they can never add or change a
                        // parameter of the vendor URL (e.g. "98...&amount=999").
                        finalUri = api.recharge_request_url
                            .replace('{MOBILE}', () => encodeURIComponent(account))
                            .replace('{AMOUNT}', () => encodeURIComponent(amount))
                            .replace('{OPERATOR}', () => apiOperaorCode.operator_code)
                            .replace('{TID}', () => encodeURIComponent(tid));
                        // [FIX #3] Wait at most 120 seconds for the vendor.
                        const axiosOptions = { timeout: VENDOR_TIMEOUT_MS };
                        let data;
                        requestSent = true; // [FIX #2]
                        if (api.api_method === 'POST') {
                            data = await axios.post(finalUri, undefined, axiosOptions);
                        }
                        else {
                            data = await axios.get(finalUri, axiosOptions);
                        }
                        // [FIX #11] Keep the vendor reply as data (object or text), not a pre-stringified blob.
                        rawData = data.data ?? null;
                        res = typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
                        // [FIX #2][FIX #8] An empty / non-object reply means we don't know the result → Pending.
                        if (!res || typeof res !== 'object') {
                            msg = "Vendor reply could not be read - pending";
                            return {
                                liveId,
                                vendorId,
                                status: recharge_status[0],
                                msg,
                                jsonRes: await buildLog(),
                            };
                        }
                        liveId = res[api.liveid_key] ?? null;
                        vendorId = res[api.response_id_key] ?? null;
                        status = readVendorStatus(res[api.status_key], api);
                        // Shown to the client. The vendor's own reason stays in the log only.
                        msg = status === recharge_status[2]
                            ? "Recharge failed."
                            : "Recharge request submitted successfully.";
                        return {
                            liveId,
                            vendorId,
                            status,
                            msg,
                            sent: true,
                            jsonRes: await buildLog(),
                        };
                    }
                }
            }
            // Request was never sent to the vendor → safe to treat as Failed.
            return {
                liveId,
                vendorId,
                status: recharge_status[2],
                msg,
                jsonRes: await buildLog(),
            };
        }
        catch (error) {
            // [FIX #2] Timeout, network error or unreadable (non-JSON) reply AFTER the request
            // was sent: the vendor may still have done the recharge, so mark it Pending
            // (no refund, no retry on another API). Before sending, it is still Failed.
            if (requestSent) {
                msg = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'
                    ? "Vendor timed out - pending"
                    : "Vendor error - pending";
                // Keep whatever the vendor sent back (e.g. HTTP error body) for the log.
                if (rawData === null && error.response) {
                    rawData = error.response.data ?? null;
                    httpStatus = error.response.status;
                }
                // The vendor refused the request (HTTP 4xx) AND its reply clearly says Failed, e.g.
                // 403 {"status":"FAILED","error_code":"IP_NOT_ALLOWED"} → Failed, so it is refunded.
                // Everything else stays Pending: timeouts, 5xx, unclear replies, and even "Success".
                if (isRefusal(httpStatus) && rawData && typeof rawData === 'object'
                    && readVendorStatus(rawData[api.status_key], api) === recharge_status[2]) {
                    msg = "Recharge failed.";
                    return {
                        liveId: rawData[api.liveid_key] ?? null,
                        vendorId: rawData[api.response_id_key] ?? null,
                        status: recharge_status[2],
                        msg,
                        sent: true,
                        jsonRes: await buildLog(),
                    };
                }
                // No reply at all → log the reason instead of a bare null.
                if (rawData === null) {
                    rawData = { error: error.code ?? error.name, detail: error.message };
                }
                return {
                    liveId,
                    vendorId,
                    status: recharge_status[0],
                    msg,
                    jsonRes: await buildLog(),
                };
            }
            // Broke before the vendor was called (e.g. database error or a wrong API setting).
            msg = "Recharge failed.";
            rawData = { error: error.code ?? error.name, detail: error.message };
            return {
                liveId,
                vendorId,
                status: recharge_status[2],
                msg,
                jsonRes: await buildLog(),
            };
        }
    }

    async handleRecharge({ request, response }) {
        // ── 1. Parse & validate input ─────────────────────────────────────────
        const { id } = request.body();
        const { accountNumber, operator, reqId } = request.only(['accountNumber', 'operator', 'reqId']);
        
        const account   = String(accountNumber ?? '').trim();
        const op        = String(operator ?? '').trim();
        const tid       = String(reqId ?? '').trim();
        const amountRaw = String(request.input('amount') ?? '').trim();
        
        // 1 to 6 digits, no sign, no decimal point, no exponent → 1 … 999999
        const amountValid = /^\d{1,6}$/.test(amountRaw) && Number(amountRaw) >= 1;
        const amount      = amountValid ? Number(amountRaw) : NaN;
        
        const missing = [];
        if (!id)      missing.push('uid');
        if (!account) missing.push('accountNumber');
        // Digits only: the account number goes into the vendor URL, so characters like & or =
        // could change what the vendor recharges.
        else if (!/^\d{6,20}$/.test(account)) missing.push('accountNumber (digits only, 6 to 20)');
        if (!op)      missing.push('operator');
        if (!tid)     missing.push('reqId');
        if (!amountValid) missing.push('amount (whole number, 1 to 999999)');
        // [REFUND-FIX] Length limit, checked before any money moves.
        if (tid && String(tid).length > 100) missing.push('reqId (max 100 characters)');
        
        if (missing.length) {
            // [FIX #12] Missing / invalid input is a bad request → 400 (was 403 Forbidden).
            return response.status(400).json({
                status: "Failed",
                msg: `Insufficient data provided - missing or invalid: ${missing.join(', ')}`,
                account, amount: amountRaw, op, tid,
            });
        }
        const t1 = performance.now();
        let amountDebited = false;
        // [REFUND-FIX] true once a vendor answered Success / Pending (or we can't be sure it didn't
        // recharge). After that, an error must NEVER refund: the customer may already have the recharge.
        let vendorMayHaveRecharged = false;
        let amountToDebit = 0;
        let rechargeId = null;
        let recharge;
        try {
            // ── 2. Read-only queries (no transaction needed) ──────────────────
            const user = await User.query()
                .where('id', id)
                .select(['id', 'outlet', 'role', 'ip', 'slab_id', 'is_Active'])
                .preload('user_api_switch')
                .first();
            if (!user || !user.is_Active) {
                // [FIX #12] Logged in but not allowed → 403 (was 401 Unauthorized).
                return response.status(403).json({
                    response: recharge_status[2],
                    error: "Your account is not active."
                });
            }
            const slabInfo = await CommissionSlab.query()
                .where('slab_master_id', user.slab_id)
                .andWhere('operator_code', op)
                .select(['id', 'commission', 'surcharge', 'operator_id'])
                .preload('operator', oq => oq.select('*'))
                .first();
            if (!slabInfo?.operator?.id) {
                // [FIX #12] Unknown operator for this user is a bad request → 400 (was 401).
                return response.status(400).json({
                    response: recharge_status[2],
                    error: "Operator code is wrong or not in your plan."
                });
            }
            // ══════════════════════════════════════════════════════════════════
            // PHASE 1: Short-lived transaction — wallet debit + recharge create
            // ROW-LEVEL LOCK via SELECT ... FOR UPDATE on the wallet row
            // Lock is automatically released when trx1 commits/rolls back
            // ══════════════════════════════════════════════════════════════════
            // [FIX #10] Round to 2 decimals so e.g. 3.1 - 0.2 is 2.9, not 2.9000000000000004.
            let commission = round2(Number(slabInfo.commission) - Number(slabInfo.surcharge));
            let currentStatus = 'Pending';
            let message = '';
            let openingBal = 0;
            let closingBal = 0;
            const trx1 = await db.transaction();
            try {
                // [FIX #4] Block a repeated reqId for the same user. The unique key
                // (user_id, request_id) on recharge_request_ids makes the 2nd insert fail, even
                // when two identical requests arrive at the same moment. This row is part of
                // trx1, so if trx1 rolls back the reqId is freed again.
                // Needs database/recharge_request_ids.sql to be run first.
                try {
                    await trx1.table('recharge_request_ids').insert({
                        user_id: user.id,
                        request_id: tid,
                        created_at: new Date(),
                    });
                } catch (dupError) {
                    if (dupError.code === 'ER_DUP_ENTRY') {
                        await trx1.rollback();
                        return response.status(409).json({
                            status: recharge_status[2],
                            msg: "Duplicate reqId - this request was already received.",
                            account, amount, op, tid,
                        });
                    }
                    throw dupError;
                }
                // SELECT ... FOR UPDATE — acquires exclusive row-level lock
                const wallet = await Wallet.query({ client: trx1 })
                    .where('user_id', id)
                    .select(['id', 'user_id', 'balance', 'capping'])
                    .forUpdate()
                    .first();
                if (!wallet) {
                    await trx1.rollback();
                    // [FIX #12] Missing wallet → 404 Not Found (was 401).
                    return response.status(404).json({
                        response: recharge_status[2],
                        error: "Wallet not found."
                    });
                }
                openingBal = Number(wallet.balance);
                closingBal = openingBal;
                // ── Operator / amount validations ─────────────────────────────
                if (slabInfo.operator.operator_down) {
                    currentStatus = "Failed";
                    message = "This operator is down. Please try later.";
                }
                if (currentStatus !== "Failed") {
                    // [FIX #7] exact-value match for 'choices' (was substring match).
                    // [FIX #8] empty amount_accepted no longer crashes; it just rejects the amount.
                    if (!amountFitsRule(amount, slabInfo.operator)) {
                        currentStatus = "Failed";
                        message = "This amount is not allowed for this operator.";
                    }
                }
                // ── Wallet debit (only if all validations passed) ─────────────
                if (currentStatus !== "Failed") {
                    // [FIX #10] money values rounded to 2 decimals.
                    amountToDebit = round2(amount - (amount * Number(commission)) / 100);
                    const restAmount = round2(openingBal - amountToDebit);
                    if (restAmount < Number(wallet.capping)) {
                        currentStatus = "Failed";
                        message = "Insufficient balance. Please recharge your wallet.";
                    } else {
                        closingBal = round2(closingBal - amountToDebit); // [FIX #10]
                        wallet.balance = closingBal;
                        await wallet.save();   // saves within trx1 (auto-bound via query client)
                        amountDebited = true;
                        message = IN_PROCESS_MESSAGE;
                    }
                }
                // ── Create recharge record INSIDE the transaction ─────────────
                const responseId = await generateUniqueResId();
                const t2 = performance.now();
                const t = await handleTimeTakenInSec(t1, t2);
                recharge = new Recharge();
                recharge.fill({
                    user_id: user.id,
                    outlet_name: user.outlet,
                    mobile_number: account,
                    operator_id: slabInfo.operator.id,
                    operator_name: slabInfo.operator.operator_name,
                    request_id: tid,
                    live_id: null,
                    response_id: responseId,
                    status: currentStatus === 'Failed' ? recharge_status[2] : recharge_status[0],
                    opening_bal: openingBal.toString(),
                    debited_amount: amountDebited ? amountToDebit.toString() : '0',
                    amount: amount,
                    commission: commission.toString(),
                    closing_bal: closingBal.toString(),
                    request_mode: 'api',
                    response_time: t,
                    message: message,
                    api_request_number: 0,
                });
                recharge.useTransaction(trx1);
                await recharge.save();
                rechargeId = recharge.id;
                // [FIX #4] Link the reqId row to the recharge it created (for lookups / support).
                await trx1.from('recharge_request_ids')
                    .where('user_id', user.id)
                    .andWhere('request_id', tid)
                    .update({ recharge_id: rechargeId });
                // COMMIT trx1 → row lock released, wallet debited, recharge created
                await trx1.commit();
            } catch (trx1Error) {
                await trx1.rollback();
                // [REFUND-FIX] Rolled back → the wallet was NOT debited and the recharge row
                // does not exist. Without this, the emergency refund below paid out money
                // that was never taken.
                amountDebited = false;
                rechargeId = null;
                throw trx1Error;   // re-throw to outer catch
            }
            // Clear transaction binding so subsequent saves use default connection
            recharge.$trx = undefined;
            // ── Response helpers ──────────────────────────────────────────────
            const buildResponse = () => ({
                status: recharge.status,
                message: recharge.message,
                bal: String(Number(recharge.closing_bal)),
                account: recharge.mobile_number,
                amount,
                liveId: recharge.live_id,
                responseId: recharge.response_id,
            });
            // ── Finalise helper: save the result (and refund if Failed) in one go ──
            // See settleRecharge: refund + "Failed" are one transaction, and only a recharge
            // that is still Pending is touched, so it can't be refunded twice.
            const finaliseRecharge = async () => {
                const result = recharge.status;
                recharge = await settleRecharge(rechargeId, {
                    status: result,
                    message: recharge.message,
                    response_time: await handleTimeTakenInSec(t1, performance.now()),
                });
                amountDebited = false; // settled: the error handler below must not touch the money
                if (recharge.status !== result) {
                    console.error("ATTENTION: recharge", rechargeId, "finished as", result, "but was already changed to", recharge.status, "- check it in admin reports.");
                }
                // [FIX #12] HTTP code now matches the result (was always 201 Created, even for Failed):
                // Success → 200 OK, Pending → 202 Accepted, Failed → 422 Unprocessable.
                // The JSON body is unchanged; "status" in the body is still the source of truth.
                let httpCode = 202;
                if (recharge.status === recharge_status[1]) httpCode = 200;
                else if (recharge.status === recharge_status[2]) httpCode = 422;
                return response.status(httpCode).json(buildResponse());
            };
            // ── Early exit: validation already failed ─────────────────────────
            if (currentStatus === "Failed") {
                await queueWebhook(recharge); // this row was saved as Failed at once, so settleRecharge doesn't do it
                return await finaliseRecharge();
            }
            // ══════════════════════════════════════════════════════════════════
            // PHASE 2: API validation + external calls (NO lock, NO trx)
            // ══════════════════════════════════════════════════════════════════
            // [FIX #8] User has no API switch row → fail cleanly and refund (used to crash with a 500).
            if (!user.user_api_switch) {
                recharge.status = "Failed";
                recharge.message = "Recharge service not set for your account.";
                return await finaliseRecharge();
            }
            // API switch amount validation
            // [FIX #7] exact-value match for 'choices'; [FIX #8] empty amount_accepted no longer crashes.
            if (!amountFitsRule(amount, user.user_api_switch)) {
                currentStatus = "Failed";
                message = "This amount is not allowed for your account.";
            }
            if (currentStatus === "Failed") {
                recharge.status = "Failed";
                recharge.message = message;
                return await finaliseRecharge();
            }
            // ── External API calls (lock NOT held) ────────────────────────────
            const opId = slabInfo.operator.id.toString();
            const jsonRes = [];
            let nextCallable = false;
            let vendorSaidFailed = false; // at least one vendor was called and answered Failed
            const handleRechargeHere = async (apiId, isLastAttempt = true) => {
                nextCallable = false;
                const res = await this.callRechargeApis(apiId, account, amount, opId,
                    recharge.id.toString());
                jsonRes.push(res.jsonRes);
                // [REFUND-FIX] Decide this BEFORE any save that could fail: if this vendor did not
                // say Failed, it may have recharged the customer → no automatic refund from now on.
                if (res.status !== recharge_status[2]) {
                    vendorMayHaveRecharged = true;
                }
                recharge.vendor_id = fit(res.vendorId, 100);   // [REFUND-FIX] fit the column
                recharge.live_id = fit(res.liveId, 100);       // [REFUND-FIX] fit the column
                recharge.api_request_number += 1;
                // [FIX #11] jsonRes now holds real objects, so this is valid JSON:
                // [{ "url": ..., "response": ..., "time": ..., "msg": ... }, ...]
                recharge.responses = formatLog(jsonRes);     // [REFUND-FIX] fit the TEXT column
                if (res.sent && res.status === recharge_status[2]) vendorSaidFailed = true;
                // Several vendors tried: a real "Recharge failed." is not replaced by a later
                // vendor that was only missing a setting (that one is still in the log).
                recharge.message = vendorSaidFailed && res.status === recharge_status[2]
                    ? "Recharge failed."
                    : fit(res.msg, 50);                      // [REFUND-FIX] fit the column
                recharge.api_id = apiId;
                if (res.status === recharge_status[2]) { // API actually failed
                    nextCallable = true; // allow trying the next API
                    // Keep status "Pending" unless this was the last API in the chain
                    recharge.status = isLastAttempt
                        ? recharge_status[2]   // "Failed" — no more APIs left
                        : recharge_status[0];  // "Pending" — use your pending index here
                    if (!isLastAttempt) {
                        recharge.message = "Pending — trying next API"; // optional, or keep res.msg
                    }
                } else {
                    // [FIX #2] A timeout / network error / unreadable reply now comes back as
                    // "Pending" (not "Failed"), so it lands here: nextCallable stays false, the
                    // loop stops (no second vendor), and Phase 3 does NOT refund.
                    recharge.status = res.status; // Success (or whatever the API returned)
                }
                // In the database the row stays Pending / in process until finaliseRecharge saves
                // the result together with the refund.
                const { status: finalStatus, message: finalMessage } = recharge;
                recharge.status = recharge_status[0];
                recharge.message = IN_PROCESS_MESSAGE;
                await recharge.save();
                recharge.status = finalStatus;
                recharge.message = finalMessage;
            };
            const userSwitch = user.user_api_switch.user_api_switch_choices;
            if (userSwitch === user_api_switch_choices[1]) {
                // User is blocked
                recharge.status = "Failed";
                recharge.message = "Recharges are blocked for your account.";
                return await finaliseRecharge();
            } else if (userSwitch === user_api_switch_choices[2]) {
                const apiId = user.user_api_switch.recharge_api_id;
                if (apiId) {
                    await handleRechargeHere(apiId);
                } else {
                    recharge.status = "Failed";
                    recharge.message = "Recharge service not set for your account.";
                    return await finaliseRecharge();
                }
            } else if (userSwitch === user_api_switch_choices[3]) {
                const apiId = slabInfo.operator.recharge_api;
                if (apiId) {
                    await handleRechargeHere(apiId);
                } else {
                    recharge.status = "Failed";
                    recharge.message = "Recharge service not set for this operator.";
                    return await finaliseRecharge();
                }
            } else if (userSwitch === user_api_switch_choices[4]) {
                const APIs = await UserApiSwitchGroup.query()
                    .where('user_api_switch_id', user.user_api_switch.id)
                    .andWhere('operator_id', slabInfo.operator.id)
                    .andWhere('operator_blocked', false)
                    .select(['id', 'recharge_api_id'])
                    .orderBy('priority_number', 'desc');
                if (APIs.length > 0) {
                    for (let i = 0; i < APIs.length; i++) {
                        const isLast = (i === APIs.length - 1);
                        await handleRechargeHere(APIs[i].recharge_api_id, isLast);
                        if (!nextCallable) break; // success — stop
                    }
                } else {
                    recharge.status = "Failed";
                    recharge.message = "Recharge service not set for this operator.";
                    return await finaliseRecharge();
                }
            } else if (userSwitch === user_api_switch_choices[0]) {
                const APIs = await RechargeApi.query().select(['id']);
                if (APIs.length > 0) {
                    for (let i = 0; i < APIs.length; i++) {
                        const isLast = (i === APIs.length - 1);
                        await handleRechargeHere(APIs[i].id, isLast);
                        if (!nextCallable) break;
                    }
                } else {
                    recharge.status = "Failed";
                    recharge.message = "No recharge service is available.";
                    return await finaliseRecharge();
                }
            } else {
                recharge.status = "Failed";
                recharge.message = "Recharge service setting is not valid.";
                return await finaliseRecharge();
            }
            // ══════════════════════════════════════════════════════════════════
            // PHASE 3: Final outcome — finaliseRecharge also refunds if it Failed
            // ══════════════════════════════════════════════════════════════════
            return await finaliseRecharge();
    
    
        } catch (error) {
            console.error("handleRecharge error:", error.message);
            // ── [REFUND-FIX] What to do when something breaks ─────────────────
            // Refund ONLY if no vendor was called, or the vendor (the last one tried) said Failed.
            // If a vendor said Success / Pending, the customer may already have the recharge:
            // keep the debit, mark the recharge Pending for an admin to check, tell the client Pending.
            const pendingReply = () => response.status(202).json({
                status: recharge_status[0],
                message: "Recharge is pending, please check its status later.",
                account,
                amount,
                liveId: recharge?.live_id ?? null,
                responseId: recharge?.response_id ?? null,
            });
            // Only a row that is still Pending is flagged; a decided recharge is left alone.
            const flagForAdmin = async (note) => {
                try {
                    await Recharge.query()
                        .where('id', rechargeId)
                        .andWhere('status', recharge_status[0])
                        .update({ message: note });
                } catch (markError) {
                    console.error("CRITICAL: could not flag recharge", rechargeId, "for user", id, "error:", markError.message);
                }
            };
            if (amountDebited && vendorMayHaveRecharged) {
                await flagForAdmin(NEEDS_CHECK_MESSAGE);
                console.error("ATTENTION: recharge", rechargeId, "kept as Pending (vendor may have recharged) - no refund. Check it in admin reports.");
                return pendingReply();
            }
            if (amountDebited) {
                // No vendor recharged it (none called, or the vendor said Failed) → refund once
                try {
                    recharge = await settleRecharge(rechargeId, {
                        status: recharge_status[2],
                        message: 'Something went wrong - auto refunded',
                    });
                    amountDebited = false;
                    if (recharge.status !== recharge_status[2]) return pendingReply(); // decided by someone else
                } catch (refundError) {
                    // The money is still held, so the client must not be told Failed. The recharge
                    // stays Pending; an admin can set it to Failed, which refunds it.
                    console.error("CRITICAL: refund failed for recharge", rechargeId, "user", id, "amount", amountToDebit, "error:", refundError.message);
                    await flagForAdmin('Refund failed - needs check');
                    return pendingReply();
                }
            }
            return response.status(500).json({
                status: "Failed",
                message: "Recharge failed due to a server error.",
                account,
                amount,
                liveId: null,
                responseId: null,
            });
        }
    }    

    
} 
//# sourceMappingURL=api_recharges_controller.js.map