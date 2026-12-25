import Recharge from '#models/recharge';
import { recharge_status } from '../enums/enums.js';
import User from '#models/user';
import Operator from '#models/operator';
import RechargeApi from '#models/recharge_api';
import axios from 'axios';
import Wallet from '#models/wallet';
import db from '@adonisjs/lucid/services/db';
import { dayEnd, dayStart } from '../helper/dateHelper.js';
import { pageInput, pagerFor, paginate } from '../helper/pagerHelper.js';
import { formatLog, isInProcess, parseLog, round2 } from '../helper/rechargeHelper.js';
import { queueWebhook } from '../helper/webhookHelper.js';
const wantsJson = (request) => String(request.header('accept') || '').includes('application/json');
export default class AdminReportsController {
    async rechargeReport({ request, response, view, session }) {
        try {
            const reqData = request.only(['op', 'status', 'rec', 'criteria', 'val', 'page', 'limit', 'f', 't']);
            const op = reqData.op;
            const status = reqData.status;
            const rec = reqData.rec;
            const criteria = reqData.criteria;
            const value = reqData.val;
            const { page, limit } = pageInput(request);
            const start = reqData.f;
            const end = reqData.t;
            let filterError = null;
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
                if (end < start) {
                    filterError = 'The "to" date is before the "from" date.';
                }
                else {
                    const fromStart = dayStart(start);
                    const toEnd = dayEnd(end);
                    query.whereBetween('created_at', [fromStart, toEnd]);
                }
            }
            query.select(['id', 'outlet_name', 'mobile_number', 'operator_name', 'request_id', 'live_id', 'response_id', 'vendor_id', 'status', 'api_request_number', 'debited_amount', 'commission', 'api_id', 'amount', 'response_time', 'createdAt', 'updatedAt'])
                .preload('recharge_api', r => r.select(['id', 'name']))
                .orderBy('updatedAt', 'desc')
                .orderBy('id', 'desc'); // same time → fixed order, so no row is repeated or missed between pages
            const finalResult = await paginate(query, page, limit);
            const operators = await Operator.query().select(['id', 'operator_name']);
            const rechargeAPIs = await RechargeApi.query().select(['id', 'name']);
            return view.render('pages/admin/recharge_report_table', {
                title: "Recharge report",
                ops: operators,
                recs: rechargeAPIs,
                res: finalResult,
                pager: pagerFor(finalResult, request),
                filterError,
                filter: { op, status, rec, criteria, val: value, f: start, t: end }
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    
    // POST /admin/report/edit — change a recharge's status by hand.
    //
    // All database work runs inside db.transaction(async (trx) => …). It always gives the
    // connection back, on every return and on every error. (The old code opened the transaction
    // first and returned early without closing it: after about 10 such clicks no database
    // connection was left and the whole app stopped answering.)
    //
    // The recharge row and the wallet row are locked (FOR UPDATE), in that order, so this can't
    // run at the same time as handleRecharge or another admin on the same recharge / wallet.
    async changeStatus({ request, response, session }) {
        const back = (message, type = message ? 'error' : 'success') => { // no message = saved
            // The report page saves with fetch() and refreshes only its table.
            if (wantsJson(request)) {
                return response.status(type === 'error' ? 422 : 200).json({ ok: type !== 'error', message: message || 'Status changed.' });
            }
            if (message) session.flash('notification', { message, type });
            return response.redirect().back();
        };
        // action:     refund  → add debited_amount back to the wallet
        //             debit   → take amount − commission from the wallet again
        //             dispute → send the dispute to the vendor
        //             noop    → only the status changes
        // Anything not listed here is not allowed.
        const TRANSITIONS = {
            'Pending->Success':  { action: 'noop',    requireLiveId: true },
            'Pending->Failed':   { action: 'refund' },
            'Success->Pending':  { action: 'noop' },
            'Success->Failed':   { action: 'refund' },
            'Success->Disputed': { action: 'dispute' },
            'Success->Refunded': { action: 'refund' },
            'Disputed->Success': { action: 'noop' },
            'Disputed->Refunded': { action: 'refund' },
            'Failed->Success':   { action: 'debit',   requireLiveId: true },
            'Failed->Pending':   { action: 'debit' },
            'Refunded->Success': { action: 'debit',   requireLiveId: true },
        };
        try {
            const { rec, status: newStatus, live: liveInput } = request.only(['rec', 'status', 'live']);
            const live = (liveInput === 'null' || liveInput === '') ? null : liveInput;
            if (!rec || !newStatus || !recharge_status.includes(newStatus)) {
                return back('Wrong input data.');
            }
            let disputed = false;
            // Returns a notification to show, or nothing when the change was saved.
            const notice = await db.transaction(async (trx) => {
                const recharge = await Recharge.query({ client: trx }).where('id', rec).forUpdate().first();
                if (!recharge) return { message: 'Recharge not found.' };
                const currentStatus = recharge.status;
                if (currentStatus === newStatus) {
                    return { message: `Recharge is already ${newStatus}.`, type: 'info' };
                }
                if (isInProcess(recharge)) {
                    return { message: 'This recharge is still being processed by the vendor. Try again in 5 minutes.' };
                }
                const rule = TRANSITIONS[`${currentStatus}->${newStatus}`];
                if (!rule) {
                    return { message: `Cannot change status from ${currentStatus} to ${newStatus}.` };
                }
                if (rule.requireLiveId && !live) {
                    return { message: `live_id is required when changing from ${currentStatus} to ${newStatus}.` };
                }
                if (rule.action === 'refund' || rule.action === 'debit') {
                    const wallet = await Wallet.query({ client: trx }).where('user_id', recharge.user_id).forUpdate().first();
                    if (!wallet) return { message: 'Wallet not found for user.' };
                    if (rule.action === 'refund') {
                        const debitedAmount = Number(recharge.debited_amount);
                        wallet.balance = round2(Number(wallet.balance) + debitedAmount);
                        recharge.closing_bal = round2(Number(recharge.closing_bal) + debitedAmount).toString();
                        recharge.debited_amount = '0';
                    }
                    else {
                        // Failed/Refunded → Success/Pending: charge the user again
                        const amountToDebit = round2(recharge.amount - (recharge.amount * Number(recharge.commission)) / 100);
                        if (amountToDebit >= (Number(wallet.balance) - Number(wallet.capping))) {
                            return { message: 'Insufficient wallet balance to re-debit for this status change.' };
                        }
                        wallet.balance = round2(Number(wallet.balance) - amountToDebit);
                        recharge.debited_amount = amountToDebit.toString();
                        recharge.closing_bal = round2(Number(recharge.opening_bal) - amountToDebit).toString();
                        recharge.responses = formatLog([...parseLog(recharge.responses), {
                            type: 'admin-change',
                            change: `${currentStatus} -> ${newStatus}`,
                            re_debited: amountToDebit,
                            time: new Date().toISOString(),
                        }]);
                    }
                    await wallet.save();
                }
                recharge.status = newStatus;
                recharge.live_id = live;
                await recharge.save();
                await queueWebhook(recharge, { trx });
                disputed = rule.action === 'dispute';
            });
            if (notice) return back(notice.message, notice.type);
            // The status is saved and no lock is held while waiting for the vendor.
            if (disputed) await this.sendDisputeToVendor(rec);
            return back();
        }
        catch (error) {
            console.log(error.message);
            return back(error.message);
        }
    }
    // Send a dispute (and a status check) to the vendor and add both replies to the recharge's
    // log. A vendor error is logged there too; the recharge stays Disputed for the admin.
    async sendDisputeToVendor(rechargeId) {
        const recharge = await Recharge.findOrFail(rechargeId);
        const api = recharge.api_id ? await RechargeApi.find(recharge.api_id) : null;
        if (!api?.dispute_request_url) return;
        const log = [];
        const call = async (type, template) => {
            const url = template
                .replace('{TID}', () => recharge.vendor_id ?? '')
                .replace('{ReID}', () => recharge.id.toString());
            let reply;
            try {
                const res = api.api_method === 'POST'
                    ? await axios.post(url, undefined, { timeout: 30000 })
                    : await axios.get(url, { timeout: 30000 });
                reply = res.data;
            }
            catch (error) {
                reply = { error: error.code ?? error.name, detail: error.message };
            }
            log.push({ type, url, response: reply, time: new Date().toISOString() });
        };
        await call('dispute', api.dispute_request_url);
        if (api.status_check_url) await call('status-check', api.status_check_url);
        await db.transaction(async (trx) => {
            const fresh = await Recharge.query({ client: trx }).where('id', rechargeId).forUpdate().firstOrFail();
            fresh.responses = formatLog([...parseLog(fresh.responses), ...log]);
            await fresh.save();
        });
    }

    async daybookOperatorWise({ request, response, view }) {
        try {
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const fromStart = dayStart(date);
                const toEnd = dayEnd(date);
                recharge = await db.from('recharges')
                    .select('operator_name', 'status')
                    .count('* as total')
                    .sum('debited_amount as total_amount_debited')
                    .sum('amount as total_rechrge_amount')
                    .avg('response_time as average_response_time')
                    .groupBy('status')
                    .groupBy('operator_name')
                    .whereBetween('created_at', [fromStart, toEnd]);
            }
            return view.render('pages/admin/daybook_op_wise', {
                title: "Operator day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async daybookApiWise({ request, response, view }) {
        try {
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const fromStart = dayStart(date);
                const toEnd = dayEnd(date);
                recharge = await db.from('recharges')
                    .join('recharge_apis', 'recharges.api_id', 'recharge_apis.id')
                    .select('recharges.api_id', 'recharge_apis.name as api_name', 'recharges.status')
                    .count('* as total')
                    .sum('recharges.debited_amount as total_amount_debited')
                    .sum('recharges.amount as total_recharge_amount')
                    .avg('recharges.response_time as average_response_time')
                    .groupBy('recharges.api_id', 'recharges.status', 'recharge_apis.name')
                    .whereBetween('recharges.created_at', [fromStart, toEnd]);
            }
            return view.render('pages/admin/daybook_api_wise', {
                title: "API day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async daybookDateWise({ request, response, view }) {
        try {
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const fromStart = dayStart(date);
                const toEnd = dayEnd(date);
                recharge = await db.from('recharges')
                    .select('status')
                    .count('* as total')
                    .sum('debited_amount as total_amount_debited')
                    .sum('amount as total_rechrge_amount')
                    .avg('response_time as average_response_time')
                    .groupBy('status')
                    .whereBetween('created_at', [fromStart, toEnd]);
            }
            return view.render('pages/admin/daybook_date_wise', {
                title: "API day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async fundReqReport({ request, response, view }) {
        try {
            const { date } = request.only(['date']);
            let recharge = [];
            if (date) {
                const fromStart = dayStart(date);
                const toEnd = dayEnd(date);
                recharge = await db.from('fund_requests')
                    .join('bank_masters', 'fund_requests.bank_id', 'bank_masters.id')
                    .select('fund_requests.status as s', 'bank_masters.bank_name as name')
                    .count('* as total')
                    .sum('fund_requests.requested_amount as req_amount')
                    .sum('fund_requests.amount_to_transfer as trans_amount')
                    .groupBy('fund_requests.status', 'bank_masters.bank_name')
                    .whereBetween('fund_requests.requested_at', [fromStart, toEnd]);
            }
            return view.render('pages/admin/fun_req_report', {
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
            // Send the log as real JSON (not JSON inside a string) so the popup shows it indented.
            return response.json({ responses: parseLog(recharge?.responses) });
        }
        catch (error) {
            return null;
        }
    }
}
//# sourceMappingURL=admin_reports_controller.js.map