import { roles, transcation_rule_choices, user_api_switch_choices } from "../enums/enums.js";
import SlabMaster from "#models/slab_master";
import { createUserValidator } from "#validators/user";
import User from "#models/user";
import Wallet from "#models/wallet";
import KYC from "#models/kyc";
import { generatePassword } from "../helper/handlePassword.js";
import BankMaster from "#models/bank_master";
import locks from '@adonisjs/lock/services/main';
import db from "@adonisjs/lucid/services/db";
import UserApiSwitch from "#models/user_api_switch";
import WalletTransfer from "#models/wallet_transfer";
import { sendSingleMsg } from "../helper/handleSMS.js";
export default class UsersController {
    async getCreateUser({ view }) {
        const slabs = await SlabMaster.all();
        return view.render('pages/admin/add_users', {
            title: "Create User",
            roles: roles,
            slab: slabs
        });
    }
    async createUser({ request, response, session }) {
        const trx = await db.transaction();
        try {
            const reqData = request.only(["name", "phone", "email", "pincode", "outlet", "gstnumber", "role", "slab"]);
            const parsedInput = await createUserValidator.validate(reqData);
            const name = parsedInput.name;
            const phone = parsedInput.phone;
            const email = parsedInput.email;
            const pincode = parsedInput.pincode;
            const outlet = parsedInput.outlet;
            let check;
            check = await User.findBy('phone', phone);
            if (check) {
                session.flash('notification', {
                    message: 'Duplicate phone input found',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.form');
            }
            if (email) {
                check = await User.findBy('email', email);
                if (check) {
                    session.flash('notification', {
                        message: 'Duplicate email input found',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.user.form');
                }
            }
            check = await User.findBy('outlet', outlet);
            if (check) {
                session.flash('notification', {
                    message: 'Duplicate outlet input found',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.form');
            }
            const gstNumber = parsedInput.gstnumber ?? parsedInput.gstnumber;
            const role = parsedInput.role;
            const slabId = parsedInput.slab;
            const password = await generatePassword(8, "password");
            const pin = await generatePassword(6, "pin");
            let user;
            if (gstNumber) {
                user = await User.findBy('gstnumber', gstNumber);
                if (user) {
                    session.flash('notification', {
                        message: 'Wrong gst input, seems duplicate',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.user.form');
                }
            }
            let slabMaster = await SlabMaster.find(slabId);
            if (!slabMaster) {
                session.flash('notification', {
                    message: 'Wrong slab input',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.form');
            }
            user = await User.create({
                name: name,
                phone: phone.toString(),
                email: email,
                pincode: pincode.toString(),
                outlet: outlet,
                gstnumber: gstNumber ? gstNumber : null,
                role: role,
                password: password,
                pin: pin
            });
            user.related('slab').associate(slabMaster);
            user.useTransaction(trx);
            await user.save();
            const wallet = await Wallet.create({
                balance: 0,
                capping: 0
            });
            await wallet.related('user').associate(user);
            wallet.useTransaction(trx);
            await wallet.save();
            const kyc = await KYC.create({
                aadhar_verified: false,
                pan_verified: false,
                gst_verified: false
            });
            await kyc.related('user').associate(user);
            kyc.useTransaction(trx);
            await kyc.save();
            const userApiSwitch = await UserApiSwitch.create({
                transcation_rules: transcation_rule_choices[0],
                user_api_switch_choices: user_api_switch_choices[0],
                min_range: 1,
                max_range: 100000
            });
            await userApiSwitch.related('user').associate(user);
            userApiSwitch.useTransaction(trx);
            await userApiSwitch.save();
            if (user.role === roles[0]) {
                const token = await User.accessTokens.create(user);
                user.api_token = token.hash;
                user.useTransaction(trx);
                await user.save();
            }
            await trx.commit();
            setImmediate(async () => {
                await sendSingleMsg(user.phone, `Dear ${user.name}, Welcome in Zappio Digital. Your number is ${user.phone}, password is ${user.password} and pin is ${user.pin}. You can login in -- https://zappiodigital.com/`);
            });
            return response.redirect().toRoute('admin.user.list');
        }
        catch (error) {
            console.log(error.message);
            console.log(error);
            session.flash('notification', {
                message: error.messages,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.form');
        }
    }
    async getUserList({ request, view, session, response }) {
        try {
            const reqData = request.only(['limit', 'page', 'kyc', 'status', 'search', 'searchQuery']);
            const limit = reqData.limit ? Number(reqData.limit) : 10;
            const page = reqData.page ? Number(reqData.page) : 1;
            const kyc = reqData.kyc ? reqData.kyc : "all";
            const status = reqData.status ? reqData.status : 'all';
            const search = reqData.search ? reqData.search : 'search';
            const searchQuery = reqData.searchQuery ? reqData.searchQuery : '';
            const query = User.query()
                .whereNot('role', 'Admin')
                .select(['id', 'name', 'phone', 'email', 'pincode', 'outlet', 'gstnumber', 'kyc_status', 'slab_id', 'password', 'pin', 'is_Active']);
            if (status !== "all") {
                if (status === "active") {
                    query.where('is_Active', true);
                }
                else if (status === "in active") {
                    query.where('is_Active', false);
                }
            }
            if (kyc !== "all") {
                if (kyc === "not verified") {
                    query.where('kyc_status', "not verified");
                }
                else if (kyc === "verified") {
                    query.where('kyc_status', "verified");
                }
                else if (kyc === "pending") {
                    query.where('kyc_status', "pending");
                }
                else if (kyc === "rejected") {
                    query.where('kyc_status', "rejected");
                }
            }
            if (search !== "search") {
                if (search === "name") {
                    query.where('name', 'like', `%${searchQuery}%`);
                }
                else if (search === "phone") {
                    query.where('phone', 'like', `%${searchQuery}%`);
                }
                else if (search === "outlet") {
                    query.where('outlet', 'like', `%${searchQuery}%`);
                }
            }
            query.preload('slab', (slabQuery) => {
                slabQuery.select('package_name');
            })
                .preload('wallet', (walletQuery) => {
                walletQuery.select('id', 'balance', 'capping');
            });
            const res = await query.paginate(page, limit);
            let previous = page;
            if (page > 1) {
                previous = page - 1;
            }
            let next = page;
            if ((res.total - (page * limit)) > 0) {
                next += 1;
            }
            return view.render('pages/admin/user_table', {
                title: 'User table',
                data: res,
                previous,
                next
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async getWalletTransferReport({ request, view, session, response }) {
        try {
            const reqData = request.only(['uid', 'wid', 'limit', 'page']);
            const uid = reqData.uid;
            const wid = reqData.wid;
            const limit = reqData.limit ? reqData.limit : 10;
            const page = reqData.page ? reqData.page : 1;
            if (!uid || !wid) {
                session.flash('notification', {
                    message: 'Wrong query parametrs passed.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const user = await User.query()
                .where('id', uid)
                .select(['name', 'outlet'])
                .first();
            if (user) {
                const walletTransfer = await WalletTransfer.query()
                    .where('wallet_id', wid)
                    .select(['amount', 'closing_amount', 'transcation_type', 'transcation_status', 'transcation_initiator', 'utr', 'remark', 'createdAt'])
                    .paginate(page, limit);
                if (walletTransfer) {
                    return view.render('pages/admin/create_wallet_transfer', {
                        title: "Wallet Transfer",
                        data: walletTransfer,
                        user: user
                    });
                }
            }
            session.flash('notification', {
                message: 'Something went wrong!!',
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async modifyWallet({ request, response, session, auth }) {
        try {
            const { id, balance, balAction, capAction, capping, pin, utr, remark } = request.only(['id', 'balance', 'balAction', 'capAction', 'capping', 'pin', 'utr', 'remark']);
            const user = auth.getUserOrFail();
            const adminPin = user.pin;
            if (adminPin !== pin) {
                session.flash('notification', {
                    message: 'Wrong pin',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            if (balAction === "noAction" && capAction === "noAction") {
                return response.redirect().toRoute('admin.user.list');
            }
            if (balance <= 0 && capping <= 0) {
                session.flash('notification', {
                    message: 'Wrong input provided',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const lock = locks.createLock(`order.processing.${id}`);
            await lock.acquire();
            const wallet = await Wallet.query()
                .where('id', id)
                .preload('user', u => u.select('name', 'phone'))
                .first();
            if (!wallet) {
                session.flash('notification', {
                    message: 'Wallet not found',
                    type: 'error'
                });
                await lock.release();
                return response.redirect().toRoute('admin.user.list');
            }
            const walletBalance = Number(wallet.balance);
            const walletCapping = Number(wallet.capping);
            let status = 'Failed';
            try {
                if (balAction === 'add') {
                    wallet.balance = walletBalance + Number(balance);
                    status = 'Success';
                }
                else if (balAction === 'withdraw') {
                    if (wallet.balance >= Number(balance)) {
                        wallet.balance = walletBalance - Number(balance);
                        status = 'Success';
                    }
                    else {
                        session.flash('notification', {
                            message: 'Withdrawn value cannot be greater than wallet balance',
                            type: 'error'
                        });
                        await lock.release();
                        return response.redirect().toRoute('admin.user.list');
                    }
                }
                if (capAction === 'add') {
                    wallet.capping = walletCapping + Number(capping);
                }
                else if (capAction === 'withdraw') {
                    if (wallet.capping >= Number(capping)) {
                        wallet.capping = walletCapping - Number(capping);
                    }
                    else {
                        session.flash('notification', {
                            message: 'Withdrawn value cannot be greater than wallet capping',
                            type: 'error'
                        });
                        await lock.release();
                        return response.redirect().toRoute('admin.user.list');
                    }
                }
                await wallet.save();
                if (balAction === 'add' || balAction === 'withdraw') {
                    const walletTransfer = await WalletTransfer.create({
                        wallet_id: wallet.id,
                        amount: balance,
                        closing_amount: wallet.balance.toString(),
                        transcation_type: balAction,
                        transcation_status: status,
                        transcation_initiator: "Direct transfer",
                        utr: utr,
                        remark: remark
                    });
                    await walletTransfer.save();
                }
                session.flash('notification', {
                    message: 'Change successfully!!',
                    type: 'success'
                });
            }
            catch (error) {
                console.log(error.message);
                session.flash('notification', {
                    message: error.message,
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            finally {
                await lock.release();
            }
            const msg = `Dear User ${wallet.user.name}, your current wallet balance is ${wallet.balance}`;
            setImmediate(async () => {
                await sendSingleMsg(wallet.user.phone, msg);
            });
            return response.redirect().toRoute('admin.user.list');
        }
        catch (error) {
            console.log(error.message);
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async modifyPassword({ request, response, auth, session }) {
        const { id, passAction, password, pinAction, pin, upin } = request.only(['id', 'passAction', 'password', 'pinAction', 'pin', 'upin']);
        const adminUser = auth.getUserOrFail();
        const adminPin = adminUser.pin;
        if (adminPin !== upin) {
            session.flash('notification', {
                message: 'Wrong pin',
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
        if (passAction === "noAction" && pinAction === "noAction") {
            return response.redirect().toRoute('admin.user.list');
        }
        const user = await User.find(id);
        if (user) {
            if (passAction === "change") {
                if (password.length < 6 || password.length > 16) {
                    session.flash('notification', {
                        message: 'Wrong inputs',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.user.list');
                }
                else {
                    user.password = password;
                }
            }
            if (pinAction === "change") {
                if (pin.length !== 6) {
                    session.flash('notification', {
                        message: 'Wrong inputs',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.user.list');
                }
                else {
                    user.pin = pin;
                }
            }
            const msg = `Dear User ${user.name}, Your password is ${user.password} & your pin is ${user.pin}`;
            setImmediate(async () => {
                await sendSingleMsg(user.phone, msg);
            });
            await user.save();
        }
        session.flash('notification', {
            message: 'User modified',
            type: 'success'
        });
        return response.redirect().toRoute('admin.user.list');
    }
    async editUser({ request, response, session, auth }) {
        const { id, name, phone, email, pincode, outlet, gstnumber, status, pin } = request.only(['id', 'name', 'phone', 'email', 'pincode', 'outlet', 'gstnumber', 'status', 'pin']);
        try {
            const admin = auth.getUserOrFail();
            const adminPin = admin.pin;
            if (adminPin !== pin) {
                session.flash('notification', {
                    message: 'Invalid pin',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const user = await User.find(id);
            if (!user) {
                session.flash('notification', {
                    message: 'Invalid arguments',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            let userCheck;
            if (phone) {
                if (user.phone !== phone) {
                    userCheck = await User.findBy('phone', phone);
                    if (userCheck) {
                        session.flash('notification', {
                            message: 'Invalid arguments',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.user.list');
                    }
                    else {
                        user.phone = phone;
                    }
                }
                else {
                    user.phone = phone;
                }
            }
            userCheck = null;
            if (email) {
                if (user.email !== email) {
                    userCheck = await User.findBy('email', email);
                    if (userCheck) {
                        session.flash('notification', {
                            message: 'Invalid arguments',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.user.list');
                    }
                    else {
                        user.email = email;
                    }
                }
                else {
                    user.email = email;
                }
            }
            userCheck = null;
            if (outlet) {
                if (user.outlet !== outlet) {
                    userCheck = await User.findBy('outlet', outlet);
                    if (userCheck) {
                        session.flash('notification', {
                            message: 'Invalid arguments',
                            type: 'error'
                        });
                        return response.redirect().toRoute('admin.user.list');
                    }
                    else {
                        user.outlet = outlet;
                    }
                }
                else {
                    user.outlet = outlet;
                }
            }
            user.name = name;
            user.pincode = pincode;
            user.is_Active = status === "true" ? true : false;
            if (gstnumber) {
                user.gstnumber = gstnumber;
            }
            await user.save();
            session.flash('notification', {
                message: 'User modified',
                type: 'success'
            });
            const msg = `Dear ${user.name}, your details have been modified. Please login in -- https://zappiodigital.com/ `;
            setImmediate(async () => {
                await sendSingleMsg(user.phone, msg);
            });
            return response.redirect().toRoute('admin.user.list');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async getBank({ request, response, session, view }) {
        try {
            const reqData = request.only(['id']);
            const reqId = reqData.id;
            const user = await User.query()
                .where('id', reqId)
                .whereNot('role', 'Admin')
                .select(['id', 'name'])
                .preload('bank_lists')
                .first();
            if (user) {
                const bankLists = await BankMaster.query()
                    .select(['id', 'bank_name', 'branch_name', 'account_holder_name']);
                return view.render('pages/admin/add_banks_to_user', {
                    title: 'User to banks',
                    user: user,
                    lists: bankLists
                });
            }
            else {
                session.flash('notification', {
                    message: 'Wrong input provided',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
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
    async addBankToUser({ request, response, session }) {
        try {
            const { user, bank } = request.all();
            const getUser = await User.query()
                .where('id', user)
                .whereNot('role', 'Admin')
                .first();
            if (bank.length <= 0) {
                session.flash('notification', {
                    message: 'None selected, at least select one!!',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            if (getUser) {
                await getUser.related('bank_lists').attach(bank);
                session.flash('notification', {
                    message: 'Bank added successfully!!',
                    type: 'success'
                });
                return response.redirect().toRoute('admin.user.list');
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
    async removeBankToUser({ request, response, session }) {
        try {
            const { user, bank } = request.all();
            const getUser = await User.find(user);
            if (getUser) {
                await getUser.related('bank_lists').detach(bank);
                session.flash('notification', {
                    message: 'Bank removed successfully!!',
                    type: 'success'
                });
                return response.redirect().toRoute('admin.user.list');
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
    async modifyApiToken({ request, response }) {
        const uid = request.input('id');
        const user = await User.find(uid);
        if (user) {
            await db
                .from('auth_access_tokens')
                .where('tokenable_id', user.id)
                .delete();
            await User.accessTokens.create(user);
            const token = await db
                .from('auth_access_tokens')
                .where('tokenable_id', user.id)
                .select('hash');
            return response.json({
                user: user,
                hash: token
            });
        }
    }
    async handleUserKYC({ request, view, session, response }) {
        try {
            const userId = request.input('reqId');
            const user = await User.query()
                .where('id', userId)
                .select(['id', 'name', 'kyc_status'])
                .preload('kyc', (k) => {
                k.select(['id', 'aadhar_verified', 'pan_verified', 'gst_verified', 'kyc_status']);
            })
                .first();
            return view.render('pages/admin/show_kyc_info_to_admin', {
                title: "Show KYC",
                data: user
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async changeUserKYCStatus({ request, response, session }) {
        try {
            const reqData = request.only(['reqId', 'index', 'aadhar', 'pan', 'gst', 'status']);
            const id = reqData.reqId;
            const uid = reqData.index;
            const aadhar = reqData.aadhar;
            const pan = reqData.pan;
            const gst = reqData.gst;
            const status = reqData.status;
            if (!id || !uid || !aadhar || !pan || !gst || !status) {
                session.flash('notification', {
                    message: 'Insufficient data provided.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const kyc = await KYC.query().where('id', id)
                .select(['id', 'aadhar_verified', 'pan_verified', 'gst_verified', 'kyc_status'])
                .first();
            const user = await User.query().where('id', uid)
                .select(['id', 'name', 'kyc_status', 'phone'])
                .first();
            const trx = await db.transaction();
            if (kyc && user) {
                kyc.aadhar_verified = aadhar === "true" ? true : false;
                kyc.pan_verified = pan === "true" ? true : false;
                kyc.gst_verified = gst === "true" ? true : false;
                kyc.kyc_status = status;
                kyc.useTransaction(trx);
                await kyc.save();
                user.kyc_status = status;
                user.useTransaction(trx);
                await user.save();
                await trx.commit();
                session.flash('notification', {
                    message: 'KYC status changed',
                    type: 'success'
                });
                const msg = `Dear user ${user.name}, your current kyc status is ${user.kyc_status}`;
                setImmediate(async () => {
                    await sendSingleMsg(user.phone, msg);
                });
                return response.redirect().toRoute('admin.user.list');
            }
            await trx.rollback();
            session.flash('notification', {
                message: 'Something went wrong',
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.user.list');
        }
    }
    async showImagesToAdmin({ request, response, session }) {
        try {
            const reqData = request.only(['reqId', 'data']);
            const id = reqData.reqId;
            const data = reqData.data;
            if (!id || !data) {
                session.flash('notification', {
                    message: 'Insufficient data provided.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const query = KYC.query().where('id', id);
            if (data === "aadhar") {
                query.select(['aadhar', 'aadhar_type']);
            }
            else if (data === "pan") {
                query.select(['pan', 'pan_type']);
            }
            else if (data === "gst") {
                query.select(['gst', 'gst_type']);
            }
            else {
                session.flash('notification', {
                    message: 'Wrong data provided.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.user.list');
            }
            const res = await query.first();
            let img;
            let info;
            if (res) {
                if (data === "aadhar") {
                    img = res.aadhar?.toString('base64');
                    info = res.aadhar_type;
                }
                else if (data === "pan") {
                    img = res.pan?.toString('base64');
                    info = res.pan_type;
                }
                else if (data === "gst") {
                    img = res.gst?.toString('base64');
                    info = res.gst_type;
                }
            }
            return response.json({ img, info });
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
//# sourceMappingURL=users_controller.js.map