import { Operator_Type } from "../enums/enums.js";
import { addOperatorController, modifyOperatorController } from "#validators/operator";
import Operator from "#models/operator";
import db from "@adonisjs/lucid/services/db";
import SlabMaster from "#models/slab_master";
import CommissionSlab from "#models/commission_slab";
import RechargeApi from "#models/recharge_api";
import RechargeApiOperator from "#models/recharge_api_operator";
export default class OperatorsController {
    async getOperatorForm({ view }) {
        return view.render('pages/admin/add_operator', {
            title: "Operator",
            operators: Operator_Type
        });
    }
    async createOperator({ request, response, session }) {
        const trx = await db.transaction();
        try {
            const reqData = request.all();
            const data = await addOperatorController.validate(reqData);
            const op_code = data.operator_code;
            let operator;
            let operatorCode = await Operator.findBy('operator_code', op_code);
            let operatorName = await Operator.findBy('operator_code', op_code);
            if (!operatorCode && !operatorName) {
                operator = await Operator.create({
                    operator_type: data.operator_type,
                    operator_code: data.operator_code,
                    operator_name: data.operator_name,
                });
                operator.useTransaction(trx);
                const op = await operator.save();
                const slabs = await SlabMaster.all();
                slabs.forEach(async function (slab) {
                    const commSlab = await CommissionSlab.create({
                        slab_master_id: slab.id,
                        operator_id: op.id,
                        operator_type: op.operator_type,
                        operator_code: op.operator_code,
                        operator_name: op.operator_name,
                        commission: 0,
                        surcharge: 0
                    });
                    commSlab.useTransaction(trx);
                    await commSlab.save();
                });
                const rechargeApis = await RechargeApi.all();
                rechargeApis.forEach(async (rechargeApi) => {
                    const rechargeApiOperator = await RechargeApiOperator.create({
                        operator_id: op.id,
                        operator_name: op.operator_name,
                        operator_code: '',
                        recharge_api: rechargeApi.id
                    });
                    rechargeApiOperator.useTransaction(trx);
                    await rechargeApiOperator.save();
                });
                await trx.commit();
                return response.redirect().toRoute('admin.operator.list');
            }
            else {
                await trx.rollback();
                session.flash('notification', {
                    message: 'Operator code or name already exists.',
                    type: 'error'
                });
                response.redirect().toRoute('admin.operator.form');
            }
        }
        catch (error) {
            await trx.rollback();
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            response.redirect().toRoute('admin.operator.form');
        }
    }
    async operatorList({ request, view }) {
        const data = request.all();
        const limit = data.pageLimit ? Number(data.pageLimit) : 10;
        const page = data.page ? Number(data.page) : 1;
        const opStatus = data.opStatus;
        const opType = data.opType;
        const query = Operator.query();
        if (opStatus && opStatus !== 'All') {
            if (opStatus === 'Up') {
                query.where('operator_down', false);
            }
            else {
                query.where('operator_down', true);
            }
        }
        if (opType && opType !== 'All') {
            query.where('operator_type', opType);
        }
        const operators = await query.paginate(page, limit);
        let previous = page;
        if (page > 1) {
            previous = page - 1;
        }
        let next = page;
        if ((operators.total - (page * limit)) > 0) {
            next += 1;
        }
        const recAPIs = await RechargeApi.query().select(['id', 'name']);
        return view.render('pages/admin/operator_table', {
            title: "Operator table",
            operators: operators,
            recs: recAPIs,
            previous,
            next
        });
    }
    async operatorDown({ request, response }) {
        const reqId = request.input('id');
        const operator = await Operator.findOrFail(reqId);
        operator.operator_down = !operator.operator_down;
        await operator.save();
        return response.redirect().toRoute('admin.operator.list');
    }
    async modifyOperator({ request, response, session }) {
        let trx = await db.transaction();
        try {
            const reqData = request.only(['id', 'operator_type', 'operator_code', 'operator_name']);
            const payload = await modifyOperatorController.validate(reqData);
            const { id, operator_code, operator_name, operator_type } = payload;
            let operator = await Operator.find(id);
            let opCode;
            let opName;
            if (operator) {
                opCode = await Operator.query()
                    .where('operator_code', operator_code)
                    .whereNot('id', operator?.id)
                    .first();
                opName = await Operator.query()
                    .where('operator_name', operator_name)
                    .whereNot('id', operator?.id)
                    .first();
            }
            let success;
            if (operator) {
                if (!opCode && !opName) {
                    operator.operator_code = operator_code;
                    operator.operator_name = operator_name;
                    operator.operator_type = operator_type;
                    success = true;
                    operator.useTransaction(trx);
                    await operator.save();
                }
                else if (opCode && !opName) {
                    if (opCode.operator_code === operator.operator_code) {
                        operator.operator_name = operator_name;
                        operator.operator_type = operator_type;
                        success = true;
                        operator.useTransaction(trx);
                        await operator.save();
                    }
                    else {
                        success = false;
                        await trx.rollback();
                        session.flash('notification', {
                            message: 'Something is wrong!!',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.operator.list');
                    }
                }
                else if (!opCode && opName) {
                    if (opName.operator_name === operator.operator_name) {
                        operator.operator_code = operator_code;
                        operator.operator_type = operator_type;
                        success = true;
                        operator.useTransaction(trx);
                        await operator.save();
                    }
                    else {
                        success = false;
                        await trx.rollback();
                        session.flash('notification', {
                            message: 'Something is wrong!!',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.operator.list');
                    }
                }
                else if (opCode && opName) {
                    if (opName.operator_name === operator.operator_name && opCode.operator_code === operator.operator_code) {
                        operator.operator_type = operator_type;
                        success = true;
                        operator.useTransaction(trx);
                        await operator.save();
                    }
                    else {
                        success = false;
                        await trx.rollback();
                        session.flash('notification', {
                            message: 'Something is wrong!!',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.operator.list');
                    }
                }
                else {
                    success = false;
                    await trx.rollback();
                    session.flash('notification', {
                        message: 'Something is wrong!!',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.operator.list');
                }
                if (success === true) {
                    const commissionSlabs = await CommissionSlab.query()
                        .where('operator_id', operator.id)
                        .select(['id', 'operator_code']);
                    const l = commissionSlabs.length;
                    if (l > 0) {
                        for (let i = 0; i < l; i++) {
                            commissionSlabs[i].operator_code = operator.operator_code;
                            commissionSlabs[i].useTransaction(trx);
                            await commissionSlabs[i].save();
                        }
                    }
                }
                await trx.commit();
                session.flash('notification', {
                    message: 'Operator modified',
                    type: 'success'
                });
                return response.redirect().toRoute('admin.operator.list');
            }
            else {
                await trx.rollback();
                session.flash('notification', {
                    message: 'Something is wrong!!',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.operator.list');
            }
        }
        catch (error) {
            await trx.rollback();
            session.flash('notification', {
                message: 'Operator do not exists',
                type: 'error'
            });
            response.redirect().toRoute('admin.operator.form');
        }
    }
    async addRechargeApi({ request, response, session }) {
        const reqData = request.only(['op', 'rec']);
        const op = reqData.op;
        const rec = reqData.rec;
        try {
            if (!op || !rec) {
                session.flash('notification', {
                    message: 'Insufficient data provided',
                    type: 'error'
                });
                return response.redirect().back();
            }
            const operator = await Operator.query().where('id', op).select(['id', 'recharge_api']).first();
            const recApi = await RechargeApi.query().where('id', rec).select(['id']).first();
            if (operator && recApi) {
                operator.recharge_api = recApi.id;
                await operator.save();
                session.flash('notification', {
                    message: 'API added successfully',
                    type: 'success'
                });
                return response.redirect().back();
            }
            session.flash('notification', {
                message: 'Requested data not found.',
                type: 'error'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            console.log(error.message);
            return response.redirect().back();
        }
    }
}
//# sourceMappingURL=operators_controller.js.map