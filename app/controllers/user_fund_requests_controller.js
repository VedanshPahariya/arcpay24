import FundRequest from "#models/fund_request";
import User from "#models/user";
import { Fund_request_options, Payment_methods } from "../enums/enums.js";
import { round2 } from "../helper/rechargeHelper.js";
import { cleanText } from "../helper/textHelper.js";
import { readAmount, sendQr, upiLink } from "../helper/upiHelper.js";
import Wallet from "#models/wallet";
import WalletTransfer from "#models/wallet_transfer";
import { pageInput, pagerFor, paginate } from "../helper/pagerHelper.js";
export default class UserFundRequestsController {
    // Bank accounts this client may pay into (assigned by the admin).
    async getFundRequest({ auth, view }) {
        const user = await User.query().where('id', auth.getUserOrFail().id).select(['id'])
            .preload('bank_lists', (query) => query.orderBy('bank_masters.id')).firstOrFail();
        return view.render('pages/apis/bank_and_fundrequest', { title: 'Add money', banks: user.bank_lists, methods: Payment_methods });
    }
    async findBank(auth, id) {
        return auth.getUserOrFail().related('bank_lists').query().where('bank_masters.id', Number(id) || 0).first();
    }
    async getAddFundRequestForm({ auth, view, response, session, params }) {
        const bank = await this.findBank(auth, params.id);
        if (!bank) {
            session.flash('notification', { message: 'This bank account is not available for you.', type: 'error' });
            return response.redirect().toRoute('api.bank.fundRequest');
        }
        return view.render('pages/apis/add_fund_request', {
            title: 'Add money', bank,
            options: Object.entries(Payment_methods).filter(([method]) => Number(bank[method]) === 1)
                .map(([method, { name, charge }]) => ({ method, name, charge: charge ? Number(bank[charge]) : 0 })),
            payLink: bank.upi_id ? upiLink({ upiId: bank.upi_id, name: bank.account_holder_name }) : null,
        });
    }
    // QR picture of a bank's UPI ID. ?amount=500 puts the amount in it.
    async getQr({ auth, params, request, response }) {
        const bank = await this.findBank(auth, params.id);
        if (!bank || !bank.upi_id || Number(bank.upi) !== 1) return response.status(404).send('');
        return sendQr(response, { upiId: bank.upi_id, name: bank.account_holder_name, amount: readAmount(request.input('amount')) });
    }
    async handleFundRequest({ auth, request, response, session }) {
        const bankId = Number(request.input('bank')) || 0;
        const again = (message) => {
            session.flashAll();
            session.flash('notification', { message, type: 'error' });
            return response.redirect().toRoute('api.bank.addFundRequest', { id: bankId });
        };
        try {
            const user = auth.getUserOrFail();
            const bank = await this.findBank(auth, bankId);
            if (!bank) {
                session.flash('notification', { message: 'This bank account is not available for you.', type: 'error' });
                return response.redirect().toRoute('api.bank.fundRequest');
            }
            const method = String(request.input('method') ?? '');
            if (!Object.hasOwn(Payment_methods, method) || Number(bank[method]) !== 1) return again('Choose how you paid.');
            const amount = readAmount(request.input('amount'));
            if (!amount) return again('Enter the amount you paid, for example 500 or 500.50.');
            const { charge } = Payment_methods[method];
            const toWallet = round2(amount - (charge ? Number(bank[charge]) : 0));
            if (toWallet <= 0) return again(`The amount must be more than the charge of ₹${bank[charge]}.`);
            const utr = cleanText(request.input('utr'))?.slice(0, 255);
            const name = cleanText(request.input('name'))?.slice(0, 255);
            const phone = cleanText(request.input('phone'));
            if (!utr) return again('Enter the UTR of your payment.');
            if (!name) return again('Enter the name on the account you paid from.');
            if (!/^\d{10}$/.test(phone ?? '')) return again('Enter the 10 digit mobile number of the account you paid from.');
            await FundRequest.create({
                user_id: user.id,
                bank_id: bank.id,
                outlet_name: user.outlet,
                bank_name: bank.bank_name,
                payment_method: method,
                utr,
                requested_amount: String(amount),
                amount_to_transfer: String(toWallet),
                mobile_number_in_bank: phone,
                name_in_account: name,
                status: Fund_request_options[0]
            });
            session.flash('notification', { message: 'Request sent. The money is added to your wallet after it is checked.', type: 'success' });
            return response.redirect().toRoute('api.bank.fundRequestList');
        }
        catch (error) {
            console.error('[fund request]', error.message);
            return again('Your request could not be sent. Please try again.');
        }
    }
    async getFundRequestList({ auth, view, request }) {
        const { page, limit } = pageInput(request);
        const method = Object.hasOwn(Payment_methods, request.input('method', '')) ? request.input('method') : null;
        const status = Fund_request_options.includes(request.input('status')) ? request.input('status') : null;
        const query = FundRequest.query()
            .where('user_id', auth.getUserOrFail().id)
            .orderBy('requested_at', 'desc')
            .orderBy('id', 'desc');
        if (method) query.where('payment_method', method);
        if (status) query.where('status', status);
        const list = await paginate(query, page, limit);
        return view.render('pages/apis/fund_request_list', {
            title: 'Fund requests', list, pager: pagerFor(list, request), methods: Payment_methods, filter: { method, status },
        });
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
            const { page, limit } = pageInput(request, { size: 20 });
            const wallet = await Wallet.query().where('user_id', userId)
                .select(['id', 'balance']).first();
            // A user without a wallet gets an empty list.
            const walletTransfer = await paginate(WalletTransfer.query().where('wallet_id', wallet?.id ?? 0)
                .select(['id', 'amount', 'closing_amount', 'transcation_type', 'transcation_status', 'transcation_initiator', 'utr', 'remark', 'updatedAt'])
                .orderBy('updatedAt', 'desc')
                .orderBy('id', 'desc'), page, limit);
            return view.render('pages/apis/wallet_transfer_list', {
                title: "Wallet Transcations",
                list: walletTransfer,
                bal: wallet?.balance,
                pager: pagerFor(walletTransfer, request)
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