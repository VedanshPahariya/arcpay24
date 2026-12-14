import RechargeApi from "#models/recharge_api";
import User from "#models/user";
import UserApiSwitch from "#models/user_api_switch";
import { transcation_rule_choices, user_api_switch_choices } from "../enums/enums.js";
import Operator from "#models/operator";
import UserApiSwitchGroup from "#models/user_api_switch_group";
import db from "@adonisjs/lucid/services/db";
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
    async addUserWiseApi({ request, response, session }) {
        try {
            const reqData = request.only(['reqId', 'index', 'userWiseApi']);
            const reqId = reqData.reqId;
            const index = reqData.index;
            const api = reqData.userWiseApi;
            if (!reqId || !index || !api) {
                session.flash('notification', {
                    message: 'Invalid parameters passed.',
                    type: 'error'
                });
                if (!index) {
                    return response.redirect().toRoute('admin.user.list');
                }
                return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
            }
            const apiInfo = await RechargeApi.query()
                .where('id', api)
                .select(['id'])
                .first();
            const userApiSwitch = await UserApiSwitch.query()
                .where('id', reqId)
                .select(['id', 'recharge_api_id'])
                .first();
            if (userApiSwitch) {
                if (apiInfo) {
                    userApiSwitch.recharge_api_id = apiInfo.id;
                    await userApiSwitch.save();
                    session.flash('notification', {
                        message: 'API added successfuully.',
                        type: 'success'
                    });
                    return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
                }
            }
            session.flash('notification', {
                message: 'Something went wrong.',
                type: 'error'
            });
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
    async addUserSwitchGroup({ request, response, session }) {
        try {
            const reqData = request.only(['userSwitchGroup', 'reqId', 'index', 'op']);
            const userSwitchGroup = reqData.userSwitchGroup;
            const reqId = reqData.reqId;
            const index = reqData.index;
            const op = reqData.op;
            if (!reqId || !index || !op || op == null) {
                return response.redirect().toRoute('admin.user.list');
            }
            const userSwitchGroupLength = userSwitchGroup.length;
            if (!userSwitchGroup || userSwitchGroup.length < 1) {
                return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
            }
            const trx = await db.transaction();
            try {
                for (let i = 0; i < userSwitchGroupLength; i++) {
                    const userApiSwitchGroup = await UserApiSwitchGroup.create({
                        user_api_switch_id: reqId,
                        operator_id: op,
                        recharge_api_id: userSwitchGroup[i],
                        operator_blocked: false,
                        priority_number: 101
                    });
                    userApiSwitchGroup.useTransaction(trx);
                    await userApiSwitchGroup.save();
                }
                await trx.commit();
                return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
            }
            catch (error) {
                await trx.rollback();
                session.flash('notification', {
                    message: error.message,
                    type: 'error'
                });
                return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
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
    async addAndModifyUserSwitchGroupAndPriorityNumber({ request, response, session }) {
        try {
            const reqData = request.only(['reqId', 'index', 'rechargeApi', 'blocked', 'priority', 'edit', 'delete', 'switchGroupInfo']);
            if (!reqData.reqId || !reqData.index || !reqData.rechargeApi || !reqData.switchGroupInfo) {
                session.flash('notification', {
                    message: 'Insufficient data provided.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            if (reqData.edit === (null || undefined) && reqData.delete === (null || undefined)) {
                session.flash('notification', {
                    message: 'Kindly select edit or delete.',
                    type: 'error'
                });
                return response.redirect().withQs({ reqId: reqData.index }).toRoute('admin.user.api.userList');
            }
            const id = reqData.switchGroupInfo;
            if (reqData.delete === "true") {
                const userSwitchGroup = await UserApiSwitchGroup.findOrFail(id);
                if (userSwitchGroup) {
                    await userSwitchGroup.delete();
                    session.flash('notification', {
                        message: 'This api switch has been deleted.',
                        type: 'success'
                    });
                    return response.redirect().withQs({ reqId: reqData.index }).toRoute('admin.user.api.userList');
                }
            }
            if (reqData.edit === "true") {
                const userSwitchGroup = await UserApiSwitchGroup.findOrFail(id);
                if (userSwitchGroup) {
                    if (reqData.blocked === "true" || "false") {
                        userSwitchGroup.operator_blocked = reqData.blocked === "false" ? true : false;
                    }
                    if (reqData.priority) {
                        let val;
                        val = reqData.priority < 100 ? 100 : reqData.priority;
                        val = reqData.priority > 999 ? 999 : reqData.priority;
                        userSwitchGroup.priority_number = val;
                    }
                    await userSwitchGroup.save();
                    session.flash('notification', {
                        message: 'This api switch has been edited.',
                        type: 'success'
                    });
                    return response.redirect().withQs({ reqId: reqData.index }).toRoute('admin.user.api.userList');
                }
            }
            session.flash('notification', {
                message: 'Something went wrong.',
                type: 'error'
            });
            return response.redirect().withQs({ reqId: reqData.index }).toRoute('admin.user.api.userList');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async addUserApiSwitch({ request, response, session }) {
        try {
            const { reqId, index, userApiSwitch } = request.only(['reqId', 'index', 'userApiSwitch']);
            if (!reqId || !index || !userApiSwitch) {
                session.flash('notification', {
                    message: 'Insufficient data provided..',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const apiSwitch = await UserApiSwitch.query()
                .where('id', reqId)
                .select(['id', 'user_api_switch_choices'])
                .first();
            if (apiSwitch) {
                if (user_api_switch_choices.includes(userApiSwitch)) {
                    apiSwitch.user_api_switch_choices = userApiSwitch;
                    apiSwitch.save();
                    return response.redirect().withQs({ reqId: index }).toRoute('admin.user.api.userList');
                }
            }
            return response.json({ apiSwitch, request });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
}
//# sourceMappingURL=user_apis_controller.js.map