import Operator from "#models/operator";
import Recharge from "#models/recharge";
import RechargeApi from "#models/recharge_api";
import { recharge_status } from "../enums/enums.js";
import axios from "axios";
import db from "@adonisjs/lucid/services/db";
import { istDayRange, whereInWindow } from "../helper/dateRange.js";
import { flashNow } from "../helper/flashNow.js";
export default class UserReportsController {
    async rechargeReport({ request, response, view, session, auth }) {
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
            const finalResult = await query.select(['id', 'outlet_name', 'mobile_number', 'operator_name', 'request_id', 'live_id', 'response_id', 'status', 'debited_amount', 'amount', 'commission', 'createdAt', 'updatedAt'])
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
            return view.render('pages/apis/user_report_controller', {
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
    async changeStatus({ request, response, session, auth }) {
        try {
            const reqData = request.only(['uid', 'rid']);
            const rec = reqData.rid;
            const u = reqData.uid;
            const i = auth.getUserOrFail()?.id;
            if (!rec || !u) {
                session.flash('notification', {
                    message: 'Wrong input data.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (u != i) {
                session.flash('notification', {
                    message: 'Wrong input data.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            const recharge = await Recharge.query()
                .where('id', rec)
                .select(['id', 'status', 'live_id', 'api_id', 'vendor_id', 'response_id'])
                .where('user_id', i)
                .first();
            if (recharge && recharge.status === "Success") {
                recharge.status = "Disputed";
                if (recharge.status === "Disputed") {
                    if (recharge.api_id) {
                        const api = await RechargeApi.query()
                            .where('id', recharge.api_id)
                            .select(['id', 'api_method', 'dispute_request_url'])
                            .first();
                        if (api && api.dispute_request_url && recharge.vendor_id) {
                            if (api.api_method === 'POST') {
                                const url = api.dispute_request_url
                                    .replace('{TID}', recharge.response_id);
                                await axios.post(url);
                            }
                            else {
                                const url = api.dispute_request_url
                                    .replace('{TID}', recharge.vendor_id);
                                await axios.get(url);
                            }
                        }
                    }
                }
                await recharge.save();
                session.flash('notification', {
                    message: 'Recharge modified successfully.',
                    type: 'success'
                });
                return response.redirect().back();
            }
            session.flash('notification', {
                message: 'Recharge must be success to mark dispute.',
                type: 'error'
            });
            return response.redirect().back();
        }
        catch (error) {
            console.log(error.message);
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async daybookReport({ request, response, view, auth, session }) {
        try {
            let notice = null;
            const { date } = request.only(['date']);
            const userId = auth.getUserOrFail()?.id;
            let recharge = [];
            if (date) {
                const range = istDayRange(date);
                if (!range) {
                    notice = { message: 'Wrong date input', type: 'error' };
                }
                else {
                    // Previously `.sum(db.raw(...) + ' as x')` produced "sum(`[object Object]`)"
                    // → SQL error → silent redirect. Aggregates are now proper raw selects.
                    recharge = await whereInWindow(db.from('recharges')
                        .select(
                            'operator_name',
                            'status',
                            db.raw('COUNT(*) as total'),
                            db.raw('SUM(CAST(debited_amount AS DECIMAL(15,2))) as total_amount_debited'),
                            db.raw('SUM(CAST(amount AS DECIMAL(15,2))) as total_rechrge_amount'),
                            db.raw('ROUND(AVG(CAST(response_time AS DECIMAL(15,4))), 3) as average_response_time')
                        )
                        .where('user_id', userId)
                        .groupBy('status', 'operator_name'), 'created_at', range);
                }
            }
            return view.render('pages/apis/user_daybook', {
                ...flashNow(session, notice),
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