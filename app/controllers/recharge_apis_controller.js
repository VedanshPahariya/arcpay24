import { Api_method } from '../enums/enums.js';
import RechargeApi from '#models/recharge_api';
import { createRechargeApiValidator, editRechargeApiValidator } from '#validators/recharge_api';
import db from '@adonisjs/lucid/services/db';
import Operator from '#models/operator';
import RechargeApiOperator from '#models/recharge_api_operator';
import { modifyRechargeApiOperator } from '#validators/recharge_api_operator';
// ─────────────────────────────────────────────────────────────────────────────
// CHANGES (Dec 2026) — /admin/apiOperator saves each row without reloading.
// modifyRechargeApiOperator answers with JSON when the page calls it with
// fetch() ("Accept: application/json"). A normal form submit still gets a
// flash message + redirect. Search for "[INSTANT-SAVE]" to find each change.
// ─────────────────────────────────────────────────────────────────────────────
// [INSTANT-SAVE] true when the request came from the page's fetch() call.
const wantsJson = (request) => request.ajax() || String(request.header('accept') || '').includes('application/json');
// [INSTANT-SAVE] Readable message from a VineJS validation error (or any error).
const errorMessage = (error) => (error && error.code === 'E_VALIDATION_ERROR' && Array.isArray(error.messages) && error.messages[0]?.message)
    ? `${error.messages[0].field}: ${error.messages[0].message}`
    : (error?.message || 'Something went wrong.');
export default class RechargeApisController {
    async RechargeApiList({ request, view }) {
        const reqData = request.only(['page', 'limit']);
        const page = reqData.page ? Number(reqData.page) : 1;
        const limit = reqData.limit ? Number(reqData.limit) : 10;
        const rechargeApiList = await RechargeApi.query().orderBy('id').paginate(page, limit);
        let previous = page;
        if (page > 1) {
            previous = page - 1;
        }
        let next = page;
        if ((rechargeApiList.total - (page * limit)) > 0) {
            next += 1;
        }
        return view.render('pages/admin/recharge_api_table', {
            title: "Recharge Api table",
            list: rechargeApiList,
            previous,
            next
        });
    }
    async getRechargeApiForm({ view }) {
        return view.render('pages/admin/add_recharge_api', {
            title: 'Add Recharge Api',
            method: Api_method
        });
    }
    async postRechargeApi({ request, response, session }) {
        const trx = await db.transaction();
        try {
            const reqData = request.all();
            const payload = await createRechargeApiValidator.validate(reqData);
            let api;
            api = await RechargeApi.findBy('name', payload.name);
            if (api) {
                session.flash('notification', {
                    message: 'Api with this name already exists.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.rechargeApi.form');
            }
            const name = payload.name;
            const api_method = payload.api_method;
            const recharge_request_url = payload.recharge_request_url.toString();
            const balance_check_url = payload.balance_check_url?.toString();
            const status_check_url = payload.status_check_url?.toString();
            const dispute_request_url = payload.dispute_request_url?.toString();
            const status_key = payload.status_key;
            const liveid_key = payload.liveid_key;
            const response_id_key = payload.response_id_key;
            const message_key = payload.message_key;
            const success_codes = payload.success_codes;
            const failed_codes = payload.failed_codes;
            const balance_key = payload.balance_key;
            api = await RechargeApi.create({
                name: name,
                api_method: api_method,
                recharge_request_url: recharge_request_url,
                balance_check_url: balance_check_url,
                status_check_url: status_check_url,
                dispute_request_url: dispute_request_url,
                status_key: status_key,
                liveid_key: liveid_key,
                response_id_key: response_id_key,
                message_key: message_key,
                success_codes: success_codes,
                failed_codes: failed_codes,
                balance_key: balance_key
            });
            api.useTransaction(trx);
            const x = await api.save();
            const operators = await Operator.all();
            operators.forEach(async (op) => {
                const rechargeApiOperator = await RechargeApiOperator.create({
                    operator_id: op.id,
                    operator_name: op.operator_name,
                    operator_code: '',
                    recharge_api: x.id
                });
                rechargeApiOperator.useTransaction(trx);
                await rechargeApiOperator.save();
            });
            await trx.commit();
            return response.redirect().toRoute('admin.rechargeApi.list');
        }
        catch (error) {
            await trx.rollback();
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.rechargeApi.form');
        }
    }
    async modifyApi({ request, response, session }) {
        const reqData = request.all();
        try {
            const payload = await editRechargeApiValidator.validate(reqData);
            let api = await RechargeApi.find(payload.id);
            if (!api) {
                session.flash('notification', {
                    message: 'Invalid info',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.rechargeApi.list');
            }
            const Name = payload.name;
            const ApiMethod = payload.api_method;
            const StatusKey = payload.status_key;
            const LiveId = payload.liveid_key;
            const MessageKey = payload.message_key;
            const ResponseId = payload.response_id_key;
            const SuccessCodes = payload.success_codes;
            const FailedCodes = payload.failed_codes;
            const BalanceKey = payload.balance_key;
            const RechargeRequestURL = payload.recharge_request_url.toString();
            const BalanceCheckURL = payload.balance_check_url?.toString();
            const StatusCheckURL = payload.status_check_url?.toString();
            const DisputeRequestURL = payload.dispute_request_url?.toString();
            if (api.name !== Name) {
                const checkName = await RechargeApi.findBy('name', Name);
                if (!checkName) {
                    api.name = Name;
                }
                else {
                    session.flash('notification', {
                        message: 'API with this name already exists!',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.rechargeApi.list');
                }
            }
            if (api.api_method !== ApiMethod) {
                if (ApiMethod === 'GET' || ApiMethod === 'POST') {
                    api.api_method = ApiMethod;
                }
                else {
                    session.flash('notification', {
                        message: 'Wrong api method..',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.rechargeApi.list');
                }
            }
            if (api.status_key !== StatusKey) {
                api.status_key = StatusKey;
            }
            if (api.liveid_key !== LiveId) {
                api.liveid_key = LiveId;
            }
            if (api.message_key !== MessageKey) {
                api.message_key = MessageKey;
            }
            if (api.response_id_key !== ResponseId) {
                api.response_id_key = ResponseId;
            }
            api.success_codes = SuccessCodes;
            api.failed_codes = FailedCodes;
            if (api.balance_key !== BalanceKey) {
                api.balance_key = BalanceKey;
            }
            if (api.recharge_request_url !== RechargeRequestURL) {
                api.recharge_request_url = RechargeRequestURL;
            }
            if (BalanceCheckURL && api.balance_check_url !== BalanceCheckURL) {
                api.balance_check_url = BalanceCheckURL;
            }
            if (StatusCheckURL && api.status_check_url !== StatusCheckURL) {
                api.status_check_url = StatusCheckURL;
            }
            if (DisputeRequestURL && api.dispute_request_url !== DisputeRequestURL) {
                api.dispute_request_url = DisputeRequestURL;
            }
            await api.save();
            session.flash('notification', {
                message: 'Api modified successfully..',
                type: 'success'
            });
            return response.redirect().toRoute('admin.rechargeApi.list');
        }
        catch (error) {
            console.log(error.message);
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.rechargeApi.list');
        }
    }
    async getRechargeApiOperator({ request, view, session, response }) {
        try {
            const { reqId } = request.only(['reqId']);
            const apis = await RechargeApi.query()
                .select(['id', 'name']);
            const id = reqId ? reqId : apis[0].id;
            const rechargeApiOperators = await RechargeApiOperator.query()
                .where('recharge_api', id);
            return view.render('pages/admin/recharge_api_operator', {
                title: "Recharge Api Operator",
                list: rechargeApiOperators,
                apis: apis,
                selectedValue: reqId
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.rechargeApi.form');
        }
    }
    async modifyRechargeApiOperator({ request, response, session }) {
        const json = wantsJson(request);
        // [INSTANT-SAVE] one reply for both modes; redirect keeps the selected API (?reqId=…)
        const reply = (ok, message, apiId, extra = {}) => {
            if (json) {
                return response.status(ok ? 200 : 422).json({ ok, message, ...extra });
            }
            session.flash('notification', { message, type: ok ? 'success' : 'error' });
            // FIX: the old code passed reqId as a route *param*, which this route doesn't have,
            // so it was dropped and the page jumped back to the first API.
            return apiId
                ? response.redirect().withQs({ reqId: apiId }).toRoute('admin.rechargeApiOperator.get')
                : response.redirect().toRoute('admin.rechargeApiOperator.get');
        };
        try {
            const reqData = request.only(['index', 'rechargeApiOperator', 'transcation_rules', 'min', 'max']);
            const payload = await modifyRechargeApiOperator.validate(reqData);
            const { index, rechargeApiOperator, transcation_rules, min, max } = payload;
            const { amount_choices } = request.only(['amount_choices']);
            const apiOperator = await RechargeApiOperator.find(index);
            if (!apiOperator) {
                return reply(false, 'Something wrong', null);
            }
            // [INSTANT-SAVE] FIX: min / max must be whole numbers and min can't be above max
            // (before, "abc" was saved as NaN and min > max blocked every amount).
            const minNum = Number(min);
            const maxNum = Number(max);
            if (!Number.isInteger(minNum) || !Number.isInteger(maxNum) || minNum < 0 || maxNum < 0) {
                return reply(false, 'Min and max must be whole numbers.', apiOperator.recharge_api);
            }
            if (minNum > maxNum) {
                return reply(false, 'Min amount can not be more than max amount.', apiOperator.recharge_api);
            }
            // [INSTANT-SAVE] FIX: "choices" with no amounts would block every recharge amount.
            const amountsText = [].concat(amount_choices ?? []).join(',').trim();
            if (transcation_rules === 'choices' && !amountsText.replace(/[ ,]/g, '')) {
                return reply(false, 'Enter at least one amount for Amount Choices.', apiOperator.recharge_api);
            }
            apiOperator.operator_code = rechargeApiOperator;
            apiOperator.transcation_rules = transcation_rules;
            apiOperator.min_range = minNum;
            apiOperator.max_range = maxNum;
            if (amount_choices) {
                apiOperator.amount_accepted = amount_choices;
            }
            await apiOperator.save();
            return reply(true, 'Operator Modified', apiOperator.recharge_api, {
                values: {
                    rechargeApiOperator: apiOperator.operator_code,
                    min: String(apiOperator.min_range),
                    max: String(apiOperator.max_range),
                }
            });
        }
        catch (error) {
            return reply(false, errorMessage(error), null);
        }
    }
}
//# sourceMappingURL=recharge_apis_controller.js.map