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
import Operator from "#models/operator";
import { CallbackManager } from "../helper/callbackHelper.js";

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
//  NOT changed (on purpose, to be done later): #1 emergency refund in the outer catch,
//  #9 order of checks before the wallet debit.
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

// [FIX #10] Round money to 2 decimals (matches the decimal(12,2) columns).
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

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
                if (recharge.status === "Success") {
                    recharge.status = "Disputed";
                    await recharge.save();
                    setImmediate(() => this.processDispute(id, recharge.id).catch((error) => {
                        console.error('[dispute] background step failed:', error.message);
                    }));
                    return response.json({
                        message: "Dispute marked successfully",
                        response: "Success",
                        status: recharge.status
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
    // [DISPUTE-FIX] Background part of a dispute: ask the vendor, log the replies, notify the client.
    async processDispute(userId, rechargeId) {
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
            // Re-read so nothing changed meanwhile is overwritten
            const fresh = await Recharge.find(rechargeId);
            if (fresh) {
                if (vendorSaysSuccess && fresh.status === recharge_status[3]) {
                    fresh.status = recharge_status[1];
                }
                let entries;
                try {
                    entries = JSON.parse(fresh.responses || '[]');
                    if (!Array.isArray(entries)) entries = [entries];
                } catch {
                    entries = [{ previous: fresh.responses }];
                }
                fresh.responses = JSON.stringify([...entries, ...log]);
                await fresh.save();
                recharge.status = fresh.status;
            }
        }
        if (recharge.operator_id) {
            const op = await Operator.query().where('id', recharge.operator_id).select(['operator_code']).first();
            if (op) {
                await CallbackManager(userId, recharge.request_id, recharge.response_id, op.operator_code, recharge.status);
            }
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
        // [FIX #2] true once the request has been sent to the vendor. After that point we
        // can no longer be sure the vendor did NOT process the recharge.
        let requestSent = false;
        // [FIX #11] Build the log entry as a real object; the caller stores it with JSON.stringify.
        const buildLog = async () => ({
            url: finalUri,
            response: rawData,
            time: await handleTimeTakenInSec(t1, performance.now()),
            msg,
        });
        try {
            const api = await RechargeApi.query()
                .where('id', apiId)
                .select([
                    'id', 'name', 'api_method', 'recharge_request_url', 'status_key', 'liveid_key',
                    'response_id_key', 'message_key', 'success_codes', 'failed_codes'
                ])
                .first();
            msg = "API not found";
            if (api && opCode !== undefined) {
                const apiOperaorCode = await RechargeApiOperator.query()
                    .where('recharge_api', api.id)
                    .andWhere('operator_id', opCode)
                    .first();
                msg = "Operator code is wrong or not found";
                if (apiOperaorCode) {
                    // [FIX #5] The 'choices' check used to sit inside the 'range' branch and could
                    // never run, so 'choices' vendors always rejected the amount.
                    // [FIX #6] Range limits are now included (>= / <=) instead of (> / <).
                    // [FIX #7] Choices are compared as exact values, not substrings.
                    const fit = amountFitsRule(amount, apiOperaorCode);
                    msg = "Amount can not be accepted by choosen API";
                    if (fit === true) {
                        finalUri = api.recharge_request_url
                            .replace('{MOBILE}', account.toString())
                            .replace('{AMOUNT}', amount.toString())
                            .replace('{OPERATOR}', apiOperaorCode.operator_code)
                            .replace('{TID}', tid);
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
                        const statusKey = res[api.status_key];
                        // [FIX #7] Exact match against success_codes / failed_codes (was substring match).
                        if (inList(statusKey, api.success_codes) || statusKey === "Success" || statusKey === "success") {
                            status = recharge_status[1];
                        }
                        else if (inList(statusKey, api.failed_codes) || statusKey === "Failed" || statusKey === "failed" || statusKey === "fail" || statusKey === "Fail") {
                            status = recharge_status[2];
                        }
                        else {
                            status = recharge_status[0];
                        }
                        msg = "Recharge request submitted successfully.";
                        return {
                            liveId,
                            vendorId,
                            status,
                            msg,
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
                }
                return {
                    liveId,
                    vendorId,
                    status: recharge_status[0],
                    msg,
                    jsonRes: await buildLog(),
                };
            }
            return {
                liveId,
                vendorId,
                status: recharge_status[2],
                msg,
                jsonRes: await buildLog(),
            };
        }
    }

    // !! dummy --

    // async callRechargeApis(apiId, account, amount, opCode, tid) {
    //     const t1 = performance.now();
    //     let liveId   = null;
    //     let vendorId = null;
    //     let status;
    //     let finalUri;
    //     let msg = '';
    //     let rawData;

    //     try {
    //         const api = await RechargeApi.query()
    //             .where('id', apiId)
    //             .select([
    //                 'id', 'name', 'api_method', 'recharge_request_url', 'status_key', 'liveid_key',
    //                 'response_id_key', 'message_key', 'success_codes', 'failed_codes'
    //             ])
    //             .first();

    //         if (!api) {
    //             msg = "API not found";
    //             throw new Error(msg);
    //         }

    //         if (opCode === undefined) {
    //             msg = "Operator code is missing";
    //             throw new Error(msg);
    //         }

    //         const apiOperatorCode = await RechargeApiOperator.query()
    //             .where('recharge_api', api.id)
    //             .andWhere('operator_id', opCode)
    //             .first();

    //         if (!apiOperatorCode) {
    //             msg = "Operator code is wrong or not found";
    //             throw new Error(msg);
    //         }

    //         // ── Amount validation ──────────────────────────────────────────────
    //         const rules = apiOperatorCode.transcation_rules;
    //         let fit = false;

    //         if (rules === transcation_rule_choices[0]) {
    //             if (amount > apiOperatorCode.min_range && amount < apiOperatorCode.max_range) {
    //                 fit = true;
    //             }
    //         } else {
    //             if (apiOperatorCode.amount_accepted.includes(amount.toString())) {
    //                 fit = true;
    //             }
    //         }

    //         if (!fit) {
    //             msg = "Amount cannot be accepted by chosen API";
    //             throw new Error(msg);
    //         }

    //         // ── Build the URI that WOULD have been called ──────────────────────
    //         finalUri = api.recharge_request_url
    //             .replace('{MOBILE}',   account.toString())
    //             .replace('{AMOUNT}',   amount.toString())
    //             .replace('{OPERATOR}', apiOperatorCode.operator_code)
    //             .replace('{TID}',      tid);

    //         // ── Simulate network delay ─────────────────────────────────────────
    //         await new Promise(resolve => setTimeout(resolve, 3000));

    //         // ── Dummy response ─────────────────────────────────────────────────
    //         const dummyResponse = {
    //             status:     "Success",
    //             liveId:     `LIVE-${Date.now()}`,
    //             responseId: `RES-${tid}-${apiId}`,
    //             message:    "Recharge successful (simulated)",
    //             operator:   opCode,
    //             account:    account,
    //             amount:     amount,
    //         };

    //         rawData  = JSON.stringify(dummyResponse);
    //         liveId   = dummyResponse.liveId;
    //         vendorId = dummyResponse.responseId;
    //         status   = recharge_status[1]; // Success
    //         msg      = "Request submitted.";

    //         const t2 = performance.now();
    //         const t  = await handleTimeTakenInSec(t1, t2);

    //         return {
    //             liveId,
    //             vendorId,
    //             status,
    //             msg,
    //             jsonRes: JSON.stringify({ url: finalUri, response: dummyResponse, time: t, msg }),
    //         };

    //     } catch (error) {
    //         if (!msg) msg = error.message ?? 'Unknown error';

    //         const t2 = performance.now();
    //         const t  = await handleTimeTakenInSec(t1, t2);

    //         return {
    //             liveId,
    //             vendorId,
    //             status:  recharge_status[2],
    //             msg,
    //             jsonRes: JSON.stringify({ url: finalUri, response: rawData ?? null, time: t, msg }),
    //         };
    //     }
    // }

    // async handleRecharge({ request, response }) {
    //     const { id } = request.body();
    //     const { accountNumber: account, amount, operator: op, reqId: tid } = request.only(['accountNumber', 'amount', 'operator', 'reqId']);
    //     if (!account || account.length !== 10 || !amount || !op || !tid || tid.length < 1) {
    //         return response.status(403).json({
    //             account,
    //             amount,
    //             op,
    //             tid,
    //             msg: "Insufficient data provided",
    //             status: "Failed"
    //         });
    //     }

    //     // ========================================================================
    //     // FINE-GRAINED LOCKING STRATEGY:
    //     // Lock key is now user-specific (user.wallet.${userId}) to prevent
    //     // concurrent wallet operations for the same user across multiple requests.
    //     // Lock will be acquired/released multiple times during execution:
    //     //   1. First acquisition: Initial wallet read + balance check + debit
    //     //   2. Lock RELEASED during external API calls (expensive operations)
    //     //   3. Re-acquired for final wallet adjustments based on API result
    //     // ========================================================================
    //     const lockKey = `user.wallet.${id}`; // ← CHANGED: Lock per user, not per request
    //     const lock = locks.createLock(lockKey);
    //     const t1 = performance.now();

    //     let trxCommitted = false;
    //     const trx = await db.transaction();

    //     try {
    //         // ====================================================================
    //         // CRITICAL SECTION 1: ACQUIRE LOCK FOR INITIAL WALLET OPERATIONS
    //         // Purpose: Protect wallet read + balance validation + initial debit
    //         // This ensures atomic read-check-write for the wallet balance
    //         // ====================================================================
    //         await lock.acquire();
    //         let lockHeld = true; // Track lock state for proper cleanup

    //         const user = await User.query()
    //             .where('id', id)
    //             .select(['id', 'outlet', 'role', 'ip', 'slab_id', 'is_Active'])
    //             .preload('wallet', walletQuery => walletQuery.select(['id', 'balance', 'capping']))
    //             .preload('user_api_switch')
    //             .first();
    //         if (!user || !user.is_Active) {
    //             await lock.release();
    //             lockHeld = false;
    //             await trx.rollback();
    //             trxCommitted = true;
    //             return response.status(401).json({
    //                 response: recharge_status[2],
    //                 error: "Seems you are not active!!"
    //             });
    //         }
    //         const slabInfo = await CommissionSlab.query()
    //             .where('slab_master_id', user.slab_id)
    //             .andWhere('operator_code', op)
    //             .select(['id', 'commission', 'surcharge', 'operator_id'])
    //             .preload('operator', opQuery => opQuery.select('*'))
    //             .first();
    //         if (!slabInfo || !slabInfo.operator.id) {
    //             await trx.rollback();
    //             trxCommitted = true;
    //             await lock.release();
    //             lockHeld = false;
    //             return response.status(401).json({
    //                 response: recharge_status[2],
    //                 error: "Wrong operator info."
    //             });
    //         }
    //         let commission = 0;
    //         let currentStatus = 'Pending';
    //         let message = '';
    //         let amountToDebit = 0;
    //         let closingBal = user.wallet.balance;
    //         let liveId = null;
    //         let openingBal = user.wallet.balance;
    //         let opId;
    //         let amountDebited = false;
    //         const responseId = await generateUniqueResId();
    //         const apiRequestNumber = 0;
    //         const t2 = performance.now();
    //         const t = await handleTimeTakenInSec(t1, t2);
    //         const recharge = await Recharge.create({
    //             user_id: user.id,
    //             outlet_name: user.outlet,
    //             mobile_number: account,
    //             operator_id: slabInfo.operator.id,
    //             operator_name: slabInfo.operator.operator_name,
    //             request_id: tid,
    //             live_id: liveId,
    //             response_id: responseId,
    //             status: currentStatus !== 'Failed' ? recharge_status[0] : recharge_status[2],
    //             opening_bal: user.wallet.balance,
    //             debited_amount: amountToDebit.toString(),
    //             amount: amount,
    //             commission: commission.toString(),
    //             closing_bal: closingBal.toString(),
    //             request_mode: 'api',
    //             response_time: t,
    //             message: message,
    //             api_request_number: apiRequestNumber,
    //         });
    //         recharge.useTransaction(trx);
    //         await recharge.save();
    //         commission = slabInfo.commission - slabInfo.surcharge;
    //         const transRule = slabInfo.operator.transcation_rules;
    //         if (slabInfo.operator.operator_down) {
    //             currentStatus = "Failed";
    //             message = "Sorry, operator down";
    //             recharge.status = "Failed";
    //             recharge.message = "Sorry, operator down";
    //         }
    //         if (currentStatus !== "Failed") {
    //             if (transRule === transcation_rule_choices[0]) {
    //                 if (amount < slabInfo.operator.min_range || amount > slabInfo.operator.max_range) {
    //                     currentStatus = "Failed";
    //                     message = "Unacceptable amount.";
    //                 }
    //             }
    //             else if (!slabInfo.operator.amount_accepted.includes(amount)) {
    //                 currentStatus = "Failed";
    //                 message = "Unacceptable amount.";
    //             }
    //             else {
    //                 currentStatus = "Failed";
    //                 message = "Unacceptable amount.";
    //             }
    //         }

    //         // ====================================================================
    //         // WALLET DEBIT OPERATION (within lock)
    //         // This is the critical write operation that modifies wallet balance.
    //         // Lock ensures no other concurrent operation can read stale balance
    //         // or perform conflicting updates.
    //         // ====================================================================
    //         if (currentStatus !== "Failed") {
    //             amountToDebit = amount - (amount * Number(commission)) / 100;
    //             const restAmount = Number(openingBal) - amountToDebit;
    //             if (restAmount < user.wallet.capping) {
    //                 currentStatus = "Failed";
    //                 message = "You have less amount. Please recharge your walllet";
    //             }
    //             else {
    //                 closingBal -= amountToDebit;
    //                 user.wallet.balance = closingBal;
    //                 user.wallet.useTransaction(trx);
    //                 await user.wallet.save();
    //                 amountDebited = true;
    //                 recharge.commission = commission.toString();
    //                 message = 'Recharge request accepted';
    //             }
    //         }

    //         // ====================================================================
    //         // END OF CRITICAL SECTION 1: RELEASE LOCK
    //         // At this point, wallet has been debited (if successful).
    //         // We release the lock before making external API calls to improve
    //         // concurrency. The wallet state is captured in local variables
    //         // (openingBal, closingBal, amountDebited) for later use.
    //         // ====================================================================
    //         await lock.release();
    //         lockHeld = false;
    //         const sendResponse = async () => {
    //             return response.status(201).json({
    //                 status: recharge.status,
    //                 message: recharge.message,
    //                 bal: recharge.closing_bal,
    //                 account: recharge.mobile_number,
    //                 amount: amount,
    //                 liveId: recharge.live_id,
    //                 responseId: recharge.response_id
    //             });
    //         };

    //         // ====================================================================
    //         // RESPONSE HANDLERS WITH FINE-GRAINED LOCKING
    //         // Each handler re-acquires the lock ONLY if it needs to modify wallet.
    //         // This ensures wallet operations remain atomic while allowing
    //         // concurrent processing of other user operations during API calls.
    //         // ====================================================================

    //         const sendSuccessResponse = async () => {
    //             const t2 = performance.now();
    //             const t = await handleTimeTakenInSec(t1, t2);

    //             // ================================================================
    //             // CRITICAL SECTION 2A: RE-ACQUIRE LOCK FOR CONDITIONAL DEBIT
    //             // If amount wasn't debited earlier (edge case), debit now.
    //             // Lock prevents race condition where another request could
    //             // read stale balance between our check and write.
    //             // ================================================================
    //             if (amountDebited === false) {
    //                 await lock.acquire();
    //                 lockHeld = true;

    //                 closingBal -= amountToDebit;
    //                 user.wallet.balance = closingBal;
    //                 user.wallet.useTransaction(trx);
    //                 await user.wallet.save();

    //                 await lock.release();
    //                 lockHeld = false;
    //             }

    //             recharge.commission = commission.toString();
    //             recharge.closing_bal = closingBal.toString();
    //             recharge.debited_amount = amountToDebit.toString();
    //             recharge.response_time = t;
    //             recharge.useTransaction(trx);
    //             await recharge.save();
    //             await trx.commit();
    //             trxCommitted = true;
    //             return await sendResponse();
    //         };

    //         const sendPendingResponse = async () => {
    //             const t2 = performance.now();
    //             const t = await handleTimeTakenInSec(t1, t2);

    //             // ================================================================
    //             // CRITICAL SECTION 2B: RE-ACQUIRE LOCK FOR CONDITIONAL DEBIT
    //             // Same logic as sendSuccessResponse - debit if not done earlier.
    //             // ================================================================
    //             if (amountDebited === false) {
    //                 await lock.acquire();
    //                 lockHeld = true;

    //                 closingBal -= amountToDebit;
    //                 user.wallet.balance = closingBal;
    //                 user.wallet.useTransaction(trx);
    //                 await user.wallet.save();

    //                 await lock.release();
    //                 lockHeld = false;
    //             }

    //             recharge.commission = commission.toString();
    //             recharge.closing_bal = closingBal.toString();
    //             recharge.debited_amount = amountToDebit.toString();
    //             recharge.response_time = t;
    //             recharge.useTransaction(trx);
    //             await recharge.save();
    //             await trx.commit();
    //             trxCommitted = true;
    //             return await sendResponse();
    //         };

    //         const sendFailedResponse = async () => {
    //             // ================================================================
    //             // CRITICAL SECTION 2C: RE-ACQUIRE LOCK FOR WALLET REFUND
    //             // If we previously debited funds but the operation failed,
    //             // we must refund atomically. 
    //             // 
    //             // IMPORTANT: We ADD back the debited amount rather than restoring
    //             // to openingBal to avoid race conditions. Between our initial debit
    //             // and this refund, another request might have modified the balance.
    //             // Adding back preserves those concurrent changes.
    //             // ================================================================
    //             if (amountDebited === true) {
    //                 await lock.acquire();
    //                 lockHeld = true;

    //                 // Refund by adding back the debited amount (safer than restoring to openingBal)
    //                 user.wallet.balance += amountToDebit;
    //                 user.wallet.useTransaction(trx);
    //                 await user.wallet.save();

    //                 await lock.release();
    //                 lockHeld = false;
    //             }

    //             const t2 = performance.now();
    //             const t = await handleTimeTakenInSec(t1, t2);
    //             recharge.response_time = t;
    //             recharge.useTransaction(trx);
    //             await recharge.save();
    //             await trx.commit();
    //             trxCommitted = true;
    //             return await sendResponse();
    //         };

    //         const ifAPInotFound = async () => {
    //             recharge.status = "Failed";
    //             recharge.message = "Something went wrong";

    //             // ================================================================
    //             // CRITICAL SECTION 2D: RE-ACQUIRE LOCK FOR WALLET REFUND
    //             // Similar to sendFailedResponse - refund if we debited earlier.
    //             // ADD back the amount rather than restoring to avoid race conditions.
    //             // ================================================================
    //             if (amountDebited === true) {
    //                 await lock.acquire();
    //                 lockHeld = true;

    //                 // Refund by adding back the debited amount (safer than restoring to openingBal)
    //                 user.wallet.balance += amountToDebit;
    //                 user.wallet.useTransaction(trx);
    //                 await user.wallet.save();

    //                 await lock.release();
    //                 lockHeld = false;
    //             }

    //             const t2 = performance.now();
    //             const t = await handleTimeTakenInSec(t1, t2);
    //             recharge.response_time = t;
    //             recharge.useTransaction(trx);
    //             await recharge.save();
    //             await trx.commit();
    //             trxCommitted = true;
    //             return await sendResponse();
    //         };
    //         if (currentStatus === "Failed") {
    //             recharge.status = "Failed";
    //             recharge.message = message;
    //             return await sendFailedResponse();
    //         }

    //         // ========================================================================
    //         // NON-CRITICAL SECTION: VALIDATION & API CALLS (LOCK NOT HELD)
    //         // The following operations happen WITHOUT holding the wallet lock:
    //         //   - Transaction rule validation
    //         //   - External recharge API calls (potentially slow, 1-10+ seconds)
    //         //   - Recharge record updates
    //         // 
    //         // WHY IT'S SAFE:
    //         //   - Wallet has already been debited (if funds were sufficient)
    //         //   - All wallet state is captured in local variables
    //         //   - Other user operations can proceed concurrently
    //         //   - If needed, lock will be re-acquired for final wallet adjustment
    //         // ========================================================================

    //         const apiSwitchTranscationChoices = user.user_api_switch.transcation_rules;
    //         if (apiSwitchTranscationChoices === transcation_rule_choices[0]) {
    //             if (amount < user.user_api_switch.min_range || amount > user.user_api_switch.max_range) {
    //                 currentStatus = "Failed";
    //                 message = "Unacceptable amount.";
    //             }
    //         }
    //         else {
    //             if (!user.user_api_switch.amount_accepted.includes(amount)) {
    //                 currentStatus = "Failed";
    //                 message = "Unacceptable amount.";
    //             }
    //         }
    //         if (currentStatus === "Failed") {
    //             recharge.status = "Failed";
    //             recharge.message = message;
    //             recharge.useTransaction(trx);
    //             await recharge.save();
    //             return await sendFailedResponse();
    //         }
    //         opId = slabInfo.operator.id.toString();
    //         const jsonRes = [];
    //         const userSwitch = user.user_api_switch.user_api_switch_choices;
    //         let nextCallable = false;

    //         // External API calls happen here - lock is NOT held during these operations
    //         const handleRechargeHere = async (api) => {
    //             nextCallable = false;
    //             const res = await this.callRechargeApis(api, account, amount, opId, recharge.id.toString());
    //             jsonRes.push(res.jsonRes);
    //             recharge.vendor_id = res.vendorId;
    //             recharge.live_id = res.liveId;
    //             recharge.status = res.status;
    //             recharge.api_request_number += 1;
    //             recharge.responses = jsonRes.toString();
    //             recharge.message = res.msg;
    //             recharge.api_id = api;
    //             recharge.useTransaction(trx);
    //             await recharge.save();
    //             if (res.status === "Failed" || "failed") {
    //                 nextCallable = true;
    //             }
    //         };
    //         if (userSwitch === user_api_switch_choices[1]) {
    //             recharge.status = "Failed";
    //             recharge.message = "Seems, you are blocked.";
    //             return await sendFailedResponse();
    //         }
    //         else if (userSwitch === user_api_switch_choices[2]) {
    //             const apiId = user.user_api_switch.recharge_api_id;
    //             if (apiId) {
    //                 await handleRechargeHere(apiId);
    //             }
    //             else {
    //                 return await ifAPInotFound();
    //             }
    //         }
    //         else if (userSwitch === user_api_switch_choices[3]) {
    //             const apiId = slabInfo.operator.recharge_api;
    //             if (apiId) {
    //                 await handleRechargeHere(apiId);
    //             }
    //             else {
    //                 return await ifAPInotFound();
    //             }
    //         }
    //         else if (userSwitch === user_api_switch_choices[4]) {
    //             const APIs = await UserApiSwitchGroup.query()
    //                 .where('user_api_switch_id', user.user_api_switch.id)
    //                 .andWhere('operator_id', slabInfo.operator.id)
    //                 .andWhere('operator_blocked', false)
    //                 .select(['id', 'recharge_api_id'])
    //                 .orderBy('priority_number', 'desc');
    //             if (APIs.length > 0) {
    //                 const l = APIs.length;
    //                 for (let i = 0; i < l; i++) {
    //                     await handleRechargeHere(APIs[i].recharge_api_id);
    //                     if (recharge.status !== "Failed")
    //                         break;
    //                 }
    //             }
    //             else {
    //                 return await ifAPInotFound();
    //             }
    //         }
    //         else if (userSwitch === user_api_switch_choices[0]) {
    //             const APIs = await RechargeApi.query().select(['id']);
    //             if (APIs.length > 0) {
    //                 const l = APIs.length;
    //                 for (let i = 0; i < l; i++) {
    //                     await handleRechargeHere(APIs[i].id);
    //                     if (nextCallable === false)
    //                         break;
    //                 }
    //             }
    //             else {
    //                 return await ifAPInotFound();
    //             }
    //         }
    //         if (recharge.status === recharge_status[2]) {
    //             return await sendFailedResponse();
    //         }
    //         else if (recharge.status === recharge_status[0]) {
    //             return await sendPendingResponse();
    //         }
    //         else {
    //             return await sendSuccessResponse();
    //         }
    //     }
    //     catch (error) {
    //         console.error(error.message);

    //         // Rollback transaction if not already committed
    //         if (trxCommitted === false) {
    //             await trx.rollback();
    //             trxCommitted = true;
    //         }

    //         // ====================================================================
    //         // ERROR HANDLER: SAFE LOCK RELEASE
    //         // Only release lock if it's currently held. The lockHeld flag tracks
    //         // whether the lock is currently acquired, preventing double-release
    //         // errors and ensuring proper cleanup in all error scenarios.
    //         // ====================================================================
    //         if (lockHeld) {
    //             await lock.release();
    //             lockHeld = false;
    //         }

    //         return response.status(201).json({
    //             status: "Failed",
    //             message: "Something went wrong",
    //             account: account,
    //             amount: amount,
    //             liveId: null,
    //             responseId: null
    //         });
    //     }
    // }

    //-- very new
    // async callRechargeApis(apiId, account, amount, opCode, tid) {
    //     const t1 = performance.now();
    //     let liveId = null;
    //     let vendorId = null;
    //     let status;
    //     let finalUri;
    //     let res;
    //     let msg = '';
    //     let rawData;

    //     try {
    //         const api = await RechargeApi.query()
    //             .where('id', apiId)
    //             .select([
    //                 'id', 'name', 'api_method', 'recharge_request_url', 'status_key',
    //                 'liveid_key', 'response_id_key', 'message_key', 'success_codes', 'failed_codes'
    //             ])
    //             .first();

    //         if (!api) {
    //             msg = "API not found";
    //             throw new Error(msg);
    //         }

    //         if (opCode === undefined) {
    //             msg = "Operator code is missing";
    //             throw new Error(msg);
    //         }

    //         const apiOperatorCode = await RechargeApiOperator.query()
    //             .where('recharge_api', api.id)
    //             .andWhere('operator_id', opCode)
    //             .first();

    //         if (!apiOperatorCode) {
    //             msg = "Operator code is wrong or not found";
    //             throw new Error(msg);
    //         }

    //         // ── Amount validation ──────────────────────────────────────────────────
    //         const rules = apiOperatorCode.transcation_rules;
    //         let fit = false;

    //         if (rules === transcation_rule_choices[0]) {
    //             // Range-based rule
    //             if (amount > apiOperatorCode.min_range && amount < apiOperatorCode.max_range) {
    //                 fit = true;
    //             }
    //         } else {
    //             // Fixed-amount rule
    //             const amountStr = amount.toString();
    //             if (apiOperatorCode.amount_accepted.includes(amountStr)) {
    //                 fit = true;
    //             }
    //         }

    //         if (!fit) {
    //             msg = "Amount cannot be accepted by chosen API";
    //             throw new Error(msg);
    //         }

    //         // ── Build & fire the recharge URL ──────────────────────────────────────
    //         finalUri = api.recharge_request_url
    //             .replace('{MOBILE}',   account.toString())
    //             .replace('{AMOUNT}',   amount.toString())
    //             .replace('{OPERATOR}', apiOperatorCode.operator_code)
    //             .replace('{TID}',      tid);

    //         const data = api.api_method === 'POST'
    //             ? await axios.post(finalUri)
    //             : await axios.get(finalUri);

    //         rawData = JSON.stringify(data.data);
    //         res     = typeof data.data === 'string' ? JSON.parse(data.data) : data.data;

    //         liveId   = res[api.liveid_key];
    //         vendorId = res[api.response_id_key];

    //         const statusKey        = res[api.status_key];
    //         const successCodes     = api.success_codes ?? [];
    //         const failedCodes      = api.failed_codes  ?? [];
    //         const successKeywords  = ['success', 'Success'];
    //         const failedKeywords   = ['failed', 'Failed', 'fail', 'Fail'];

    //         if (successCodes.includes(statusKey) || successKeywords.includes(statusKey)) {
    //             status = recharge_status[1];
    //         } else if (failedCodes.includes(statusKey) || failedKeywords.includes(statusKey)) {
    //             status = recharge_status[2];
    //         } else {
    //             status = recharge_status[0]; // Pending
    //         }

    //         msg = "Recharge request submitted successfully.";

    //     } catch (err) {
    //         // Keep whatever msg was set before the throw; fall through to build jsonRes
    //         if (!msg) msg = err.message ?? 'Unknown error';
    //         status   = status   ?? recharge_status[2];
    //         liveId   = liveId   ?? null;
    //         vendorId = vendorId ?? null;
    //     }

    //     const t2 = performance.now();
    //     const t  = await handleTimeTakenInSec(t1, t2);

    //     // Build a proper JSON string (was using unquoted keys before)
    //     const jsonRes = JSON.stringify({ url: finalUri, response: rawData, time: t, msg });

    //     return { liveId, vendorId, status, msg, jsonRes };
    // }

    // ─────────────────────────────────────────────────────────────────────────────

    // ═══════════════════════════════════════════════════════════════════════
    // @app-lock-v1 (commented 2026-03-24) — Old handleRecharge with @adonisjs/lock
    // Replaced by @row-lock-v2 below using SELECT ... FOR UPDATE
    // ═══════════════════════════════════════════════════════════════════════

    // //-- very new
    // async handleRecharge({ request, response }) {
    //
    //     // ── 1. Parse query-string params (GET request)
    //     // const qs      = request.qs();
    //     // const id      = qs.uid;
    //     // const account = qs.accountNumber;
    //     // const amount  = Number(qs.amount);
    //     // const op      = qs.operator;
    //     // const tid     = qs.tid;
    //
    //         const { id } = request.body();
    //     const { accountNumber: account, amount, operator: op, reqId: tid } = request.only(['accountNumber', 'amount', 'operator', 'reqId']);
    //
    //     if (!id || !account || account.length !== 10 || !amount || !op || !tid || tid.length < 1) {
    //         return response.status(403).json({
    //             account, amount, op, tid,
    //             msg: "Insufficient data provided - 1",
    //             status: "Failed"
    //         });
    //     }
    //
    //     const lockKey = `user.wallet.${id}`;
    //     const lock    = locks.createLock(lockKey);
    //     const t1      = performance.now();
    //     let trxCommitted = false;
    //     let lockHeld     = false;
    //     const trx        = await db.transaction();
    //
    //     try {
    //         await lock.acquire();
    //         lockHeld = true;
    //         const user = await User.query()
    //             .where('id', id)
    //             .select(['id', 'outlet', 'role', 'ip', 'slab_id', 'is_Active'])
    //             .preload('wallet', wq => wq.select(['id', 'balance', 'capping']))
    //             .preload('user_api_switch')
    //             .first();
    //         if (!user || !user.is_Active) {
    //             await lock.release(); lockHeld = false;
    //             await trx.rollback(); trxCommitted = true;
    //             return response.status(401).json({ response: recharge_status[2], error: "Seems you are not active!!" });
    //         }
    //         const slabInfo = await CommissionSlab.query()
    //             .where('slab_master_id', user.slab_id).andWhere('operator_code', op)
    //             .select(['id', 'commission', 'surcharge', 'operator_id'])
    //             .preload('operator', oq => oq.select('*')).first();
    //         if (!slabInfo?.operator?.id) {
    //             await lock.release(); lockHeld = false;
    //             await trx.rollback(); trxCommitted = true;
    //             return response.status(401).json({ response: recharge_status[2], error: "Wrong operator info." });
    //         }
    //         let commission = slabInfo.commission - slabInfo.surcharge;
    //         let currentStatus = 'Pending'; let message = ''; let amountToDebit = 0;
    //         let openingBal = Number(user.wallet.balance); let closingBal = openingBal;
    //         let liveId = null; let opId; let amountDebited = false;
    //         const responseId = await generateUniqueResId();
    //         const t2 = performance.now(); const t = await handleTimeTakenInSec(t1, t2);
    //         const recharge = await Recharge.create({
    //             user_id: user.id, outlet_name: user.outlet, mobile_number: account,
    //             operator_id: slabInfo.operator.id, operator_name: slabInfo.operator.operator_name,
    //             request_id: tid, live_id: liveId, response_id: responseId,
    //             status: recharge_status[0], opening_bal: openingBal.toString(),
    //             debited_amount: '0', amount, commission: commission.toString(),
    //             closing_bal: closingBal.toString(), request_mode: 'api',
    //             response_time: t, message, api_request_number: 0 });
    //         recharge.useTransaction(trx); await recharge.save();
    //         if (slabInfo.operator.operator_down) {
    //             currentStatus = "Failed"; message = "Sorry, operator down";
    //             recharge.status = "Failed"; recharge.message = message;
    //         }
    //         if (currentStatus !== "Failed") {
    //             const transRule = slabInfo.operator.transcation_rules;
    //             if (transRule === transcation_rule_choices[0]) {
    //                 if (amount < slabInfo.operator.min_range || amount > slabInfo.operator.max_range) {
    //                     currentStatus = "Failed"; message = "Unacceptable amount.";
    //                 }
    //             } else {
    //                 if (!slabInfo.operator.amount_accepted.includes(amount.toString())) {
    //                     currentStatus = "Failed"; message = "Unacceptable amount.";
    //                 }
    //             }
    //         }
    //         if (currentStatus !== "Failed") {
    //             amountToDebit = amount - (amount * Number(commission)) / 100;
    //             const restAmount = openingBal - amountToDebit;
    //             if (restAmount < Number(user.wallet.capping)) {
    //                 currentStatus = "Failed"; message = "Insufficient balance. Please recharge your wallet.";
    //             } else {
    //                 closingBal -= amountToDebit; user.wallet.balance = closingBal;
    //                 user.wallet.useTransaction(trx); await user.wallet.save();
    //                 amountDebited = true; recharge.commission = commission.toString();
    //                 message = 'Recharge request accepted';
    //             }
    //         }
    //         await lock.release(); lockHeld = false;
    //         const buildResponse = () => ({ status: recharge.status, message: recharge.message,
    //             bal: recharge.closing_bal, account: recharge.mobile_number, amount,
    //             liveId: recharge.live_id, responseId: recharge.response_id });
    //         const finaliseRecharge = async (extraFields = {}) => {
    //             const tNow = performance.now();
    //             Object.assign(recharge, { commission: commission.toString(),
    //                 closing_bal: closingBal.toString(), debited_amount: amountToDebit.toString(),
    //                 response_time: await handleTimeTakenInSec(t1, tNow), ...extraFields });
    //             recharge.useTransaction(trx); await recharge.save();
    //             await trx.commit(); trxCommitted = true;
    //             return response.status(201).json(buildResponse());
    //         };
    //         const refundWallet = async () => {
    //             if (!amountDebited) return;
    //             await lock.acquire(); lockHeld = true;
    //             user.wallet.balance = Number(user.wallet.balance) + amountToDebit;
    //             user.wallet.useTransaction(trx); await user.wallet.save();
    //             await lock.release(); lockHeld = false;
    //         };
    //         if (currentStatus === "Failed") {
    //             recharge.status = "Failed"; recharge.message = message;
    //             await refundWallet(); return await finaliseRecharge();
    //         }
    //         const apiSwitchRules = user.user_api_switch.transcation_rules;
    //         if (apiSwitchRules === transcation_rule_choices[0]) {
    //             if (amount < user.user_api_switch.min_range || amount > user.user_api_switch.max_range) {
    //                 currentStatus = "Failed"; message = "Unacceptable amount.";
    //             }
    //         } else {
    //             if (!user.user_api_switch.amount_accepted.includes(amount.toString())) {
    //                 currentStatus = "Failed"; message = "Unacceptable amount.";
    //             }
    //         }
    //         if (currentStatus === "Failed") {
    //             recharge.status = "Failed"; recharge.message = message;
    //             recharge.useTransaction(trx); await recharge.save();
    //             await refundWallet(); return await finaliseRecharge();
    //         }
    //         opId = slabInfo.operator.id.toString();
    //         const jsonRes = []; let nextCallable = false;
    //         const handleRechargeHere = async (apiId) => {
    //             nextCallable = false;
    //             const res = await this.callRechargeApis(apiId, account, amount, opId, recharge.id.toString());
    //             jsonRes.push(res.jsonRes);
    //             recharge.vendor_id = res.vendorId; recharge.live_id = res.liveId;
    //             recharge.status = res.status; recharge.api_request_number += 1;
    //             recharge.responses = jsonRes.toString(); recharge.message = res.msg;
    //             recharge.api_id = apiId; recharge.useTransaction(trx); await recharge.save();
    //             if (res.status === recharge_status[2]) { nextCallable = true; }
    //         };
    //         const userSwitch = user.user_api_switch.user_api_switch_choices;
    //         if (userSwitch === user_api_switch_choices[1]) {
    //             recharge.status = "Failed"; recharge.message = "Seems you are blocked.";
    //             await refundWallet(); return await finaliseRecharge();
    //         } else if (userSwitch === user_api_switch_choices[2]) {
    //             const apiId = user.user_api_switch.recharge_api_id;
    //             if (apiId) { await handleRechargeHere(apiId); }
    //             else { recharge.status = "Failed"; recharge.message = "Something went wrong 1";
    //                 await refundWallet(); return await finaliseRecharge(); }
    //         } else if (userSwitch === user_api_switch_choices[3]) {
    //             const apiId = slabInfo.operator.recharge_api;
    //             if (apiId) { await handleRechargeHere(apiId); }
    //             else { recharge.status = "Failed"; recharge.message = "Something went wrong 2";
    //                 await refundWallet(); return await finaliseRecharge(); }
    //         } else if (userSwitch === user_api_switch_choices[4]) {
    //             const APIs = await UserApiSwitchGroup.query()
    //                 .where('user_api_switch_id', user.user_api_switch.id)
    //                 .andWhere('operator_id', slabInfo.operator.id)
    //                 .andWhere('operator_blocked', false)
    //                 .select(['id', 'recharge_api_id']).orderBy('priority_number', 'desc');
    //             if (APIs.length > 0) {
    //                 for (const api of APIs) { await handleRechargeHere(api.recharge_api_id);
    //                     if (recharge.status !== recharge_status[2]) break; }
    //             } else { recharge.status = "Failed"; recharge.message = "Something went wrong 3";
    //                 await refundWallet(); return await finaliseRecharge(); }
    //         } else if (userSwitch === user_api_switch_choices[0]) {
    //             const APIs = await RechargeApi.query().select(['id']);
    //             if (APIs.length > 0) {
    //                 for (const api of APIs) { await handleRechargeHere(api.id);
    //                     if (!nextCallable) break; }
    //             } else { recharge.status = "Failed"; recharge.message = "Something went wrong 4";
    //                 await refundWallet(); return await finaliseRecharge(); }
    //         }
    //         if (recharge.status === recharge_status[2]) {
    //             await refundWallet(); return await finaliseRecharge();
    //         } else if (recharge.status === recharge_status[0]) {
    //             return await finaliseRecharge();
    //         } else { return await finaliseRecharge(); }
    //     } catch (error) {
    //         console.error("handleRecharge error:", error.message);
    //         if (!trxCommitted) { await trx.rollback(); trxCommitted = true; }
    //         if (lockHeld) { await lock.release(); lockHeld = false; }
    //         return response.status(500).json({ status: "Failed", message: "Something went wrong 5",
    //             account, amount, liveId: null, responseId: null });
    //     }
    // }

    // ═══════════════════════════════════════════════════════════════════════
    // @row-lock-v2 (2026-03-24) — handleRecharge with DB row-level locking
    // Uses SELECT ... FOR UPDATE instead of @adonisjs/lock
    // Two short-lived transactions: Trx1 (debit) + Trx2 (refund if needed)
    // External API calls happen with NO lock/transaction held
    // ═══════════════════════════════════════════════════════════════════════

    // async handleRecharge({ request, response }) {

    // // ── 1. Parse & validate input ─────────────────────────────────────────
    // const { id } = request.body();
    // const { accountNumber: account, amount, operator: op, reqId: tid } = request.only(['accountNumber', 'amount', 'operator', 'reqId']);

    // if (!id || !account || account.length !== 10 || !amount || !op || !tid || tid.length < 1) {
    //     return response.status(403).json({
    //         account, amount, op, tid,
    //         msg: "Insufficient data provided - 1",
    //         status: "Failed"
    //     });
    // }

    // const t1 = performance.now();
    // let amountDebited = false;
    // let amountToDebit = 0;
    // let rechargeId = null;
    // let recharge;

    // try {
    //     // ── 2. Read-only queries (no transaction needed) ──────────────────
    //     const user = await User.query()
    //         .where('id', id)
    //         .select(['id', 'outlet', 'role', 'ip', 'slab_id', 'is_Active'])
    //         .preload('user_api_switch')
    //         .first();

    //     if (!user || !user.is_Active) {
    //         return response.status(401).json({
    //             response: recharge_status[2],
    //             error: "Seems you are not active!!"
    //         });
    //     }

    //     const slabInfo = await CommissionSlab.query()
    //         .where('slab_master_id', user.slab_id)
    //         .andWhere('operator_code', op)
    //         .select(['id', 'commission', 'surcharge', 'operator_id'])
    //         .preload('operator', oq => oq.select('*'))
    //         .first();

    //     if (!slabInfo?.operator?.id) {
    //         return response.status(401).json({
    //             response: recharge_status[2],
    //             error: "Wrong operator info."
    //         });
    //     }

    //     // ══════════════════════════════════════════════════════════════════
    //     // PHASE 1: Short-lived transaction — wallet debit + recharge create
    //     // ROW-LEVEL LOCK via SELECT ... FOR UPDATE on the wallet row
    //     // Lock is automatically released when trx1 commits/rolls back
    //     // ══════════════════════════════════════════════════════════════════

    //     let commission = slabInfo.commission - slabInfo.surcharge;
    //     let currentStatus = 'Pending';
    //     let message = '';
    //     let openingBal = 0;
    //     let closingBal = 0;

    //     const trx1 = await db.transaction();

    //     try {
    //         // SELECT ... FOR UPDATE — acquires exclusive row-level lock
    //         const wallet = await Wallet.query({ client: trx1 })
    //             .where('user_id', id)
    //             .select(['id', 'user_id', 'balance', 'capping'])
    //             .forUpdate()
    //             .first();

    //         if (!wallet) {
    //             await trx1.rollback();
    //             return response.status(401).json({
    //                 response: recharge_status[2],
    //                 error: "Wallet not found."
    //             });
    //         }

    //         openingBal = Number(wallet.balance);
    //         closingBal = openingBal;

    //         // ── Operator / amount validations ─────────────────────────────
    //         if (slabInfo.operator.operator_down) {
    //             currentStatus = "Failed";
    //             message = "Sorry, operator down";
    //         }

    //         if (currentStatus !== "Failed") {
    //             const transRule = slabInfo.operator.transcation_rules;
    //             if (transRule === transcation_rule_choices[0]) {
    //                 if (amount < slabInfo.operator.min_range || amount > slabInfo.operator.max_range) {
    //                     currentStatus = "Failed";
    //                     message = "Unacceptable amount.";
    //                 }
    //             } else {
    //                 if (!slabInfo.operator.amount_accepted.includes(amount.toString())) {
    //                     currentStatus = "Failed";
    //                     message = "Unacceptable amount.";
    //                 }
    //             }
    //         }

    //         // ── Wallet debit (only if all validations passed) ─────────────
    //         if (currentStatus !== "Failed") {
    //             amountToDebit = amount - (amount * Number(commission)) / 100;
    //             const restAmount = openingBal - amountToDebit;

    //             if (restAmount < Number(wallet.capping)) {
    //                 currentStatus = "Failed";
    //                 message = "Insufficient balance. Please recharge your wallet.";
    //             } else {
    //                 closingBal -= amountToDebit;
    //                 wallet.balance = closingBal;
    //                 await wallet.save();   // saves within trx1 (auto-bound via query client)
    //                 amountDebited = true;
    //                 message = 'Recharge request accepted';
    //             }
    //         }

    //         // ── Create recharge record INSIDE the transaction ─────────────
    //         const responseId = await generateUniqueResId();
    //         const t2 = performance.now();
    //         const t = await handleTimeTakenInSec(t1, t2);

    //         recharge = new Recharge();
    //         recharge.fill({
    //             user_id: user.id,
    //             outlet_name: user.outlet,
    //             mobile_number: account,
    //             operator_id: slabInfo.operator.id,
    //             operator_name: slabInfo.operator.operator_name,
    //             request_id: tid,
    //             live_id: null,
    //             response_id: responseId,
    //             status: currentStatus === 'Failed' ? recharge_status[2] : recharge_status[0],
    //             opening_bal: openingBal.toString(),
    //             debited_amount: amountDebited ? amountToDebit.toString() : '0',
    //             amount: amount,
    //             commission: commission.toString(),
    //             closing_bal: closingBal.toString(),
    //             request_mode: 'api',
    //             response_time: t,
    //             message: message,
    //             api_request_number: 0,
    //         });
    //         recharge.useTransaction(trx1);
    //         await recharge.save();
    //         rechargeId = recharge.id;

    //         // COMMIT trx1 → row lock released, wallet debited, recharge created
    //         await trx1.commit();

    //     } catch (trx1Error) {
    //         await trx1.rollback();
    //         throw trx1Error;   // re-throw to outer catch
    //     }

    //     // Clear transaction binding so subsequent saves use default connection
    //     recharge.$trx = undefined;

    //     // ── Response helpers ──────────────────────────────────────────────
    //     const buildResponse = () => ({
    //         status: recharge.status,
    //         message: recharge.message,
    //         bal: recharge.closing_bal,
    //         account: recharge.mobile_number,
    //         amount,
    //         liveId: recharge.live_id,
    //         responseId: recharge.response_id,
    //     });

    //     // ── Refund helper: NEW short-lived transaction with row lock ──────
    //     // Uses a fresh forUpdate() lock so no stale data is read.
    //     // ADDs back the amount (not restore to openingBal) to preserve
    //     // any concurrent wallet changes by other requests.
    //     const refundWallet = async () => {
    //         if (!amountDebited) return;
    //         const trxRefund = await db.transaction();
    //         try {
    //             const walletForRefund = await Wallet.query({ client: trxRefund })
    //                 .where('user_id', id)
    //                 .select(['id', 'user_id', 'balance'])
    //                 .forUpdate()
    //                 .first();
    //             if (walletForRefund) {
    //                 walletForRefund.balance = Number(walletForRefund.balance) + amountToDebit;
    //                 await walletForRefund.save();
    //                 closingBal = Number(walletForRefund.balance);
    //             }
    //             await trxRefund.commit();
    //             amountDebited = false;
    //         } catch (refundError) {
    //             await trxRefund.rollback();
    //             console.error("refundWallet error:", refundError.message);
    //             throw refundError;
    //         }
    //     };

    //     // ── Finalise helper: update recharge record (no trx needed) ──────
    //     const finaliseRecharge = async (extraFields = {}) => {
    //         const tNow = performance.now();
    //         Object.assign(recharge, {
    //             commission: commission.toString(),
    //             closing_bal: closingBal.toString(),
    //             debited_amount: amountDebited ? amountToDebit.toString() : '0',
    //             response_time: await handleTimeTakenInSec(t1, tNow),
    //             ...extraFields,
    //         });
    //         await recharge.save();
    //         return response.status(201).json(buildResponse());
    //     };

    //     // ── Early exit: validation already failed ─────────────────────────
    //     if (currentStatus === "Failed") {
    //         await refundWallet();          // no-op if amountDebited is false
    //         return await finaliseRecharge();
    //     }

    //     // ══════════════════════════════════════════════════════════════════
    //     // PHASE 2: API validation + external calls (NO lock, NO trx)
    //     // ══════════════════════════════════════════════════════════════════

    //     // API switch amount validation
    //     const apiSwitchRules = user.user_api_switch.transcation_rules;
    //     if (apiSwitchRules === transcation_rule_choices[0]) {
    //         if (amount < user.user_api_switch.min_range || amount > user.user_api_switch.max_range) {
    //             currentStatus = "Failed";
    //             message = "Unacceptable amount.";
    //         }
    //     } else {
    //         if (!user.user_api_switch.amount_accepted.includes(amount.toString())) {
    //             currentStatus = "Failed";
    //             message = "Unacceptable amount.";
    //         }
    //     }

    //     if (currentStatus === "Failed") {
    //         recharge.status = "Failed";
    //         recharge.message = message;
    //         await recharge.save();
    //         await refundWallet();
    //         return await finaliseRecharge();
    //     }

    //     // ── External API calls (lock NOT held) ────────────────────────────
    //     const opId = slabInfo.operator.id.toString();
    //     const jsonRes = [];
    //     let nextCallable = false;

    //     const handleRechargeHere = async (apiId, isLastAttempt = true) => {
    //         nextCallable = false;
    //         const res = await this.callRechargeApis(apiId, account, amount, opId,
    //             recharge.id.toString());
    //         jsonRes.push(res.jsonRes);
    //         recharge.vendor_id = res.vendorId;
    //         recharge.live_id = res.liveId;
    //         recharge.api_request_number += 1;
    //         recharge.responses = jsonRes.toString();
    //         recharge.message = res.msg;
    //         recharge.api_id = apiId;
    //         if (res.status === recharge_status[2]) { // API actually failed
    //             nextCallable = true; // allow trying the next API
    //             // Keep status "Pending" unless this was the last API in the chain
    //             recharge.status = isLastAttempt ?
    //                 recharge_status[2] // "Failed" — no more APIs left
    //                 :
    //                 recharge_status[1]; // "Pending" — use your pending
    //             index here
    //             if (!isLastAttempt) {
    //                 recharge.message = "Pending — trying next API"; // optional, or keep
    //                 res.msg
    //             }
    //         } else {
    //             recharge.status = res.status; // Success (or whatever the API
    //             returned)
    //     }
    //     await recharge.save();
    //     };

    //     const userSwitch = user.user_api_switch.user_api_switch_choices;

    //     if (userSwitch === user_api_switch_choices[1]) {
    //         // User is blocked
    //         recharge.status = "Failed";
    //         recharge.message = "Seems you are blocked.";
    //         await refundWallet();
    //         return await finaliseRecharge();

    //     } else if (userSwitch === user_api_switch_choices[2]) {
    //         const apiId = user.user_api_switch.recharge_api_id;
    //         if (apiId) {
    //             await handleRechargeHere(apiId);
    //         } else {
    //             recharge.status = "Failed";
    //             recharge.message = "Something went wrong 1";
    //             await refundWallet();
    //             return await finaliseRecharge();
    //         }

    //     } else if (userSwitch === user_api_switch_choices[3]) {
    //         const apiId = slabInfo.operator.recharge_api;
    //         if (apiId) {
    //             await handleRechargeHere(apiId);
    //         } else {
    //             recharge.status = "Failed";
    //             recharge.message = "Something went wrong 2";
    //             await refundWallet();
    //             return await finaliseRecharge();
    //         }

    //         } else if (userSwitch === user_api_switch_choices[4]) {
    //             const APIs = await UserApiSwitchGroup.query()
    //                 .where('user_api_switch_id', user.user_api_switch.id)
    //                 .andWhere('operator_id', slabInfo.operator.id)
    //                 .andWhere('operator_blocked', false)
    //                 .select(['id', 'recharge_api_id'])
    //                 .orderBy('priority_number', 'desc');
    //             if (APIs.length > 0) {
    //                 for (let i = 0; i < APIs.length; i++) {
    //                     const isLast = (i === APIs.length - 1);
    //                     await handleRechargeHere(APIs[i].recharge_api_id, isLast);
    //                     if (!nextCallable) break; // success — stop
    //                 }
    //             } else {
    //                 recharge.status = "Failed";
    //                 recharge.message = "Something went wrong 3";
    //                 await refundWallet();
    //                 return await finaliseRecharge();
    //             }
    //         }

    //             } else if (userSwitch === user_api_switch_choices[0]) {
    //                 const APIs = await RechargeApi.query().select(['id']);
    //                 if (APIs.length > 0) {
    //                     for (let i = 0; i < APIs.length; i++) {
    //                         const isLast = (i === APIs.length - 1);
    //                         await handleRechargeHere(APIs[i].id, isLast);
    //                         if (!nextCallable) break;
    //                     }
    //                 } else {
    //                     recharge.status = "Failed";
    //                     recharge.message = "Something went wrong 4";
    //                     await refundWallet();
    //                     return await finaliseRecharge();
    //                 }
    //             }

    //     // ══════════════════════════════════════════════════════════════════
    //     // PHASE 3: Final outcome — refund if failed, otherwise finalise
    //     // If refund is needed, a new transaction with forUpdate() handles it
    //     // ══════════════════════════════════════════════════════════════════

    //     if (recharge.status === recharge_status[2]) {
    //         // Failed — refund wallet
    //         await refundWallet();
    //         return await finaliseRecharge();
    //     } else if (recharge.status === recharge_status[0]) {
    //         // Pending — keep debit, commit as-is
    //         return await finaliseRecharge();
    //     } else {
    //         // Success
    //         return await finaliseRecharge();
    //     }

    // } catch (error) {
    //     console.error("handleRecharge error:", error.message);

    //     // ── Emergency refund: wallet was debited (trx1 committed) but ────
    //     // ── something crashed before normal refund could run ──────────────
    //     if (amountDebited) {
    //         try {
    //             const trxEmergency = await db.transaction();
    //             try {
    //                 const walletForRefund = await Wallet.query({ client: trxEmergency })
    //                     .where('user_id', id)
    //                     .select(['id', 'user_id', 'balance'])
    //                     .forUpdate()
    //                     .first();
    //                 if (walletForRefund) {
    //                     walletForRefund.balance = Number(walletForRefund.balance) + amountToDebit;
    //                     await walletForRefund.save();
    //                 }
    //                 if (rechargeId) {
    //                     await Recharge.query({ client: trxEmergency })
    //                         .where('id', rechargeId)
    //                         .update({ status: 'Failed', message: 'Something went wrong - auto refunded' });
    //                 }
    //                 await trxEmergency.commit();
    //             } catch (innerErr) {
    //                 await trxEmergency.rollback();
    //                 throw innerErr;
    //             }
    //         } catch (refundError) {
    //             console.error("CRITICAL: Emergency refund failed for user", id, "amount", amountToDebit, "error:", refundError.message);
    //         }
    //     }

    //     return response.status(500).json({
    //         status: "Failed",
    //         message: "Something went wrong 5",
    //         account,
    //         amount,
    //         liveId: null,
    //         responseId: null,
    //     });
    // }}
    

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
        if (!op)      missing.push('operator');
        if (!tid)     missing.push('reqId');
        if (!amountValid) missing.push('amount (whole number, 1 to 999999)');
        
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
                    error: "Seems you are not active!!"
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
                    error: "Wrong operator info."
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
                    message = "Sorry, operator down";
                }
                if (currentStatus !== "Failed") {
                    // [FIX #7] exact-value match for 'choices' (was substring match).
                    // [FIX #8] empty amount_accepted no longer crashes; it just rejects the amount.
                    if (!amountFitsRule(amount, slabInfo.operator)) {
                        currentStatus = "Failed";
                        message = "Unacceptable amount.";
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
                        message = 'Recharge request accepted';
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
                throw trx1Error;   // re-throw to outer catch
            }
            // Clear transaction binding so subsequent saves use default connection
            recharge.$trx = undefined;
            // ── Response helpers ──────────────────────────────────────────────
            const buildResponse = () => ({
                status: recharge.status,
                message: recharge.message,
                bal: recharge.closing_bal,
                account: recharge.mobile_number,
                amount,
                liveId: recharge.live_id,
                responseId: recharge.response_id,
            });
            // ── Refund helper: NEW short-lived transaction with row lock ──────
            // Uses a fresh forUpdate() lock so no stale data is read.
            // ADDs back the amount (not restore to openingBal) to preserve
            // any concurrent wallet changes by other requests.
            const refundWallet = async () => {
                if (!amountDebited) return;
                const trxRefund = await db.transaction();
                try {
                    const walletForRefund = await Wallet.query({ client: trxRefund })
                        .where('user_id', id)
                        .select(['id', 'user_id', 'balance'])
                        .forUpdate()
                        .first();
                    if (walletForRefund) {
                        // [FIX #10] rounded to 2 decimals
                        walletForRefund.balance = round2(Number(walletForRefund.balance) + amountToDebit);
                        await walletForRefund.save();
                        closingBal = Number(walletForRefund.balance);
                    }
                    await trxRefund.commit();
                    amountDebited = false;
                } catch (refundError) {
                    await trxRefund.rollback();
                    console.error("refundWallet error:", refundError.message);
                    throw refundError;
                }
            };
            // ── Finalise helper: update recharge record (no trx needed) ──────
            const finaliseRecharge = async (extraFields = {}) => {
                const tNow = performance.now();
                Object.assign(recharge, {
                    commission: commission.toString(),
                    closing_bal: closingBal.toString(),
                    debited_amount: amountDebited ? amountToDebit.toString() : '0',
                    response_time: await handleTimeTakenInSec(t1, tNow),
                    ...extraFields,
                });
                await recharge.save();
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
                await refundWallet();          // no-op if amountDebited is false
                return await finaliseRecharge();
            }
            // ══════════════════════════════════════════════════════════════════
            // PHASE 2: API validation + external calls (NO lock, NO trx)
            // ══════════════════════════════════════════════════════════════════
            // [FIX #8] User has no API switch row → fail cleanly and refund (used to crash with a 500).
            if (!user.user_api_switch) {
                recharge.status = "Failed";
                recharge.message = "API switch not configured.";
                await refundWallet();
                return await finaliseRecharge();
            }
            // API switch amount validation
            // [FIX #7] exact-value match for 'choices'; [FIX #8] empty amount_accepted no longer crashes.
            if (!amountFitsRule(amount, user.user_api_switch)) {
                currentStatus = "Failed";
                message = "Unacceptable amount.";
            }
            if (currentStatus === "Failed") {
                recharge.status = "Failed";
                recharge.message = message;
                await recharge.save();
                await refundWallet();
                return await finaliseRecharge();
            }
            // ── External API calls (lock NOT held) ────────────────────────────
            const opId = slabInfo.operator.id.toString();
            const jsonRes = [];
            let nextCallable = false;
            const handleRechargeHere = async (apiId, isLastAttempt = true) => {
                nextCallable = false;
                const res = await this.callRechargeApis(apiId, account, amount, opId,
                    recharge.id.toString());
                jsonRes.push(res.jsonRes);
                recharge.vendor_id = res.vendorId;
                recharge.live_id = res.liveId;
                recharge.api_request_number += 1;
                // recharge.responses = jsonRes.toString();
                // [FIX #11] jsonRes now holds real objects, so this is valid JSON:
                // [{ "url": ..., "response": ..., "time": ..., "msg": ... }, ...]
                recharge.responses = JSON.stringify(jsonRes);
                recharge.message = res.msg;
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
                await recharge.save();
            };
            const userSwitch = user.user_api_switch.user_api_switch_choices;
            if (userSwitch === user_api_switch_choices[1]) {
                // User is blocked
                recharge.status = "Failed";
                recharge.message = "Seems you are blocked.";
                await refundWallet();
                return await finaliseRecharge();
            } else if (userSwitch === user_api_switch_choices[2]) {
                const apiId = user.user_api_switch.recharge_api_id;
                if (apiId) {
                    await handleRechargeHere(apiId);
                } else {
                    recharge.status = "Failed";
                    recharge.message = "Something went wrong 1";
                    await refundWallet();
                    return await finaliseRecharge();
                }
            } else if (userSwitch === user_api_switch_choices[3]) {
                const apiId = slabInfo.operator.recharge_api;
                if (apiId) {
                    await handleRechargeHere(apiId);
                } else {
                    recharge.status = "Failed";
                    recharge.message = "Something went wrong 2";
                    await refundWallet();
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
                    recharge.message = "Something went wrong 3";
                    await refundWallet();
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
                    recharge.message = "Something went wrong 4";
                    await refundWallet();
                    return await finaliseRecharge();
                }
            } else {
                recharge.status = "Failed";
                recharge.message = "Invalid switch configuration";
                await refundWallet();
                return await finaliseRecharge();
            }
            // ══════════════════════════════════════════════════════════════════
            // PHASE 3: Final outcome — refund if failed, otherwise finalise
            // If refund is needed, a new transaction with forUpdate() handles it
            // ══════════════════════════════════════════════════════════════════
            if (recharge.status === recharge_status[2]) {
                await refundWallet();
            }
            return await finaliseRecharge();
    
    
        } catch (error) {
            console.error("handleRecharge error:", error.message);
            // ── Emergency refund: wallet was debited (trx1 committed) but ────
            // ── something crashed before normal refund could run ──────────────
            if (amountDebited) {
                try {
                    const trxEmergency = await db.transaction();
                    try {
                        const walletForRefund = await Wallet.query({ client: trxEmergency })
                            .where('user_id', id)
                            .select(['id', 'user_id', 'balance'])
                            .forUpdate()
                            .first();
                        if (walletForRefund) {
                            walletForRefund.balance = Number(walletForRefund.balance) + amountToDebit;
                            await walletForRefund.save();
                        }
                        if (rechargeId) {
                            await Recharge.query({ client: trxEmergency })
                                .where('id', rechargeId)
                                .update({ status: 'Failed', message: 'Something went wrong - auto refunded' });
                        }
                        await trxEmergency.commit();
                    } catch (innerErr) {
                        await trxEmergency.rollback();
                        throw innerErr;
                    }
                } catch (refundError) {
                    console.error("CRITICAL: Emergency refund failed for user", id, "amount", amountToDebit, "error:", refundError.message);
                }
            }
            return response.status(500).json({
                status: "Failed",
                message: "Something went wrong 5",
                account,
                amount,
                liveId: null,
                responseId: null,
            });
        }
    }    

    
    // ─────────────────────────────────────────────────────────────────────
    // [CALLBACK-FIX] GET /callback (Dec 2026)
    // Old bugs:
    //   • `status === "Success" || "Pending"` and `recharge.status !== "Success" || "Pending"`
    //     were always true → EVERY call debited the wallet again (even status=Failed,
    //     even for a recharge that was already Success).
    //   • early returns never released the DB transaction / lock → a few bad requests
    //     used up all DB connections and froze the whole app.
    //   • the lock key used request.id (unique per request) → it never blocked anything.
    // Now (the only change this endpoint can make):
    //   a recharge that is currently FAILED (money already returned) can be confirmed
    //   as Success / Pending → it is charged ONCE and its status updated.
    //   Everything else changes nothing and moves no money (409 / 422).
    //   One lock per recharge + row locks → two calls at once can't both charge.
    //   Transaction and lock are always released (finally).
    // ─────────────────────────────────────────────────────────────────────
    async handleCallback({ request, response }) {
        const { id } = request.body();
        const { tid, resId, op, status } = request.only(['tid', 'resId', 'op', 'status']);
        // Validate BEFORE taking any DB connection or lock
        if (!tid || !resId || !op || !status) {
            return response.badRequest({
                message: "Insufficient data provided - 2.", tid, resId, op, status
            });
        }
        if (!recharge_status.includes(status)) {
            return response.badRequest({ message: "Invalid status." });
        }
        if (status !== recharge_status[1] && status !== recharge_status[0]) {
            // Never refund / fail a recharge on the caller's word
            return response.status(422).json({ message: "Only Success or Pending can be confirmed. No change made." });
        }
        const lock = locks.createLock(`recharge.callback.${id}.${tid}`, '30s');
        let locked = false;
        let trx = null;
        let notify = null;
        try {
            locked = await lock.acquireImmediately();
            if (!locked) {
                return response.status(409).json({ message: "This recharge is already being updated. Try again in a moment." });
            }
            trx = await db.transaction();
            const recharge = await Recharge.query({ client: trx })
                .where('user_id', id)
                .andWhere('request_id', tid)
                .andWhere('response_id', resId)
                .forUpdate()
                .first();
            if (!recharge || !recharge.operator_id) {
                return response.badRequest({ message: "Something bad happend." });
            }
            const operator = await Operator.query({ client: trx })
                .where('id', recharge.operator_id)
                .select(['id', 'operator_code'])
                .first();
            if (!operator || operator.operator_code !== op) {
                return response.badRequest({ message: "Something bad happend." });
            }
            const current = {
                status: recharge.status,
                bal: recharge.closing_bal,
                account: recharge.mobile_number,
                amount: recharge.amount,
                liveId: recharge.live_id,
                responseId: recharge.response_id
            };
            // Only a Failed recharge (money already returned, nothing debited) can be confirmed
            if (recharge.status !== recharge_status[2] || Number(recharge.debited_amount || 0) !== 0) {
                return response.status(409).json({ message: `No change: recharge is already ${recharge.status}.`, ...current });
            }
            const wallet = await Wallet.query({ client: trx })
                .where('user_id', id)
                .forUpdate()
                .first();
            if (!wallet) {
                return response.badRequest({ message: "Something bad happend." });
            }
            const walletBalance = Number(wallet.balance);
            const walletCapping = Number(wallet.capping);
            const amountToDebit = round2(Number(recharge.amount) - (Number(recharge.amount) * Number(recharge.commission)) / 100);
            if ((walletBalance - walletCapping) < amountToDebit) {
                return response.status(422).json({ message: "Insufficient balance. No change made.", ...current });
            }
            wallet.balance = round2(walletBalance - amountToDebit);
            await wallet.save();
            recharge.status = status;
            recharge.debited_amount = amountToDebit.toString();
            recharge.closing_bal = wallet.balance.toString();
            await recharge.save();
            await trx.commit();
            trx = null;
            notify = { apiId: recharge.api_id, vendorId: recharge.vendor_id, rechargeId: recharge.id, operatorId: operator.id, status: recharge.status };
            return response.status(200).json({
                status: recharge.status,
                bal: recharge.closing_bal,
                account: recharge.mobile_number,
                amount: recharge.amount,
                liveId: recharge.live_id,
                responseId: recharge.response_id
            });
        }
        catch (error) {
            return response.internalServerError({
                message: error.message
            });
        }
        finally {
            // Always give back the DB connection and the lock, whatever happened above
            if (trx) {
                await trx.rollback().catch(() => { });
            }
            if (locked) {
                await lock.release().catch(() => { });
            }
            if (notify) {
                // Tell the vendor (if it has a callback URL). Errors here must never crash the app.
                setImmediate(async () => {
                    try {
                        if (!notify.apiId || !notify.vendorId) return;
                        const api = await RechargeApi.query().where('id', notify.apiId).select(['callback_url']).first();
                        if (!api || !api.callback_url) return;
                        const apiOP = await RechargeApiOperator.query()
                            .where('operator_id', notify.operatorId)
                            .andWhere('recharge_api', notify.apiId)
                            .select(['operator_code'])
                            .first();
                        if (!apiOP) return;
                        const uri = api.callback_url
                            .replace('{ReID}', notify.rechargeId.toString())
                            .replace('{TID}', String(notify.vendorId))
                            .replace('{op}', apiOP.operator_code)
                            .replace('{status}', notify.status);
                        await axios.get(uri, { timeout: VENDOR_TIMEOUT_MS });
                    }
                    catch (error) {
                        console.error('[callback] vendor notify failed:', error.message);
                    }
                });
            }
        }
    }
} 
//# sourceMappingURL=api_recharges_controller.js.map