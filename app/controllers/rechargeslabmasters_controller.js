import CommissionSlab from '#models/commission_slab';
import Operator from '#models/operator';
import SlabMaster from '#models/slab_master';
import User from '#models/user';
import db from '@adonisjs/lucid/services/db';
export default class RechargeslabmastersController {
    async getCreate({ view }) {
        return view.render('pages/admin/add_recharge_slab_master', {
            title: 'Add recharge slab'
        });
    }
    async postCreate({ request, response, session }) {
        const trx = await db.transaction();
        try {
            const reqData = request.only(['package_name']);
            if (reqData) {
                const packageName = reqData.package_name;
                let slabMaster = await SlabMaster.findBy('package_name', packageName);
                if (!slabMaster) {
                    slabMaster = await SlabMaster.create({
                        package_name: packageName
                    });
                    slabMaster.useTransaction(trx);
                    const slab = await slabMaster.save();
                    const operator = await Operator.all();
                    operator.forEach(async function (val) {
                        const commSlab = await CommissionSlab.create({
                            operator_id: val.id,
                            slab_master_id: slab.id,
                            operator_type: val.operator_type,
                            operator_code: val.operator_code,
                            operator_name: val.operator_name,
                            commission: 0,
                            surcharge: 0
                        });
                        commSlab.useTransaction(trx);
                        await commSlab.save();
                    });
                    await trx.commit();
                    return response.redirect().toRoute('admin.slabmaster.list');
                }
                else {
                    await trx.rollback();
                    session.flash('notification', {
                        message: 'requested input did not found',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.slabmaster.form');
                }
            }
            else {
                await trx.rollback();
                session.flash('notification', {
                    message: 'package with this name already exists',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.slabmaster.form');
            }
        }
        catch (error) {
            await trx.rollback();
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.slabmaster.form');
        }
    }
    async getList({ request, view, session, response }) {
        const { reqId } = request.only(['reqId']);
        const slabs = await SlabMaster.query();
        if (slabs.length === 0) {
            session.flash('notification', {
                message: 'Slab not found!!',
                type: 'error'
            });
            return response.redirect().toRoute('admin.slabmaster.form');
        }
        const id = reqId ? reqId : slabs[0].id;
        const commissionSlabs = await CommissionSlab.query()
            .where('slab_master_id', id)
            .orderBy('operator_name');
        return view.render('pages/admin/operator_slab_commission_table', {
            title: "Slab Master Table",
            slabs: slabs,
            cs: commissionSlabs,
            selectedValue: reqId
        });
    }
    async getSlab({ request, session, response }) {
        const reqData = request.only(['id']);
        const slabMasterId = reqData.id;
        const slabMaster = await SlabMaster.query().where('id', slabMasterId).preload('commissionSlabs');
        if (slabMaster) {
            return response.json(slabMaster);
        }
        else {
            session.flash('notification', {
                message: 'Something is wrong!!',
                type: 'error'
            });
            return response.redirect().toRoute('admin.slabmaster.list');
        }
    }
    async commissionSlabForm({ view }) {
        const operators = await Operator.query().select('operator_name');
        return view.render('pages/admin/add_commission_slab', {
            title: "Add Commsion Slab",
            operators: operators
        });
    }
    async addCommissionSlab({ request, response, session }) {
        try {
            const { index, commission, surcharge, reqIndex } = request.only(['index', 'commission', 'surcharge', 'reqIndex']);
            let slab = await CommissionSlab.find(index);
            if (slab) {
                slab.commission = commission;
                slab.surcharge = surcharge;
                await slab.save();
                session.flash('notification', {
                    message: 'Slab modified.',
                    type: 'success'
                });
                return response.redirect().withQs({ reqId: reqIndex }).toRoute('admin.slabmaster.list');
            }
            else {
                session.flash('notification', {
                    message: 'Wrong input!!',
                    type: 'error'
                });
                return response.redirect().withQs({ reqId: reqIndex }).toRoute('admin.slabmaster.list');
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.slabmaster.list');
        }
        ;
    }
    async commissionSlabApiUserWise({ request, auth, response, view, session }) {
        try {
            const user = auth.getUserOrFail();
            const reqData = request.only(['operator']);
            const operator = reqData.operator;
            if (user) {
                const slab = await User.query()
                    .where('id', user.id)
                    .whereNot('role', 'Admin')
                    .select(['id', 'slab_id'])
                    .preload('slab', (slabQuery) => {
                    slabQuery
                        .select(['id'])
                        .preload('commissionSlabs', (commissionSlabQuery) => {
                        if (operator === "Prepaid") {
                            commissionSlabQuery
                                .where('operator_type', 'Prepaid');
                        }
                        else if (operator === "DTH") {
                            commissionSlabQuery
                                .where('operator_type', "DTH");
                        }
                        else if (operator === "Postpaid") {
                            commissionSlabQuery
                                .where('operator_type', "Postpaid");
                        }
                        commissionSlabQuery
                            .select(['operator_type', 'operator_code', 'operator_name', 'commission', 'surcharge']);
                    }).first();
                }).first();
                return view.render('pages/apis/user_commission_slab', {
                    title: "Commission Slab",
                    data: slab?.slab.commissionSlabs
                });
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.bank');
        }
    }
}
//# sourceMappingURL=rechargeslabmasters_controller.js.map