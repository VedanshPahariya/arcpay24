import locks from '@adonisjs/lock/services/main';
import { BankList, Fund_request_options, sms_status } from "../enums/enums.js";
import { addNewBank, modifyBank } from "#validators/bank_master";
import BankMaster from "#models/bank_master";
import FundRequest from "#models/fund_request";
import WalletTransfer from "#models/wallet_transfer";
import db from '@adonisjs/lucid/services/db';
import Wallet from '#models/wallet';
import { DateTime } from 'luxon';
export default class BankMastersController {
    async getBankForm({ view }) {
        return view.render('pages/admin/add_bank', {
            title: "Add bank",
            banks: BankList
        });
    }
    async createBank({ request, response, session }) {
        try {
            const reqData = request.all();
            const payload = await addNewBank.validate(reqData);
            let bank;
            if (payload) {
                const account_number = payload.account_number;
                bank = await BankMaster.findBy('account_number', account_number);
                if (bank) {
                    session.flash('notification', {
                        message: 'Bank with account number already exists',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.bank.form');
                }
                const upi = payload.upi;
                const imps = payload.imps;
                const neft = payload.neft;
                const rtgs = payload.rtgs;
                const third_party_transfer = payload.third_party_transfer;
                const cash_deposit = payload.cash_deposite;
                if (upi === false
                    &&
                        imps === false
                    &&
                        neft === false
                    &&
                        rtgs === false
                    &&
                        third_party_transfer === false
                    && cash_deposit === false) {
                    session.flash('notification', {
                        message: 'At least one method must be true',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.bank.form');
                }
                bank = await BankMaster.create({
                    bank_name: payload.name,
                    branch_name: payload.branch,
                    account_holder_name: payload.account_holder,
                    account_number: payload.account_number,
                    ifsc_code: payload.ifsc_code,
                    cdm_charge: payload.cdm_charge,
                    third_party_transfer_charge: payload.third_party_transfer_charge,
                    cash_deposite_charge: payload.cash_deposite_charge,
                    upi: upi,
                    imps: imps,
                    neft: neft,
                    rtgs: rtgs,
                    third_party_transfer: third_party_transfer,
                    cash_deposit: cash_deposit,
                    remark: payload.remark
                });
                await bank.save();
                return response.redirect().toRoute('admin.bank.list');
            }
            else {
                session.flash('notification', {
                    message: 'Wrong input!!',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.bank.form');
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.bank.form');
        }
    }
    async getBankList({ response, view }) {
        try {
            const banks = await BankMaster
                .query()
                .preload('user_lists');
            return view.render('pages/admin/bank_master_table', {
                title: 'Bank master table',
                banks: banks,
            });
        }
        catch (error) {
            return response.redirect().toRoute('dashboard');
        }
    }
    async modifyBank({ request, response, session }) {
        try {
            const reqData = request.all();
            const payload = await modifyBank.validate(reqData);
            const getBank = await BankMaster.find(payload.id);
            let account = payload.account_number;
            if (getBank) {
                if (getBank.account_number !== account) {
                    const checkBank = await BankMaster.findBy('account_number', account);
                    if (checkBank) {
                        session.flash('notification', {
                            message: 'Duplicate input found!!',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.bank.list');
                    }
                }
                getBank.bank_name = payload.name || getBank.bank_name;
                getBank.branch_name = payload.branch || getBank.branch_name;
                getBank.account_holder_name = payload.account_holder || getBank.account_holder_name;
                getBank.account_number = payload.account_number || getBank.account_number;
                getBank.ifsc_code = payload.ifsc_code || getBank.ifsc_code;
                getBank.cdm_charge = payload.cdm_charge || getBank.cdm_charge;
                getBank.third_party_transfer_charge = payload.third_party_transfer_charge || getBank.third_party_transfer_charge;
                getBank.cash_deposite_charge = payload.cash_deposite_charge || getBank.cash_deposite_charge;
                getBank.upi = payload.upi || getBank.upi;
                getBank.imps = payload.imps || getBank.imps;
                getBank.neft = payload.neft || getBank.neft;
                getBank.rtgs = payload.rtgs || getBank.rtgs;
                getBank.cdm = payload.cdm || getBank.cdm;
                getBank.third_party_transfer = payload.third_party_transfer || getBank.third_party_transfer;
                getBank.cash_deposit = payload.cash_deposite || getBank.cash_deposit;
                getBank.remark = payload.remark || getBank.remark;
                await getBank.save();
                session.flash('notification', {
                    message: 'Bank detail modified',
                    type: 'success'
                });
                return response.redirect().toRoute('admin.bank.list');
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.bank.list');
        }
    }
    async getFundRequests({ request, view, session, response }) {
        try {
            const reqData = request.only(['limit', 'page']);
            const limit = reqData.limit ? reqData.limit : 10;
            const page = reqData.page ? reqData.page : 1;
            const fundRequests = await FundRequest.query()
                .orderBy('requested_at', 'desc')
                .preload('user', u => u.select(['name']))
                .paginate(page, limit);
            return view.render('pages/admin/fund_request_table', {
                title: 'Fund request table',
                data: fundRequests,
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async actionOnFundRequest({ request, response, auth, session }) {
        try {
            const reqData = request.only(['fid', 'uid', 'remark', 'pin', 'status']);
            const fundId = reqData.fid;
            const userId = reqData.uid;
            const remark = reqData.remark;
            const pin = reqData.pin;
            const status = reqData.status;
            if (!fundId || !userId || !pin || !status) {
                session.flash('notification', {
                    message: 'Insufficient data!!',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.bank.fund-request');
            }
            const user = await auth.getUserOrFail();
            if (user && pin === user.pin) {
                const fundRequest = await FundRequest.find(fundId);
                if (fundRequest && Fund_request_options.includes(status)) {
                    if (remark) {
                        fundRequest.remark = remark;
                    }
                    fundRequest.status = status;
                    fundRequest.admin_response_at = DateTime.now();
                    const lockKey = `order.processing.${request.id}`;
                    const lock = locks.createLock(lockKey);
                    const trx = await db.transaction();
                    await lock.acquire();
                    try {
                        fundRequest.useTransaction(trx);
                        await fundRequest.save();
                        const wallet = await Wallet.query()
                            .where('user_id', userId)
                            .select(['id', 'balance'])
                            .first();
                        if (wallet) {
                            if (status === "Approved") {
                                const bal = Number(wallet.balance);
                                const transferrableAmount = Number(fundRequest.amount_to_transfer);
                                wallet.balance = bal + transferrableAmount;
                                wallet.useTransaction(trx);
                                await wallet.save();
                            }
                            const walletTransfer = new WalletTransfer();
                            walletTransfer.fill({
                                wallet_id: wallet.id,
                                amount: fundRequest.amount_to_transfer,
                                closing_amount: wallet.balance.toString(),
                                transcation_type: 'add',
                                transcation_status: status === "Approved" ? sms_status[0] : sms_status[1],
                                transcation_initiator: 'Fund Request',
                                utr: fundRequest.utr,
                                remark: fundRequest.remark
                            });
                            walletTransfer.useTransaction(trx);
                            await walletTransfer.save();
                            await trx.commit();
                            session.flash('notification', {
                                message: `Fund Request ${status}`,
                                type: 'success'
                            });
                            return response.redirect().back();
                        }
                        else {
                            session.flash('notification', {
                                message: 'Wallet not found',
                                type: 'error'
                            });
                            await trx.rollback();
                            return response.redirect().back();
                        }
                    }
                    catch (error) {
                        await trx.rollback();
                        session.flash('notification', {
                            message: error.message,
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.bank.fund-request');
                    }
                    finally {
                        await lock.release();
                    }
                }
            }
            session.flash('notification', {
                message: 'Invalid parameters passed',
                type: 'error'
            });
            return response.redirect().toRoute('admin.bank.fund-request');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
}
//# sourceMappingURL=bank_masters_controller.js.map