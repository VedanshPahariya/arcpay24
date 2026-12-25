import db from '@adonisjs/lucid/services/db';
import { RANGES, dateLimits, getBiData, readRange } from '../helper/biHelper.js';

const operators = () => db.from('operators').select('id', 'operator_name as name').orderBy('operator_name');

export default class BiDashboardsController {
    // ── Admin (route group: role Admin) ──────────────────────────────────────
    async adminPage({ view }) {
        return view.render('pages/admin/bi_dashboard', {
            title: 'BI Dashboard', ranges: RANGES, limits: dateLimits(), operators: await operators(),
            apis: await db.from('recharge_apis').select('id', 'name').orderBy('name'),
            users: await db.from('users').where('role', 'Api').select('id', 'name', 'outlet').orderBy('name'),
        });
    }
    async adminData({ request, response }) {
        return this.send(response, request.qs(), { filters: request.only(['operator', 'api', 'user']) });
    }
    // ── Client (route group: role Api): always and only the signed-in user's own data ──
    async userPage({ view }) {
        return view.render('pages/apis/bi_dashboard', {
            title: 'BI Dashboard', ranges: RANGES, limits: dateLimits(), operators: await operators(),
        });
    }
    async userData({ auth, request, response }) {
        return this.send(response, request.qs(), { userId: auth.getUserOrFail().id, filters: request.only(['operator']) });
    }

    async send(response, { range, from, to }, options) {
        const dates = readRange({ range, from, to });
        if (dates.error) return response.status(422).json({ error: dates.error });
        response.header('Cache-Control', 'no-store');
        return response.json(await getBiData({ ...dates, ...options }));
    }
}
