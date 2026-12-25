import Operator from "#models/operator";
import Recharge from "#models/recharge";
import RechargeApi from "#models/recharge_api";
import { recharge_status } from "../enums/enums.js";
import { queueWebhook } from "../helper/webhookHelper.js";
import axios from "axios";
import db from "@adonisjs/lucid/services/db";
import { dayEnd, dayStart } from '../helper/dateHelper.js';
import { pageInput, pagerFor, paginate } from '../helper/pagerHelper.js';
export default class UserReportsController {
    async rechargeReport({ request, response, view, session, auth }) {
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
            const user = auth.getUserOrFail();
            if (!user) {
                session.flash('notification', {
                    message: 'Wrong entry',
                    type: 'error'
                });
                return response.redirect().back();
            }
            const query = Recharge.query().where('user_id', user.id);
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
                if (criteria === "Request Id") {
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
            query.select(['id', 'outlet_name', 'mobile_number', 'operator_name', 'request_id', 'live_id', 'response_id', 'status', 'debited_amount', 'amount', 'commission', 'createdAt', 'updatedAt'])
                .orderBy('updatedAt', 'desc')
                .orderBy('id', 'desc'); // same time → fixed order, so no row is repeated or missed between pages
            const finalResult = await paginate(query, page, limit);
            const operators = await Operator.query().select(['id', 'operator_name']);
            const rechargeAPIs = await RechargeApi.query().select(['id', 'name']);
            return view.render('pages/apis/user_report_controller', {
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
    async changeStatus({ request, response, session, auth }) {
        const done = (message, type) => {
            // The report page saves with fetch() and refreshes only its table.
            if (String(request.header('accept') || '').includes('application/json')) {
                return response.status(type === 'error' ? 422 : 200).json({ ok: type !== 'error', message });
            }
            session.flash('notification', { message, type });
            return response.redirect().back();
        };
        try {
            const { uid, rid } = request.only(['uid', 'rid']);
            const userId = auth.getUserOrFail().id;
            if (!rid || !uid || Number(uid) !== Number(userId)) return done('Wrong input data.', 'error');
            const recharge = await Recharge.query().where('id', rid).where('user_id', userId).first();
            if (!recharge || recharge.status !== 'Success') return done('Recharge must be success to mark dispute.', 'error');
            const api = recharge.api_id ? await RechargeApi.find(recharge.api_id) : null;
            if (api?.dispute_request_url && recharge.vendor_id) {
                const reference = api.api_method === 'POST' ? recharge.response_id : recharge.vendor_id;
                const url = api.dispute_request_url.replace('{TID}', () => reference).replace('{ReID}', () => String(recharge.id));
                if (api.api_method === 'POST') await axios.post(url, undefined, { timeout: 30000 });
                else await axios.get(url, { timeout: 30000 });
            }
            // Only if it is still Success: an admin may have changed it while the vendor was answering.
            const saved = await db.transaction(async (trx) => {
                const row = await Recharge.query({ client: trx }).where('id', recharge.id).forUpdate().firstOrFail();
                if (row.status !== 'Success') return false;
                row.status = 'Disputed';
                await row.save();
                await queueWebhook(row, { trx });
                return true;
            });
            return saved ? done('Dispute sent.', 'success') : done('This recharge was changed in the meantime.', 'error');
        }
        catch (error) {
            console.log(error.message);
            return done('The dispute could not be sent. Please try again.', 'error');
        }
    }
    async daybookReport({ request, response, view, auth }) {
        try {
            const { date } = request.only(['date']);
            const userId = auth.getUserOrFail()?.id;
            let recharge = [];
            if (date) {
                const fromStart = dayStart(date);
                const toEnd     = dayEnd(date);
                recharge = await db.from('recharges')
                    .select('operator_name', 'status')
                    .count('* as total')
                    .sum('debited_amount as total_amount_debited')
                    .sum('amount as total_rechrge_amount')
                    .avg('response_time as average_response_time')
                    .groupBy('status')
                    .groupBy('operator_name')
                    .where('user_id', userId)
                    .whereBetween('created_at', [fromStart, toEnd]);
            }
            return view.render('pages/apis/user_daybook', {
                title: "Operator day book",
                val: recharge
            });
        }
        catch (error) {
            return response.redirect().back();
        }
    }
}
//# sourceMappingURL=user_reports_controller.js.map