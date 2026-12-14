import Recharge from '#models/recharge';
import { recharge_status } from '../enums/enums.js';
import User from '#models/user';
import Operator from '#models/operator';
import RechargeApi from '#models/recharge_api';
import axios from 'axios';
import Wallet from '#models/wallet';
import db from '@adonisjs/lucid/services/db';
import locks from '@adonisjs/lock/services/main';
import { istDayRange, whereInWindow } from '../helper/dateRange.js';
import { flashNow } from '../helper/flashNow.js';
export default class AdminReportsController {
    async rechargeReport({ request, response, view, session }) {
        try {
            let notice = null;
            const reqData = request.only(['op', 'status', 'rec', 'criteria', 'val', 'page', 'limit', 'f', 't']);
            const op = reqData.op;
            const status = reqData.status;
            const rec = reqData.rec;
            const criteria = reqData.criteria;
            const value = reqData.val;
            const page = reqData.page ? Number(reqData.page) : 1;
            let limit = reqData.limit ? Number(reqData.limit) : 10;
            const start = reqData.f;
            const end = reqData.t;
            const limitArray = [10, 20, 30, 50, 100];
            if (!limitArray.includes(limit)) {
                limit = 10;
            }
            const query = Recharge.query();
            if (op) {
                query.where('operator_id', op);
            }
            if (rec) {
                query.where('api_id', rec);
            }
            if (status) {
                if (recharge_status.includes(status)) {
                    query.where('status', status);
                }
            }
            if (criteria) {
                if (criteria === "Phone") {
                    const user = await User.query().where('phone', value).select(['id', 'phone']).first();
                    if (user) {
                        query.where('user_id', user.id);
                    }
                }
                else if (criteria === "Request Id") {
                    query.where('request_id', value);
                }
                else if (criteria === "Vendor Id") {
                    query.where('vendor_id', value);
                }
                else if (criteria === "Live Id") {
                    query.where('live_id', value);
                }
                else if (criteria === "Response Id") {
                    query.where('response_id', value);
                }
                else if (criteria === "Account") {
                    query.where('mobile_number', value);
                }
            }
            if (start && end) {
                // IST calendar days, start..end inclusive
                const range = istDayRange(start, end);
                if (!range) {
                    notice = { message: 'Wrong date input', type: 'error' };
                    // invalid range → show nothing instead of an unfiltered list
                    query.whereRaw('1 = 0');
                }
                else {
                    whereInWindow(query, 'created_at', range);
                }
            }
            const finalResult = await query.select(['id', 'outlet_name', 'mobile_number', 'operator_name', 'request_id', 'live_id', 'response_id', 'vendor_id', 'status', 'api_request_number', 'debited_amount', 'commission', 'api_id', 'amount', 'response_time', 'createdAt', 'updatedAt'])
                .preload('recharge_api', r => r.select(['id', 'name']))
                .orderBy('updatedAt', 'desc')
                .paginate(page, limit);
            const operators = await Operator.query().select(['id', 'operator_name']);
            const rechargeAPIs = await RechargeApi.query().select(['id', 'name']);
            let previous = page;
            if (page > 1) {
                previous = page - 1;
            }
            let next = page;
            if ((finalResult.total - (page * limit)) > 0) {
                next += 1;
            }
            return view.render('pages/admin/recharge_report_table', {
                ...flashNow(session, notice),
                title: "Recharge report",
                ops: operators,
                recs: rechargeAPIs,
                res: finalResult,
                previous: previous,
                next: next
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    
    async changeStatus({ request, response, session }) {
        const DEBUG = false; // flip to true to inspect each step via JSON
    
        const trx = await db.transaction();
        // ⚠️ BUG you still have: lock key should be per-recharge, not per-HTTP request
        // const lockKey = `order.processing.${request.id}`;
        const lockKey = `order.processing.${request.input('rec')}`;
        const lock = locks.createLock(lockKey);
        await lock.acquire();
    
        try {
            const reqData = request.only(['rec', 'status', 'live']);
            const rec = reqData.rec;
            const newStatus = reqData.status;
            const live = (reqData.live === 'null' || reqData.live === '') ? null : reqData.live;
    
            // ── 1. Input validation ────────────────────────────────────────────
            if (!rec || !newStatus) {
                session.flash('notification', { message: 'Wrong input data.', type: 'error' });
                return response.redirect().back();
            }
            if (!recharge_status.includes(newStatus)) {
                session.flash('notification', { message: 'Wrong input data.', type: 'error' });
                return response.redirect().back();
            }
    
            // ── 2. Load recharge ───────────────────────────────────────────────
            const recharge = await Recharge.query()
                .where('id', rec)
                .select([
                    'id', 'status', 'responses', 'live_id', 'api_id', 'vendor_id',
                    'response_id', 'user_id', 'amount', 'commission',
                    'opening_bal', 'closing_bal', 'debited_amount',
                ])
                .first();
    
            if (!recharge) {
                session.flash('notification', { message: 'Recharge not found.', type: 'error' });
                return response.redirect().back();
            }
    
            const currentStatus = recharge.status;
    
            // no-op
            if (currentStatus === newStatus) {
                session.flash('notification', {
                    message: `Recharge is already ${newStatus}.`,
                    type: 'info',
                });
                return response.redirect().back();
            }
    
            // ── 3. Transition matrix (single source of truth) ──────────────────
            //   action:     refund   → add debited_amount back to wallet
            //               debit    → deduct amount (+ commission) from wallet
            //               dispute  → trigger dispute API flow (Success → Disputed)
            //               special  → TODO edge case (Failed/Refunded → Success/Pending)
            //               noop     → just update status fields
            //               invalid  → block transition
            //   requireLiveId: live_id is mandatory for these transitions
            // const TRANSITIONS = {
            //     'Pending->Success':    { action: 'noop',    requireLiveId: true  },
            //     'Pending->Failed':     { action: 'refund',  requireLiveId: false },
            //     'Pending->Disputed':   { action: 'invalid' },
            //     'Pending->Refunded':   { action: 'invalid' },
    
            //     'Success->Pending':    { action: 'noop',    requireLiveId: false },
            //     'Success->Failed':     { action: 'refund',  requireLiveId: false },
            //     'Success->Disputed':   { action: 'dispute', requireLiveId: false },
            //     'Success->Refunded':   { action: 'refund',  requireLiveId: false },
    
            //     'Disputed->Success':   { action: 'noop',    requireLiveId: false },
            //     'Disputed->Pending':   { action: 'invalid' },
            //     'Disputed->Failed':    { action: 'invalid' },
            //     'Disputed->Refunded':  { action: 'refund',  requireLiveId: false },
    
            //     'Failed->Success':     { action: 'special', requireLiveId: true  },
            //     'Failed->Pending':     { action: 'special', requireLiveId: false },
            //     'Failed->Disputed':    { action: 'invalid' },
            //     'Failed->Refunded':    { action: 'invalid' },
    
            //     'Refunded->Success':   { action: 'special', requireLiveId: true  },
            //     'Refunded->Pending':   { action: 'invalid' },
            //     'Refunded->Failed':    { action: 'invalid' },
            //     'Refunded->Disputed':  { action: 'invalid' },
            // };
            
            
            const TRANSITIONS = {
                'Pending->Success':    { action: 'noop',    requireLiveId: true  },
                'Pending->Failed':     { action: 'refund',  requireLiveId: false },
                'Pending->Disputed':   { action: 'invalid' },
                'Pending->Refunded':   { action: 'invalid' },
            
                'Success->Pending':    { action: 'noop',    requireLiveId: false },
                'Success->Failed':     { action: 'refund',  requireLiveId: false },
                'Success->Disputed':   { action: 'dispute', requireLiveId: false },
                'Success->Refunded':   { action: 'refund',  requireLiveId: false },
            
                'Disputed->Success':   { action: 'noop',    requireLiveId: false },
                'Disputed->Pending':   { action: 'invalid' },
                'Disputed->Failed':    { action: 'invalid' },
                'Disputed->Refunded':  { action: 'refund',  requireLiveId: false },
            
                'Failed->Success':     { action: 'special', requireLiveId: true  }, // re-debit
                'Failed->Pending':     { action: 'special', requireLiveId: false }, // re-debit
                'Failed->Disputed':    { action: 'invalid' },
                'Failed->Refunded':    { action: 'invalid' },
            
                'Refunded->Success':   { action: 'special', requireLiveId: true  }, // re-debit
                'Refunded->Pending':   { action: 'invalid' },
                'Refunded->Failed':    { action: 'invalid' },
                'Refunded->Disputed':  { action: 'invalid' },
            };


    
            const key = `${currentStatus}->${newStatus}`;
            const rule = TRANSITIONS[key];
    
            if (!rule || rule.action === 'invalid') {
                session.flash('notification', {
                    message: `Cannot change status from ${currentStatus} to ${newStatus}.`,
                    type: 'error',
                });
                return response.redirect().back();
            }
    
            if (rule.requireLiveId && !live) {
                session.flash('notification', {
                    message: `live_id is required when changing from(rule.action === 'refund' ${currentStatus} to ${newStatus}.`,
                    type: 'error',
                });
                return response.redirect().back();
            }
    
            // ── 4. Dispute flow (Success → Disputed) ───────────────────────────
            if (rule.action === 'dispute') {
                if (recharge.api_id) {
                    const api = await RechargeApi.query()
                        .where('id', recharge.api_id)
                        .select(['dispute_request_url', 'status_check_url', 'api_method', 'vendor_id', 'status_key', 'success_codes', 'failed_codes'])
                        .first();
    
                    if (api) {
                        const disputeUri = api.dispute_request_url;
                        if (disputeUri) {
                            const finalDisputeUri = disputeUri
                                .replace('{TID}', recharge.vendor_id ? recharge.vendor_id : '')
                                .replace('{ReID}', recharge.id.toString());
    
                            let disputeResponse;
                            if (api.api_method === 'POST') {
                                disputeResponse = await axios.post(finalDisputeUri);
                            } else {
                                disputeResponse = await axios.get(finalDisputeUri);
                            }
    
                            const statusCheckUri = api.status_check_url;
                            if (statusCheckUri) {
                                // ✅ was using `uri` before — now correctly using `statusCheckUri`
                                const finalStatusUri = statusCheckUri
                                    .replace('{TID}', recharge.vendor_id ? recharge.vendor_id : '')
                                    .replace('{ReID}', recharge.id.toString());
    
                                let statusResp;
                                if (api.api_method === 'POST') {
                                    statusResp = await axios.post(finalStatusUri);
                                } else {
                                    statusResp = await axios.get(finalStatusUri);
                                }
    
                                const parsed = typeof statusResp.data === 'string'
                                    ? JSON.parse(statusResp.data)
                                    : statusResp.data;
                                const statusKey = parsed[api.status_key];
    
                                if (
                                    (api.success_codes && api.success_codes.includes(statusKey)) ||
                                    statusKey === 'Success' || statusKey === 'success'
                                ) {
                                    recharge.status = recharge_status[1];
                                } else if (
                                    (api.failed_codes && api.failed_codes.includes(statusKey)) ||
                                    statusKey === 'Failed' || statusKey === 'failed' ||
                                    statusKey === 'fail'    || statusKey === 'Fail'
                                ) {
                                    recharge.status = recharge_status[2];
                                } else {
                                    recharge.status = recharge_status[0];
                                }
    
                                recharge.responses = (recharge.responses || '') +
                                    `{Dispute: { url: ${finalDisputeUri}, response: ${JSON.stringify(disputeResponse.data)} }}`;
                                recharge.responses +=
                                    `{Status Check: { url: ${statusCheckUri}, response: ${JSON.stringify(parsed)} }}`;
                            }
                        }
                    }
                }
    
                // Persist final dispute status
                recharge.status = newStatus;
                recharge.live_id = live;
                recharge.useTransaction(trx);
                await recharge.save();
    
                await trx.commit();
                await lock.release();
                return response.redirect().back();
            }
    
            // ── 5. Load wallet (needed for refund / debit / special) ───────────
            const wallet = await Wallet.findBy('user_id', recharge.user_id);
            if (!wallet) {
                session.flash('notification', {
                    message: 'Wallet not found for user.',
                    type: 'error',
                });
                await trx.rollback();
                await lock.release();
                return response.redirect().back();
            }
    
            const debitedAmount = Number(recharge.debited_amount);
    
            // ── 6. Apply wallet action ─────────────────────────────────────────
            // if (rule.action === 'refund') {
            //     if (DEBUG) {
            //         return response.json({
            //             debug: { key, debitedAmount, walletBalance: wallet.balance },
            //             note: 'Stopping before refund save',
            //         });
            //     }
            //     // ✅ Add debited amount back to user wallet
            //     wallet.balance = Number(wallet.balance) + debitedAmount;
            //     recharge.closing_bal = (Number(recharge.closing_bal) + debitedAmount).toString();
            //     recharge.debited_amount = '0';
    
            //     wallet.useTransaction(trx);
            //     await wallet.save();
            // }
            if (rule.action === 'refund') {
                if (DEBUG) {
                    return response.json({
                        debug: { key, debitedAmount, walletBalance: wallet.balance },
                        note: 'Stopping before refund save',
                    });
                }
                // Add debited amount back to user wallet
                wallet.balance = Number(wallet.balance) + debitedAmount;
                recharge.closing_bal = (Number(recharge.closing_bal) + debitedAmount).toString();
                recharge.debited_amount = '0';
            
                wallet.useTransaction(trx);
                await wallet.save();
            }
            else if (rule.action === 'debit') {
                const amountToDebit = recharge.amount -
                    (recharge.amount * Number(recharge.commission)) / 100;
                if (amountToDebit >= (wallet.balance - wallet.capping)) {
                    session.flash('notification', {
                        message: 'Insufficient wallet balance.',
                        type: 'error',
                    });
                    await trx.rollback();
                    await lock.release();
                    return response.redirect().back();
                }
                wallet.balance = Number(wallet.balance) - amountToDebit;
                recharge.debited_amount = amountToDebit.toString();
                recharge.closing_bal = (recharge.opening_bal - amountToDebit).toString();
    
                wallet.useTransaction(trx);
                await wallet.save();
            }
            else if (rule.action === 'special') {
                // Failed/Refunded → Success/Pending: recharge is being revived.
                // Re-debit the user for the net amount (amount − commission) and
                // record it on the recharge.
                const amountToDebit =
                    recharge.amount - (recharge.amount * Number(recharge.commission)) / 100;
            
                // Balance / capping guard — same pattern as the `debit` branch
                if (amountToDebit >= (Number(wallet.balance) - Number(wallet.capping))) {
                    session.flash('notification', {
                        message: 'Insufficient wallet balance to re-debit for this status change.',
                        type: 'error',
                    });
                    await trx.rollback();
                    await lock.release();
                    return response.redirect().back();
                }
            
                if (DEBUG) {
                    return response.json({
                        debug: { key, amountToDebit, walletBalance: wallet.balance },
                        note: 'Stopping before special/save',
                    });
                }
            
                // Cut the wallet and persist the debit on the recharge
                wallet.balance = Number(wallet.balance) - amountToDebit;
                recharge.debited_amount = amountToDebit.toString();
                recharge.closing_bal = (Number(recharge.opening_bal) - amountToDebit).toString();
                recharge.responses = (recharge.responses || '') +
                    `[AdminManualChange ${key} at ${new Date().toISOString()} — re-debited ${amountToDebit}]`;
            
                wallet.useTransaction(trx);
                await wallet.save();
            }
            // 'noop' → wallet untouched
            // 'noop' → wallet untouched
    
            // ── 7. Persist status change ───────────────────────────────────────
            recharge.status = newStatus;
            recharge.live_id = live;
            recharge.useTransaction(trx);
            await recharge.save();
    
            if (DEBUG) {
                return response.json({ success: true, key, recharge: recharge.toJSON() });
            }
    
            await trx.commit();
            await lock.release();
            return response.redirect().back();
    
        } catch (error) {
            await trx.rollback();
            await lock.release();
            console.log(error.message);
    
            if (DEBUG) return response.json({ error: error.message, stack: error.stack });
            session.flash('notification', { message: error.message, type: 'error' });
            return response.redirect().back();
        }
    }

    
    async daybookOperatorWise({ request, response, view, session }) {
        try {
            let notice = null;
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const range = istDayRange(date);
                if (!range) {
                    notice = { message: 'Wrong date input', type: 'error' };
                }
                else {
                    recharge = await whereInWindow(db.from('recharges')
                        .select(
                            'operator_name',
                            'status',
                            db.raw('COUNT(*) as total'),
                            db.raw('SUM(CAST(debited_amount AS DECIMAL(15,2))) as total_amount_debited'),
                            db.raw('SUM(CAST(amount AS DECIMAL(15,2))) as total_rechrge_amount'),
                            db.raw('ROUND(AVG(CAST(response_time AS DECIMAL(15,4))), 3) as average_response_time')
                        )
                        .groupBy('status', 'operator_name'), 'created_at', range);
                }
            }
            return view.render('pages/admin/daybook_op_wise', {
                ...flashNow(session, notice),
                title: "Operator day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async daybookApiWise({ request, response, view, session }) {
        try {
            let notice = null;
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const range = istDayRange(date);
                if (!range) {
                    notice = { message: 'Wrong date input', type: 'error' };
                }
                else {
                    recharge = await whereInWindow(db.from('recharges')
                        .join('recharge_apis', 'recharges.api_id', 'recharge_apis.id')
                        .select(
                            'recharges.api_id',
                            'recharge_apis.name as api_name',
                            'recharges.status',
                            db.raw('COUNT(*) as total'),
                            db.raw('SUM(CAST(recharges.debited_amount AS DECIMAL(15,2))) as total_amount_debited'),
                            // alias must match the template: data.total_rechrge_amount
                            db.raw('SUM(CAST(recharges.amount AS DECIMAL(15,2))) as total_rechrge_amount'),
                            db.raw('ROUND(AVG(CAST(recharges.response_time AS DECIMAL(15,4))), 3) as average_response_time')
                        )
                        .groupBy('recharges.api_id', 'recharges.status', 'recharge_apis.name'), 'recharges.created_at', range);
                }
            }
            return view.render('pages/admin/daybook_api_wise', {
                ...flashNow(session, notice),
                title: "API day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async daybookDateWise({ request, response, view, session }) {
        try {
            let notice = null;
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const range = istDayRange(date);
                if (!range) {
                    notice = { message: 'Wrong date input', type: 'error' };
                }
                else {
                    recharge = await whereInWindow(db.from('recharges')
                        .select(
                            'status',
                            db.raw('COUNT(*) as total'),
                            db.raw('SUM(CAST(debited_amount AS DECIMAL(15,2))) as total_amount_debited'),
                            db.raw('SUM(CAST(amount AS DECIMAL(15,2))) as total_rechrge_amount'),
                            db.raw('ROUND(AVG(CAST(response_time AS DECIMAL(15,4))), 3) as average_response_time')
                        )
                        .groupBy('status'), 'created_at', range);
                }
            }
            return view.render('pages/admin/daybook_date_wise', {
                ...flashNow(session, notice),
                title: "API day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async fundReqReport({ request, response, view, session }) {
        try {
            let notice = null;
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const range = istDayRange(date);
                if (!range) {
                    notice = { message: 'Wrong date input', type: 'error' };
                }
                else {
                    // LEFT JOIN so requests whose bank_id is NULL are still counted;
                    // fall back to the bank name stored on the request itself.
                    recharge = await whereInWindow(db.from('fund_requests')
                        .leftJoin('bank_masters', 'fund_requests.bank_id', 'bank_masters.id')
                        .select(
                            'fund_requests.status as s',
                            db.raw('COALESCE(bank_masters.bank_name, fund_requests.bank_name) as name'),
                            db.raw('COUNT(*) as total'),
                            db.raw('SUM(CAST(fund_requests.requested_amount AS DECIMAL(15,2))) as req_amount'),
                            db.raw('SUM(CAST(fund_requests.amount_to_transfer AS DECIMAL(15,2))) as trans_amount')
                        )
                        .groupBy('fund_requests.status')
                        .groupByRaw('COALESCE(bank_masters.bank_name, fund_requests.bank_name)'), 'fund_requests.requested_at', range);
                }
            }
            return view.render('pages/admin/fun_req_report', {
                ...flashNow(session, notice),
                title: "API day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async sendResponse({ request, response }) {
        try {
            const { rid } = request.only(['rid']);
            const recharge = await Recharge.query()
                .where('id', rid)
                .select(['responses'])
                .first();
            return response.json(recharge);
        }
        catch (error) {
            return null;
        }
    }
}
//# sourceMappingURL=admin_reports_controller.js.map