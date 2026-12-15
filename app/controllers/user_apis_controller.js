import RechargeApi from "#models/recharge_api";
import User from "#models/user";
import UserApiSwitch from "#models/user_api_switch";
import { transcation_rule_choices, user_api_switch_choices } from "../enums/enums.js";
import Operator from "#models/operator";
import UserApiSwitchGroup from "#models/user_api_switch_group";
import db from "@adonisjs/lucid/services/db";
// ─────────────────────────────────────────────────────────────────────────────
// CHANGES (Dec 2026) — /admin/user/api-switch saves without reloading the page.
// The 4 save actions below answer with JSON when the page calls them with fetch()
// (header "Accept: application/json"). A normal form submit still gets the same
// flash message + redirect as before, so nothing else that posts here changes.
// Search for "[API-SWITCH]" to find each change.
// ─────────────────────────────────────────────────────────────────────────────

// [API-SWITCH] true when the request came from the page's fetch() call.
const wantsJson = (request) => request.ajax() || String(request.header('accept') || '').includes('application/json');

// [API-SWITCH] One reply for both modes.
//   JSON mode     → { ok, message, ...extra } with 200 (ok) or 422 (not ok)
//   Redirect mode → flash message + back to the user's api-switch page
//                   (or the user list when we don't know which user)
const reply = ({ request, response, session }, ok, message, index, extra = {}) => {
    if (wantsJson(request)) {
        return response.status(ok ? 200 : 422).json({ ok, message, ...extra });
    }
    session.flash('notification', { message, type: ok ? 'success' : 'error' });
    if (!index) {
        return response.redirect().toRoute('admin.user.list');
    }
    return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
};

// [API-SWITCH] A positive whole-number id ("12" → 12). Anything else → null.
const toId = (value) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
};

export default class UserApisController {
    async getUserApiSwitchForm({ view, request, response, session }) {
        try {
            const { reqId } = request.only(['reqId']);
            const user = await User.query()
                .where('id', reqId)
                .select(['id', 'name', 'outlet'])
                .preload('user_api_switch', (q) => {
                q.preload('user_api_switch_group');
            })
                .first();
            if (user) {
                const rechargeApiId = user.user_api_switch.recharge_api_id;
                let urlName;
                if (rechargeApiId) {
                    urlName = await RechargeApi.query()
                        .where('id', rechargeApiId)
                        .select(['id', 'name'])
                        .first();
                }
                const data = {
                    reId: user.user_api_switch.id,
                    index: user.id,
                    userName: user.name,
                    outletName: user.outlet,
                    userApiSwitchChoices: user.user_api_switch.user_api_switch_choices,
                    transcation_rules: user.user_api_switch.transcation_rules,
                    min_range: user.user_api_switch.min_range,
                    max_range: user.user_api_switch.max_range,
                    amount_accepted: user.user_api_switch.amount_accepted,
                    userWiseApiName: urlName?.name,
                    // [API-SWITCH] id of the current user-wise API, so the page can tick it reliably
                    userWiseApiId: urlName?.id,
                    switch_groups: user.user_api_switch.user_api_switch_group
                };
                return view.render('pages/admin/add_user_api_switch', {
                    title: "User api switch",
                    data: data
                });
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async getRechargeApisAndOperator({ request, session, response }) {
        const reqData = request.only(['op', 'rec']);
        const op = reqData.op === 'true';
        const rec = reqData.rec === 'true';
        try {
            let operators;
            let apis;
            if (op === true) {
                operators = await Operator.query().select(['id', 'operator_name']);
            }
            if (rec === true) {
                apis = await RechargeApi.query().select(['id', 'name']);
            }
            if (op === true && rec === true) {
                return response.json({ operators, apis });
            }
            if (op === true) {
                return response.json({ operators });
            }
            if (rec === true) {
                return response.json({ apis });
            }
            return response.json({});
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async getUserWiseApiSwitch({ request, response, session }) {
        try {
            const reqData = request.only(['reqId', 'index', 'op', 'data']);
            const reqId = reqData.reqId;
            const index = reqData.index;
            const op = reqData.op;
            const data = reqData.data;
            if (!reqId || !index || !op || !data) {
                return response.redirect().toRoute('admin.user.list');
            }
            if (data !== 'switch' && data !== 'apis') {
                return response.redirect().toRoute('admin.user.list');
            }
            if (data === 'switch') {
                const userApiSwitchGroup = await UserApiSwitchGroup.query()
                    .where('user_api_switch_id', reqId)
                    .andWhere('operator_id', op)
                    .select(['id', 'recharge_api_id', 'operator_id', 'operator_blocked', 'priority_number'])
                    .preload('recharge_api', rec => rec.select(['name']));
                if (userApiSwitchGroup) {
                    return response.json(userApiSwitchGroup);
                }
            }
            if (data === 'apis') {
                const userApiSwitchGroup = await UserApiSwitchGroup.query()
                    .where('user_api_switch_id', reqId)
                    .andWhere('operator_id', op)
                    .select(['recharge_api_id']);
                const rechargeApiIds = userApiSwitchGroup.map(record => record.recharge_api_id);
                const rechargeAPIs = await RechargeApi.query()
                    .select(['id', 'name'])
                    .whereNotIn('id', rechargeApiIds);
                return response.json({ rechargeAPIs });
            }
            return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async editUserAmountTranscationDetails({ request, response, session }) {
        const { reqId, index, transcation_rules, min, max, amount_choices } = request.only(['reqId', 'index', 'transcation_rules', 'min', 'max', 'amount_choices']);
        try {
            const userApiSwitch = await UserApiSwitch.find(reqId);
            if (userApiSwitch) {
                if (transcation_rule_choices.includes(transcation_rules)) {
                    if (transcation_rules === transcation_rule_choices[1]) {
                        if (amount_choices.length >= 1) {
                            if (amount_choices.length === 1) {
                                if (amount_choices[0] === null) {
                                    session.flash('notification', {
                                        message: 'If you select range, amount choices can not be null.',
                                        type: 'error'
                                    });
                                    return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
                                }
                            }
                            userApiSwitch.transcation_rules = transcation_rules;
                            userApiSwitch.max_range = max > 100000 ? 100000 : max;
                            userApiSwitch.min_range = min < 1 ? 1 : min;
                            userApiSwitch.amount_accepted = amount_choices;
                            await userApiSwitch.save();
                            session.flash('notification', {
                                message: 'Transcation rules modified successfull.',
                                type: 'success'
                            });
                            return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
                        }
                    }
                    userApiSwitch.transcation_rules = transcation_rules;
                    userApiSwitch.max_range = max > 100000 ? 100000 : max;
                    userApiSwitch.min_range = min < 1 ? 1 : min;
                    userApiSwitch.amount_accepted = amount_choices;
                    await userApiSwitch.save();
                    session.flash('notification', {
                        message: 'Transcation rules modified successfull.',
                        type: 'success'
                    });
                    return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
                }
            }
            session.flash('notification', {
                message: 'Wrong input provided.',
                type: 'error'
            });
            return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
        }
    }
    // [API-SWITCH] "User wise api": saves as soon as an API is clicked.
    async addUserWiseApi(ctx) {
        const { request } = ctx;
        const reqData = request.only(['reqId', 'index', 'userWiseApi']);
        const index = reqData.index;
        try {
            const reqId = toId(reqData.reqId);
            const apiId = toId(reqData.userWiseApi);
            if (!reqId || !index || !apiId) {
                return reply(ctx, false, 'Invalid parameters passed.', index);
            }
            const apiInfo = await RechargeApi.query()
                .where('id', apiId)
                .select(['id', 'name'])
                .first();
            const userApiSwitch = await UserApiSwitch.query()
                .where('id', reqId)
                .select(['id', 'recharge_api_id'])
                .first();
            if (!userApiSwitch || !apiInfo) {
                return reply(ctx, false, 'Something went wrong.', index);
            }
            userApiSwitch.recharge_api_id = apiInfo.id;
            await userApiSwitch.save();
            return reply(ctx, true, 'API added successfully.', index, { api: { id: apiInfo.id, name: apiInfo.name } });
        }
        catch (error) {
            return reply(ctx, false, error.message, wantsJson(request) ? index : undefined);
        }
    }
    // [API-SWITCH] "Multiple APIs" → "Add apis" pop-up.
    async addUserSwitchGroup(ctx) {
        const { request } = ctx;
        const reqData = request.only(['userSwitchGroup', 'reqId', 'index', 'op']);
        const index = reqData.index;
        try {
            const reqId = toId(reqData.reqId);
            const op = toId(reqData.op);
            if (!reqId || !index || !op) {
                return reply(ctx, false, 'Insufficient data provided.', index);
            }
            // [API-SWITCH] FIX #1: one ticked box arrives as a string ("12"), several as an array.
            // The old code used .length on the string, so API "12" added APIs "1" and "2".
            const raw = reqData.userSwitchGroup;
            const list = Array.isArray(raw) ? raw : (raw === undefined || raw === null || raw === '' ? [] : [raw]);
            const apiIds = [...new Set(list.map(toId).filter((id) => id !== null))];
            if (apiIds.length < 1) {
                return reply(ctx, false, 'Please choose at least one API.', index);
            }
            // [API-SWITCH] FIX #6: rows are created INSIDE the transaction, so a failure saves none of them.
            const trx = await db.transaction();
            try {
                for (const apiId of apiIds) {
                    await UserApiSwitchGroup.create({
                        user_api_switch_id: reqId,
                        operator_id: op,
                        recharge_api_id: apiId,
                        operator_blocked: false,
                        priority_number: 101
                    }, { client: trx });
                }
                await trx.commit();
            }
            catch (error) {
                await trx.rollback();
                return reply(ctx, false, error.message, index);
            }
            return reply(ctx, true, apiIds.length === 1 ? '1 API added.' : `${apiIds.length} APIs added.`, index, { added: apiIds.length });
        }
        catch (error) {
            return reply(ctx, false, error.message, wantsJson(request) ? index : undefined);
        }
    }
    // [API-SWITCH] "Multiple APIs" rows: Blocked / Not blocked, priority, delete.
    async addAndModifyUserSwitchGroupAndPriorityNumber(ctx) {
        const { request } = ctx;
        const reqData = request.only(['reqId', 'index', 'rechargeApi', 'blocked', 'priority', 'edit', 'delete', 'switchGroupInfo']);
        const index = reqData.index;
        try {
            if (!reqData.reqId || !index || !reqData.rechargeApi || !reqData.switchGroupInfo) {
                return reply(ctx, false, 'Insufficient data provided.', wantsJson(request) ? index : undefined);
            }
            if (reqData.edit !== 'true' && reqData.delete !== 'true') {
                return reply(ctx, false, 'Kindly select edit or delete.', index);
            }
            const userSwitchGroup = await UserApiSwitchGroup.find(reqData.switchGroupInfo);
            // [API-SWITCH] The row must belong to this user's api switch.
            if (!userSwitchGroup || String(userSwitchGroup.user_api_switch_id) !== String(reqData.reqId)) {
                return reply(ctx, false, 'This api switch was not found.', index);
            }
            if (reqData.delete === 'true') {
                await userSwitchGroup.delete();
                return reply(ctx, true, 'This api switch has been deleted.', index, { deleted: userSwitchGroup.id });
            }
            // Edit
            // [API-SWITCH] FIX #5: the old check `blocked === "true" || "false"` was always true, so a
            // missing value un-blocked the API. Now only "true"/"false" change it.
            // Meaning kept as before: "false" = Blocked, "true" = Not blocked.
            if (reqData.blocked === 'true' || reqData.blocked === 'false') {
                userSwitchGroup.operator_blocked = reqData.blocked === 'false';
            }
            if (reqData.priority !== undefined && reqData.priority !== null && reqData.priority !== '') {
                const priority = Number(reqData.priority);
                if (!Number.isInteger(priority)) {
                    return reply(ctx, false, 'Priority must be a whole number.', index);
                }
                // [API-SWITCH] FIX #3: clamp to 100–999 (the old code overwrote the lower limit).
                userSwitchGroup.priority_number = Math.min(999, Math.max(100, priority));
            }
            await userSwitchGroup.save();
            return reply(ctx, true, 'This api switch has been edited.', index, {
                item: {
                    id: userSwitchGroup.id,
                    operatorBlocked: userSwitchGroup.operator_blocked ? 1 : 0,
                    priorityNumber: userSwitchGroup.priority_number,
                }
            });
        }
        catch (error) {
            return reply(ctx, false, error.message, wantsJson(request) ? index : undefined);
        }
    }
    // [API-SWITCH] "User api switch": saves as soon as an option is clicked.
    async addUserApiSwitch(ctx) {
        const { request } = ctx;
        const { reqId, index, userApiSwitch } = request.only(['reqId', 'index', 'userApiSwitch']);
        try {
            if (!reqId || !index || !userApiSwitch) {
                return reply(ctx, false, 'Insufficient data provided..', wantsJson(request) ? index : undefined);
            }
            // [API-SWITCH] FIX #2: unknown value → error message (it used to send back the raw request as JSON).
            if (!user_api_switch_choices.includes(userApiSwitch)) {
                return reply(ctx, false, 'Invalid api switch option.', index);
            }
            const apiSwitch = await UserApiSwitch.query()
                .where('id', reqId)
                .select(['id', 'user_api_switch_choices'])
                .first();
            if (!apiSwitch) {
                return reply(ctx, false, 'Api switch not found for this user.', index);
            }
            apiSwitch.user_api_switch_choices = userApiSwitch;
            // [API-SWITCH] FIX #2: wait for the save before answering (was not awaited).
            await apiSwitch.save();
            return reply(ctx, true, 'Api switch updated.', index, { choice: userApiSwitch });
        }
        catch (error) {
            return reply(ctx, false, error.message, wantsJson(request) ? index : undefined);
        }
    }
}
//# sourceMappingURL=user_apis_controller.js.map