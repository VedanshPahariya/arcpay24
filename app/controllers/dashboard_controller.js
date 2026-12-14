import User from '#models/user';
import db from '@adonisjs/lucid/services/db';
import { sendManyMsgs } from '../helper/handleSMS.js';
import Recharge from '#models/recharge';
import Admin from '#models/admin';
import Wallet from '#models/wallet';
export default class DashboardController {
    async adminDashboardController({ view }) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayISO = today.toISOString();
        const now = new Date();
        const nowISO = now.toISOString();
        const pastSevenDays = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const users = await db.from('users').count('* as total').whereBetween('created_at', [pastSevenDays, now]);
        const operators = await db.from('operators').count('* as total');
        const apis = await db.from('recharge_apis').count('* as total');
        const banks = await db.from('bank_masters').count('* as total');
        const revenue = await db
            .from('recharges')
            .sum('amount as total')
            .whereBetween('created_at', [todayISO, nowISO]);
        const barChartData1 = await db
            .from('recharges')
            .select('status')
            .count('* as total')
            .whereBetween('created_at', [todayISO, nowISO])
            .groupBy('status');
        return view.render('pages/admin/dashboard', {
            title: "Dashboard",
            revenue: revenue[0].total === null ? 0 : revenue[0].total,
            users: users[0].total,
            op: operators[0].total,
            apiCounts: apis[0].total,
            bankCounts: banks[0].total,
            rs: barChartData1
        });
    }
    async userDashboardController({ auth, response, view }) {
        try {
            const user = auth.getUserOrFail();
            if (user) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const todayISO = today.toISOString();
                const now = new Date();
                const nowISO = now.toISOString();
                const pastSevenDays = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
                const revenue = await db
                    .from('recharges')
                    .sum('debited_amount as total')
                    .where('user_id', user.id)
                    .whereBetween('created_at', [todayISO, nowISO]);
                const revenueSeven = await db
                    .from('recharges')
                    .sum('debited_amount as total')
                    .where('user_id', user.id)
                    .whereBetween('created_at', [pastSevenDays, nowISO]);
                const totalRecharges = await db
                    .from('recharges')
                    .select('status')
                    .count('* as total')
                    .where('user_id', user.id)
                    .whereBetween('created_at', [todayISO, nowISO])
                    .groupBy('status');
                const totalRechargesSeven = await db
                    .from('recharges')
                    .count('* as total')
                    .where('user_id', user.id)
                    .whereBetween('created_at', [pastSevenDays, nowISO]);
                const walletBalance = await Wallet.findBy('user_id', user.id);
                const balance = walletBalance?.balance;
                return view.render('pages/apis/dashboard', {
                    title: "Dashboard",
                    revenue: revenue[0].total ? revenue[0].total : 0,
                    total: totalRecharges,
                    balance,
                    sevenR: revenueSeven[0].total ? revenueSeven[0].total : 0,
                    totalSeven: totalRechargesSeven[0],
                });
            }
            return response.redirect().back();
        }
        catch (error) {
            return response.redirect().back();
        }
    }
    async changeUserProfileForm({ view }) {
        return view.render('pages/admin/admin_profile_form', {
            title: "Admin Credentials",
        });
    }
    async changeUserProfile({ auth, request, response, session }) {
        try {
            const user = auth.getUserOrFail();
            const reqData = request.only(['phone', 'password', 'pin', 'oldPin']);
            if (!user) {
                session.flash('notification', {
                    message: 'Wrong user details..',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.dashboard');
            }
            const phone = reqData.phone;
            const password = reqData.password;
            const pin = reqData.pin;
            const userPin = reqData.oldPin;
            if (!phone && !password && !pin) {
                session.flash('notification', {
                    message: 'Insufficient input provided.',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.dashboard');
            }
            if (user.pin !== userPin) {
                session.flash('notification', {
                    message: 'Wrong pin entered',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.dashboard');
            }
            if (phone)
                user.phone = phone;
            if (password)
                user.password = password;
            if (pin)
                user.pin = pin;
            await user.save();
            session.flash('notification', {
                message: 'User details modified.',
                type: 'success'
            });
            return response.redirect().toRoute('admin.dashboard');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.dashboard');
        }
    }
    async getUserIpDetails({ request, view, response, session }) {
        try {
            const reqData = request.only(['page']);
            const page = reqData.page ? Number(reqData.page) : 1;
            const users = await User.query()
                .select(['name', 'ip', 'kyc_status', 'is_Active'])
                .paginate(page, 20);
            let previous = page;
            if (page > 1) {
                previous = page - 1;
            }
            let next = page;
            if ((users.total - page * 20) > 0) {
                next += 1;
            }
            return view.render('pages/admin/get_user_ip', {
                title: "Ip details",
                users: users,
                pre: previous,
                next: next
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.dashboard');
        }
    }
    async bulkSMSForm({ view }) {
        return view.render('pages/admin/send_bulk_sms', {
            title: "Bulk SMS"
        });
    }
    async sendBulkSMS({ request, response, session }) {
        const reqData = request.only(['numbers', 'msg']);
        const numbers = reqData.numbers[0];
        const msg = reqData.msg;
        const TO = numbers.split(',').map(num => parseInt(num.trim(), 10));
        await sendManyMsgs(TO, msg);
        session.flash('notification', {
            message: 'Message process initiated.',
            type: 'success'
        });
        return response.redirect().toRoute('admin.bulk-sms');
    }
    async sendLiveData({ view }) {
        const recharges = await Recharge.query()
            .select(['outlet_name', 'mobile_number', 'operator_name', 'status', 'amount', 'live_id', 'api_id', 'api_request_number', 'debited_amount', 'amount', 'response_time', 'createdAt'])
            .preload('recharge_api', r => r.select('name'))
            .orderBy('id', 'desc')
            .limit(50);
        return view.render('pages/admin/live_data', {
            title: "Live",
            recharges: recharges
        });
    }
    async sendLivePendingData({ view }) {
        const recharges = await Recharge.query()
            .where('status', 'Pending')
            .select(['outlet_name', 'mobile_number', 'operator_name', 'status', 'amount', 'live_id', 'api_id', 'api_request_number', 'response_time', 'createdAt'])
            .preload('recharge_api', r => r.select('name'))
            .orderBy('id', 'desc')
            .limit(50);
        return view.render('pages/admin/live_data', {
            title: "Pending",
            recharges: recharges
        });
    }
    async handleInfoForm({ view }) {
        return view.render('pages/admin/admin_info_form', {
            title: "General Info",
        });
    }
    async handleAdminInfo({ request, session, response, auth }) {
        try {
            const reqData = request.only(['phone', 'customer_care', 'gst', 'address', 'email', 'company_name', 'pincode', 'pin']);
            const phone = reqData.phone;
            const customer_care = reqData.customer_care;
            const gst = reqData.gst;
            const address = reqData.address;
            const email = reqData.email;
            const company = reqData.company_name;
            const pincode = reqData.pincode;
            const pin = reqData.pin;
            const user = auth.getUserOrFail()?.pin;
            if (!pin || user !== pin) {
                session.flash('notification', {
                    message: 'Wrong pin.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (phone && phone.length !== 10) {
                session.flash('notification', {
                    message: 'Wrong phone info.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (customer_care && customer_care.length !== 10) {
                session.flash('notification', {
                    message: 'Wrong customer care.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (pincode && pincode.length !== 6) {
                session.flash('notification', {
                    message: 'Wrong pincode info.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            let adminInfo = await Admin.query().first();
            if (!adminInfo) {
                adminInfo = await Admin.create({});
            }
            if (phone)
                adminInfo.phone = phone;
            if (customer_care)
                adminInfo.customer_care_number = customer_care;
            if (gst)
                adminInfo.gst = gst;
            if (address)
                adminInfo.address = address;
            if (email)
                adminInfo.email = email;
            if (company)
                adminInfo.company_name = company;
            if (pincode)
                adminInfo.pincode = pincode;
            await adminInfo.save();
            session.flash('notification', {
                message: 'details saved',
                type: 'success'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async handleMainPage({ view }) {
        const adminInfo = await Admin.query().first();
        let phone;
        let customerCare;
        let gst;
        let address;
        let email;
        let company;
        let pincode;
        if (adminInfo) {
            phone = adminInfo.phone;
            customerCare = adminInfo.customer_care_number;
            gst = adminInfo.gst;
            address = adminInfo.address;
            email = adminInfo.email;
            company = adminInfo.company_name;
            pincode = adminInfo.pincode;
        }
        return view.render('pages/main', {
            phone: phone ? phone : null,
            customerCare: customerCare ? customerCare : null,
            gst: gst ? gst : null,
            address: address ? address : null,
            email: email ? email : null,
            company: company ? company : null,
            pincode: pincode ? pincode : null
        });
    }
}
//# sourceMappingURL=dashboard_controller.js.map