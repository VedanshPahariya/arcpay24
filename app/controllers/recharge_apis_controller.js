import axios from 'axios';
import env from '#start/env';
import { Api_method } from '../enums/enums.js';
import { balanceError, readBalance } from '../helper/balanceHelper.js';
import { pageInput, pagerFor, paginate } from '../helper/pagerHelper.js';
import { cleanText, cleanUrl, randomKey } from '../helper/textHelper.js';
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
// Everything the create / edit form can set. URLs lose every space and line break; other
// values lose extra spaces. An empty box becomes null, so a URL can also be removed.
const URL_FIELDS = ['recharge_request_url', 'balance_check_url', 'status_check_url', 'dispute_request_url'];
const TEXT_FIELDS = [
    'name', 'api_method', 'status_key', 'liveid_key', 'response_id_key', 'message_key', 'balance_key',
    'callback_ref_key', 'callback_vendor_id_key', 'callback_status_key', 'callback_liveid_key',
    'callback_secret', 'callback_signature_header', 'callback_ips',
];
const CODE_FIELDS = ['success_codes', 'failed_codes', 'callback_success_codes', 'callback_failed_codes'];
const cleanApiInput = (request) => {
    const input = request.all();
    const clean = { callback_enabled: Boolean(input.callback_enabled) };
    for (const field of URL_FIELDS) clean[field] = cleanUrl(input[field]);
    for (const field of TEXT_FIELDS) clean[field] = cleanText(input[field]);
    for (const field of CODE_FIELDS) {
        clean[field] = [].concat(input[field] ?? []).join(',').split(',').map(cleanText).filter(Boolean).join(',') || null;
    }
    return clean;
};
// A callback can only be matched to a recharge by our id or the vendor's id.
const callbackProblem = (values) => (values.callback_enabled && !values.callback_ref_key && !values.callback_vendor_id_key
    ? 'To use the vendor callback, fill "Our recharge id field" or "Vendor id field".'
    : null);
const publicAddress = (request) => (env.get('APP_URL') || `${request.protocol()}://${request.host()}`).replace(/\/+$/, '');
const BALANCE_TIMEOUT_MS = 15000;

export default class RechargeApisController {
    async RechargeApiList({ request, view }) {
        const { page, limit } = pageInput(request, { sizes: [10, 20, 50] });
        const list = await paginate(RechargeApi.query().orderBy('id'), page, limit);
        return view.render('pages/admin/recharge_api_table', {
            title: 'Recharge APIs',
            list,
            pager: pagerFor(list, request, { sizes: [10, 20, 50] }),
            cleanUrl,
        });
    }
    // GET /admin/recharge-api/balance/:id → JSON. The page calls this once for every API, so one
    // slow or broken vendor doesn't hold up the others.
    //   state: ok | not_set (no balance URL) | error (message says why)
    async getBalance({ params, response }) {
        const api = await RechargeApi.find(params.id);
        if (!api) return response.status(404).json({ state: 'error', message: 'API not found' });
        const url = cleanUrl(api.balance_check_url);
        if (!url) return response.json({ state: 'not_set', message: 'No balance URL' });
        try {
            const options = { timeout: BALANCE_TIMEOUT_MS, signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS + 1000), maxContentLength: 1000000 };
            const res = api.api_method === 'POST' ? await axios.post(url, undefined, options) : await axios.get(url, options);
            return response.json({ ...readBalance(res.data, api.balance_key), checkedAt: new Date().toISOString() });
        }
        catch (error) {
            return response.json({ state: 'error', message: balanceError(error) });
        }
    }
    async getRechargeApiForm({ view }) {
        return view.render('pages/admin/add_recharge_api', { title: 'Add Recharge Api', method: Api_method, api: {}, editing: false });
    }
    async getEditForm({ params, request, response, session, view }) {
        const api = await RechargeApi.find(params.id);
        if (!api) {
            session.flash('notification', { message: 'API not found.', type: 'error' });
            return response.redirect().toRoute('admin.rechargeApi.list');
        }
        if (!api.callback_key) {
            api.callback_key = randomKey();
            await api.save();
        }
        const values = { ...api.$attributes };
        for (const field of URL_FIELDS) values[field] = cleanUrl(values[field]);
        return view.render('pages/admin/add_recharge_api', {
            title: `Edit ${api.name}`, method: Api_method, api: values, editing: true,
            callbackUrl: `${publicAddress(request)}/vendor-callback/${api.callback_key}`,
        });
    }
    async postRechargeApi({ request, response, session }) {
        const back = (message) => {
            session.flashAll();
            session.flash('notification', { message, type: 'error' });
            return response.redirect().toRoute('admin.rechargeApi.form');
        };
        try {
            const payload = await createRechargeApiValidator.validate(cleanApiInput(request));
            const problem = callbackProblem(payload);
            if (problem) return back(problem);
            if (await RechargeApi.findBy('name', payload.name)) return back('Api with this name already exists.');
            // The API and its operator rows are saved together, or not at all.
            const api = await db.transaction(async (trx) => {
                const created = await RechargeApi.create({ ...payload, callback_key: randomKey() }, { client: trx });
                const operators = await Operator.query({ client: trx });
                await RechargeApiOperator.createMany(operators.map((op) => ({
                    operator_id: op.id,
                    operator_name: op.operator_name,
                    operator_code: '',
                    recharge_api: created.id,
                })), { client: trx });
                return created;
            });
            session.flash('notification', { message: `${api.name} added. Now set its operator codes.`, type: 'success' });
            return response.redirect().toRoute('admin.rechargeApi.list');
        }
        catch (error) {
            return back(errorMessage(error));
        }
    }
    async modifyApi({ request, response, session }) {
        const id = request.input('id');
        const done = (message, type) => {
            session.flash('notification', { message, type });
            return type === 'error' && /^\d+$/.test(String(id))
                ? response.redirect().toRoute('admin.rechargeApi.editForm', { id })
                : response.redirect().toRoute('admin.rechargeApi.list');
        };
        try {
            const { id: apiId, ...payload } = await editRechargeApiValidator.validate({ id, ...cleanApiInput(request) });
            const problem = callbackProblem(payload);
            if (problem) return done(problem, 'error');
            const api = await RechargeApi.find(apiId);
            if (!api) return done('API not found.', 'error');
            const sameName = await RechargeApi.query().where('name', payload.name).whereNot('id', api.id).first();
            if (sameName) return done('API with this name already exists!', 'error');
            api.merge(payload);
            if (!api.callback_key || request.input('new_callback_key')) api.callback_key = randomKey();
            await api.save();
            return done(`${api.name} saved.`, 'success');
        }
        catch (error) {
            return done(errorMessage(error), 'error');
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