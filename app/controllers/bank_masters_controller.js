import { BankList, Fund_request_options, Payment_methods, sms_status } from "../enums/enums.js";
import { bankValidator } from "#validators/bank_master";
import BankMaster from "#models/bank_master";
import FundRequest from "#models/fund_request";
import WalletTransfer from "#models/wallet_transfer";
import db from '@adonisjs/lucid/services/db';
import { pageInput, pagerFor, paginate } from '../helper/pagerHelper.js';
import Wallet from '#models/wallet';
import { round2 } from '../helper/rechargeHelper.js';
import { cleanText } from '../helper/textHelper.js';
import { UPI_ID_PATTERN, sendQr } from '../helper/upiHelper.js';

const wantsJson = (request) => String(request.header('accept') || '').includes('application/json');
const bankNames = [...new Set(BankList)];
const noSpaces = (value) => String(value ?? '').replace(/\s+/g, '') || null;

// Values of the add / edit form. A method that is not ticked is not sent, so it becomes false.
const cleanBankInput = (request) => {
    const input = request.all();
    const clean = {
        bank_name: cleanText(input.bank_name),
        branch_name: cleanText(input.branch_name),
        account_holder_name: cleanText(input.account_holder_name),
        account_number: noSpaces(input.account_number),
        ifsc_code: noSpaces(input.ifsc_code)?.toUpperCase() ?? null,
        upi_id: noSpaces(input.upi_id),
        remark: cleanText(input.remark),
    };
    for (const [method, { charge }] of Object.entries(Payment_methods)) {
        clean[method] = Boolean(input[method]);
        if (charge) clean[charge] = Number(input[charge] || 0);
    }
    return clean;
};
const FIELD_ERRORS = {
    account_number: 'Account number: use only letters, digits and -.',
    ifsc_code: 'IFSC code: use only letters and digits.',
    upi_id: 'This UPI ID is not valid. It looks like name@bank.',
};
const problemWith = (error) => {
    const first = error.code === 'E_VALIDATION_ERROR' ? error.messages?.[0] : null;
    return first ? FIELD_ERRORS[first.field] ?? first.message : 'The bank could not be saved. Please try again.';
};

export default class BankMastersController {
    async getBankForm({ view }) {
        return view.render('pages/admin/add_bank', { title: 'Add bank', names: bankNames, methods: Payment_methods, bank: {}, editing: false });
    }
    async getEditForm({ params, response, session, view }) {
        const bank = await BankMaster.find(params.id);
        if (!bank) {
            session.flash('notification', { message: 'Bank not found.', type: 'error' });
            return response.redirect().toRoute('admin.bank.list');
        }
        return view.render('pages/admin/add_bank', {
            title: `Edit ${bank.bank_name}`, methods: Payment_methods, bank: { ...bank.$attributes }, editing: true,
            names: bankNames.includes(bank.bank_name) ? bankNames : [bank.bank_name, ...bankNames],
        });
    }
    async createBank(ctx) {
        return this.saveBank(ctx, new BankMaster());
    }
    async modifyBank(ctx) {
        const bank = await BankMaster.find(Number(ctx.request.input('id')) || 0);
        if (!bank) {
            ctx.session.flash('notification', { message: 'Bank not found.', type: 'error' });
            return ctx.response.redirect().toRoute('admin.bank.list');
        }
        return this.saveBank(ctx, bank);
    }
    async saveBank({ request, response, session }, bank) {
        const again = (message) => {
            session.flashAll();
            session.flash('notification', { message, type: 'error' });
            return bank.$isPersisted
                ? response.redirect().toRoute('admin.bank.editForm', { id: bank.id })
                : response.redirect().toRoute('admin.bank.form');
        };
        try {
            const values = await bankValidator.validate(cleanBankInput(request));
            if (!bankNames.includes(values.bank_name) && values.bank_name !== bank.bank_name) return again('Choose a bank from the list.');
            if (!Object.keys(Payment_methods).some((method) => values[method])) return again('Turn on at least one way to pay.');
            if (values.upi && !values.upi_id) return again('Enter the UPI ID, or turn UPI off.');
            const same = await BankMaster.findBy('account_number', values.account_number);
            if (same && same.id !== bank.id) return again('A bank with this account number already exists.');
            await bank.merge(values).save();
            session.flash('notification', { message: `${bank.bank_name} saved.`, type: 'success' });
            return response.redirect().toRoute('admin.bank.list');
        }
        catch (error) {
            if (error.code !== 'E_VALIDATION_ERROR') console.error('[bank]', error.message);
            return again(problemWith(error));
        }
    }
    async getBankList({ view }) {
        const banks = await BankMaster.query().withCount('user_lists').orderBy('id');
        return view.render('pages/admin/bank_master_table', { title: 'Banks', banks, methods: Payment_methods });
    }
    // QR picture for the form: the admin can scan it and check the name before saving.
    async previewQr({ request, response }) {
        const upiId = noSpaces(request.input('upi'));
        if (!upiId || !UPI_ID_PATTERN.test(upiId)) return response.status(422).send('');
        return sendQr(response, { upiId, name: (cleanText(request.input('name')) || 'ArcPay24').slice(0, 100) });
    }
    async getFundRequests({ request, view }) {
        const { page, limit } = pageInput(request);
        const status = Fund_request_options.includes(request.input('status')) ? request.input('status') : null;
        const utr = cleanText(request.input('utr'));
        const query = FundRequest.query()
            .orderBy('requested_at', 'desc')
            .orderBy('id', 'desc')
            .preload('user', u => u.select(['id', 'name']));
        if (status) query.where('status', status);
        if (utr) query.where('utr', utr);
        const list = await paginate(query, page, limit);
        // The same UTR on another request that is waiting or approved: the admin sees a warning.
        const utrs = [...new Set(list.all().map((row) => row.utr))];
        const sameUtr = utrs.length
            ? await FundRequest.query().whereIn('utr', utrs).whereNot('status', 'Rejected').select(['id', 'utr', 'status'])
            : [];
        const waiting = await db.from('fund_requests').where('status', 'Pending').count('* as n').first();
        return view.render('pages/admin/fund_request_table', {
            title: 'Fund requests', list, pager: pagerFor(list, request), methods: Payment_methods, filter: { status, utr },
            waiting: Number(waiting.n),
            repeats: (row) => sameUtr.filter((other) => other.id !== row.id && other.utr.toLowerCase() === row.utr.toLowerCase()),
        });
    }
    async actionOnFundRequest({ request, response, auth, session }) {
        const done = (message, type = 'error') => {
            // The page saves with fetch() and refreshes only its table.
            if (wantsJson(request)) return response.status(type === 'error' ? 422 : 200).json({ ok: type !== 'error', message });
            session.flash('notification', { message, type });
            return response.redirect().toRoute('admin.bank.fund-request');
        };
        try {
            const { fid: fundId, remark, pin, status } = request.only(['fid', 'uid', 'remark', 'pin', 'status']);
            if (!fundId || !pin || !status) return done('Enter your PIN.');
            const user = auth.getUserOrFail();
            if (pin !== user.pin) return done('Wrong PIN.');
            if (!['Approved', 'Rejected'].includes(status)) return done('Choose approve or reject.');
            // The fund request and the wallet stay locked (FOR UPDATE) until everything is
            // saved: a recharge at the same moment waits, and two approvals of the same
            // request can't both add the money.
            const notice = await db.transaction(async (trx) => {
                const fundRequest = await FundRequest.query({ client: trx }).where('id', fundId).forUpdate().first();
                if (!fundRequest) {
                    return { message: 'Fund request not found.', type: 'error' };
                }
                if (fundRequest.status === "Approved") {
                    return { message: 'This fund request is already approved.', type: 'error' };
                }
                const wallet = await Wallet.query({ client: trx }).where('user_id', fundRequest.user_id).forUpdate().first();
                if (!wallet) {
                    return { message: 'Wallet not found', type: 'error' };
                }
                if (remark) {
                    fundRequest.remark = remark;
                }
                fundRequest.status = status;
                await fundRequest.save();
                if (status === "Approved") {
                    wallet.balance = round2(Number(wallet.balance) + Number(fundRequest.amount_to_transfer));
                    await wallet.save();
                }
                await WalletTransfer.create({
                    wallet_id: wallet.id,
                    amount: fundRequest.amount_to_transfer,
                    closing_amount: wallet.balance.toString(),
                    transcation_type: 'add',
                    transcation_status: status === "Approved" ? sms_status[0] : sms_status[1],
                    transcation_initiator: 'Fund Request',
                    utr: fundRequest.utr,
                    remark: fundRequest.remark
                }, { client: trx });
                return { message: status === "Approved" ? `Approved. ₹${round2(fundRequest.amount_to_transfer).toLocaleString('en-IN', { maximumFractionDigits: 2 })} added to the wallet.` : 'Rejected.', type: 'success' };
            });
            return done(notice.message, notice.type);
        }
        catch (error) {
            console.error('[fund request]', error.message);
            return done('Could not be saved. Please try again.');
        }
    }
}
//# sourceMappingURL=bank_masters_controller.js.map
