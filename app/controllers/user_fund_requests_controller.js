import BankMaster from "#models/bank_master";
import FundRequest from "#models/fund_request";
import User from "#models/user";
import { Fund_request_options } from "../enums/enums.js";
import Wallet from "#models/wallet";
import WalletTransfer from "#models/wallet_transfer";
export default class UserFundRequestsController {
    async getFundRequest({ auth, request, response, view, session }) {
        try {
            const reqData = request.only(['paymentMethods']);
            const method = reqData.paymentMethods;
            const user = auth.getUserOrFail();
            let data;
            if (user) {
                const bankLists = User.query()
                    .where('id', user.id)
                    .select(['id']);
                if (method === "UPI") {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query
                            .where("upi", true)
                            .select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    })
                        .first();
                }
                else if (method === "IMPS") {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query
                            .where("imps", true)
                            .select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    }).first();
                }
                else if (method === "NEFT") {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query
                            .where("neft", true)
                            .select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    }).first();
                }
                else if (method === "RTGS") {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query
                            .where("rtgs", true)
                            .select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    }).first();
                }
                else if (method === "CDM") {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query
                            .where("cdm", true)
                            .select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    }).first();
                }
                else if (method === "Third Party Transfer") {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query
                            .where("third_party_transfer", true)
                            .select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    }).first();
                }
                else {
                    data = await bankLists
                        .preload('bank_lists', (query) => {
                        query.select(['id', 'bank_name', 'branch_name', 'account_holder_name', 'account_number', 'ifsc_code', 'remark']);
                    })
                        .first();
                }
                return view.render('pages/apis/bank_and_fundrequest', {
                    title: "Bank & funds",
                    data: data
                });
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.dashboard');
        }
    }
    async getAddFundRequestForm({ auth, view, response, session, params }) {
        try {
            const id = params.id;
            const user = auth.getUserOrFail();
            const bank = await User.query()
                .where('id', user.id)
                .select(['id'])
                .preload('bank_lists', (query) => {
                query
                    .where("bank_masters.id", id);
            }).first();
            return view.render('pages/apis/add_fund_request', {
                title: "Add fund request",
                bank: bank
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.bank.getAddFundRequestForm');
        }
    }
    async handleFundRequest({ auth, request, response, session }) {
        let bank;
        try {
            const reqData = request.only(['utr', 'amount', 'phone', 'name', 'method', 'bank']);
            const utr = reqData.utr;
            const amount = reqData.amount;
            const phone = reqData.phone;
            const name = reqData.name;
            const method = reqData.method;
            bank = reqData.bank;
            const user = auth.getUserOrFail();
            let fundRequest;
            if (user) {
                const checkBank = await user.related('bank_lists').pivotQuery().where('bank_id', bank);
                if (checkBank.length >= 0) {
                    const bankDetails = await BankMaster.find(bank);
                    if (bankDetails && Number(bankDetails[method]) === 1) {
                        let amountToTransfer = Number(amount);
                        if (method === "cdm") {
                            amountToTransfer = amountToTransfer - Number(bankDetails.cdm_charge);
                        }
                        else if (method === "third_party_transfer") {
                            amountToTransfer = amountToTransfer - Number(bankDetails.third_party_transfer_charge);
                        }
                        else if (method === "cash_deposit") {
                            amountToTransfer = amountToTransfer - Number(bankDetails.cash_deposite_charge);
                        }
                        fundRequest = await FundRequest.create({
                            user_id: user.id,
                            bank_id: bank,
                            outlet_name: user.outlet,
                            bank_name: bankDetails.bank_name,
                            payment_method: method,
                            utr: utr,
                            requested_amount: amount,
                            amount_to_transfer: amountToTransfer.toString(),
                            mobile_number_in_bank: phone,
                            name_in_account: name,
                            status: Fund_request_options[0]
                        });
                        await fundRequest.save();
                        session.flash('notification', {
                            message: 'Fund request submitted!!',
                            type: 'success'
                        });
                        return response.redirect().toRoute('api.bank.fundRequestList');
                    }
                    else {
                        session.flash('notification', {
                            message: 'Wrong payment methods!!',
                            type: 'error'
                        });
                        return response.redirect().toRoute('api.bank.addFundRequest', { id: bank });
                    }
                }
            }
            session.flash('notification', {
                message: 'Something went wrong!!',
                type: 'error'
            });
            return response.redirect().toRoute('api.bank.addFundRequest', { id: bank });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.bank.addFundRequest', { id: bank });
        }
    }
    async getFundRequestList({ auth, view, request, response, session }) {
        try {
            const reqData = request.only(['paymentMethods', 'status', 'page']);
            const methods = reqData.paymentMethods;
            const status = reqData.status;
            const page = reqData.page ? Number(reqData.page) : 1;
            const user = auth.getUserOrFail();
            let fundRequestList;
            if (user) {
                fundRequestList = FundRequest.query()
                    .where('user_id', user.id)
                    .orderBy('requested_at', 'desc');
                if (methods) {
                    if (methods === "UPI") {
                        fundRequestList.where('payment_method', "upi");
                    }
                    else if (methods === "IMPS") {
                        fundRequestList.where('payment_method', "imps");
                    }
                    else if (methods === "NEFT") {
                        fundRequestList.where('payment_method', "neft");
                    }
                    else if (methods === "RTGS") {
                        fundRequestList.where('payment_method', "rtgs");
                    }
                    else if (methods === "CDM") {
                        fundRequestList.where('payment_method', "cdm");
                    }
                    else if (methods === "Third Party Transfer") {
                        fundRequestList.where('payment_method', "third_party_transfer");
                    }
                }
                if (status) {
                    if (status === "Pending") {
                        fundRequestList.where('status', "Pending");
                    }
                    else if (status === "Approved") {
                        fundRequestList.where('status', "Approved");
                    }
                    else if (status === "Rejected") {
                        fundRequestList.where('status', "Rejected");
                    }
                }
                const results = await fundRequestList.paginate(page, 20);
                let previous = page;
                if (page > 1) {
                    previous = page - 1;
                }
                let next = page;
                if ((results.total - (page * 20)) > 0) {
                    next += 1;
                }
                return view.render('pages/apis/fund_request_list', {
                    title: "Fund request lists",
                    list: results,
                    previous,
                    next
                });
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.bank.fundRequest');
        }
    }
    async getWalletTransferList({ auth, view, request, response, session }) {
        try {
            const userId = auth.getUserOrFail().id;
            if (!userId) {
                session.flash('notification', {
                    message: 'User not found',
                    type: 'error'
                });
                return response.redirect().toRoute('login.get');
            }
            const reqData = request.only(['paymentMethods', 'status', 'page']);
            const page = reqData.page ? Number(reqData.page) : 1;
            const wallet = await Wallet.query().where('user_id', userId)
                .select(['id', 'balance']).first();
            let walletTransfer;
            let previous = page;
            let next = page;
            if (wallet) {
                walletTransfer = await WalletTransfer.query().where('wallet_id', wallet.id)
                    .select(['id', 'amount', 'closing_amount', 'transcation_type', 'transcation_status', 'transcation_initiator', 'utr', 'remark', 'updatedAt'])
                    .orderBy('updatedAt', 'desc')
                    .paginate(page, 20);
                if (page > 1) {
                    previous = page - 1;
                }
                if ((walletTransfer.total - (page * 20)) > 0) {
                    next += 1;
                }
            }
            return view.render('pages/apis/wallet_transfer_list', {
                title: "Wallet Transcations",
                list: walletTransfer,
                bal: wallet?.balance,
                previous,
                next
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.bank.fundRequest');
        }
    }
}
//# sourceMappingURL=user_fund_requests_controller.js.map