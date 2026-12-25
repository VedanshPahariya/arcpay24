import db from '@adonisjs/lucid/services/db';
import { DateTime } from 'luxon';
import { dayEnd, dayStart } from './dateHelper.js';
import { round2 } from './rechargeHelper.js';

// ─────────────────────────────────────────────────────────────────────────────
// Numbers for the BI dashboard (admin and client). All days are Indian days (IST).
//
// WHO SEES WHAT: getBiData({ userId }) limits every query to that client and leaves out all
// admin-only parts (APIs, other users). The client's controller always passes the signed-in
// user's id and never reads one from the request.
// ─────────────────────────────────────────────────────────────────────────────

const ZONE = 'Asia/Kolkata';
const MAX_MONTHS = 3;
const TOP_USERS = 15;
export const RANGES = {
    today: 'Today', yesterday: 'Yesterday', '7days': 'Last 7 days', week: 'This week', month: 'This month', custom: 'Custom',
};
export const DEFAULT_RANGE = '7days';

const iso = (day) => day.toISODate();
const today = () => DateTime.now().setZone(ZONE).startOf('day');
export const dateLimits = () => ({ min: iso(today().minus({ months: MAX_MONTHS })), max: iso(today()) });

// → { from, to, range } or { error }
export const readRange = ({ range = DEFAULT_RANGE, from, to }) => {
    const now = today();
    const result = (start, end) => ({ range, from: iso(start), to: iso(end) });
    if (range === 'today') return result(now, now);
    if (range === 'yesterday') return result(now.minus({ days: 1 }), now.minus({ days: 1 }));
    if (range === '7days') return result(now.minus({ days: 6 }), now);
    if (range === 'week') return result(now.startOf('week'), now); // Monday
    if (range === 'month') return result(now.startOf('month'), now);
    if (range !== 'custom') return { error: 'Unknown date range.' };
    const day = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? DateTime.fromISO(value, { zone: ZONE }) : null);
    const start = day(from);
    const end = day(to);
    if (!start?.isValid || !end?.isValid) return { error: 'Choose both dates.' };
    if (end < start) return { error: 'The end date is before the start date.' };
    if (end > now) return { error: 'The end date can not be in the future.' };
    if (start < now.minus({ months: MAX_MONTHS })) return { error: `You can go back ${MAX_MONTHS} months at most.` };
    return result(start, end);
};

const num = (value) => round2(Number(value ?? 0));
const whole = (value) => (/^\d{1,18}$/.test(String(value ?? '')) ? String(value) : null);

const emptyCounts = () => ({ success: 0, pending: 0, failed: 0, disputed: 0, refunded: 0, total: 0, amount: 0, debited: 0, commission: 0 });
const addRow = (sum, row) => {
    const status = String(row.status).toLowerCase();
    if (status in sum) sum[status] += Number(row.n);
    sum.total += Number(row.n);
    if (row.status === 'Success') {
        sum.amount = round2(sum.amount + num(row.amount));
        sum.debited = round2(sum.debited + num(row.debited));
        sum.commission = round2(sum.amount - sum.debited);
    }
    return sum;
};
// Success out of all finished recharges, in %. null when nothing is finished yet.
const successRate = (c) => {
    const finished = c.success + c.failed + c.refunded;
    return finished ? Math.round((c.success / finished) * 1000) / 10 : null;
};
const groupBy = (rows, key) => {
    const groups = new Map();
    for (const row of rows) {
        const id = row[key];
        if (!groups.has(id)) groups.set(id, { first: row, counts: emptyCounts() });
        addRow(groups.get(id).counts, row);
    }
    return [...groups.values()].map(({ first, counts }) => ({ ...counts, rate: successRate(counts), first }));
};

// Closing wallet balance of every day. It is worked out backwards from today's balance:
//   closing(yesterday) = closing(today) − money added today + money spent today
// A recharge that was refunded on a LATER day counts as spent on its own day and as money back
// on the day of the refund (the recharge row itself keeps only the end result, 0).
const getBalances = async ({ from, to, userId }) => {
    const since = dayStart(from);
    const mine = (query, column) => (userId ? query.where(column, userId) : query);
    const lateDebit = 'ROUND(r.amount - r.amount * r.commission / 100, 2)';
    const lateRefunds = () => mine(db.from('recharges as r').whereIn('r.status', ['Failed', 'Refunded']).where('r.debited_amount', 0)
        .whereRaw('DATE(r.updated_at) > DATE(r.created_at)'), 'r.user_id');
    const [wallet, spent, lateSpent, lateBack, moved] = await Promise.all([
        mine(db.from('wallets as w').join('users as u', 'u.id', 'w.user_id').where('u.role', 'Api'), 'w.user_id').sum('w.balance as total').first(),
        mine(db.from('recharges as r').where('r.created_at', '>=', since), 'r.user_id')
            .select(db.raw("DATE_FORMAT(r.created_at, '%Y-%m-%d') as day")).sum('r.debited_amount as total').groupBy('day'),
        lateRefunds().where('r.created_at', '>=', since)
            .select(db.raw("DATE_FORMAT(r.created_at, '%Y-%m-%d') as day"), db.raw(`SUM(${lateDebit}) as total`)).groupBy('day'),
        lateRefunds().where('r.updated_at', '>=', since)
            .select(db.raw("DATE_FORMAT(r.updated_at, '%Y-%m-%d') as day"), db.raw(`SUM(${lateDebit}) as total`)).groupBy('day'),
        mine(db.from('wallet_transfers as t').join('wallets as w', 'w.id', 't.wallet_id').join('users as u', 'u.id', 'w.user_id')
            .where('u.role', 'Api').where('t.transcation_status', 'Success').where('t.created_at', '>=', since), 'w.user_id')
            .select(db.raw("DATE_FORMAT(t.created_at, '%Y-%m-%d') as day"), 't.transcation_type as type').sum('t.amount as total').groupBy('day', 'type'),
    ]);
    const byDay = new Map();
    const at = (day) => {
        if (!byDay.has(day)) byDay.set(day, { added: 0, withdrawn: 0, spent: 0, refunded: 0 });
        return byDay.get(day);
    };
    for (const row of [...spent, ...lateSpent]) at(row.day).spent += num(row.total);
    for (const row of lateBack) at(row.day).refunded += num(row.total);
    for (const row of moved) at(row.day)[row.type === 'withdraw' ? 'withdrawn' : 'added'] += num(row.total);
    const now = num(wallet?.total);
    const days = [];
    let closing = now;
    for (let day = today(); iso(day) >= from; day = day.minus({ days: 1 })) {
        const d = at(iso(day));
        const opening = round2(closing - d.added + d.withdrawn + d.spent - d.refunded);
        if (iso(day) <= to) {
            days.unshift({
                day: iso(day), opening, closing, added: round2(d.added), withdrawn: round2(d.withdrawn), spent: round2(d.spent), refunded: round2(d.refunded),
            });
        }
        closing = opening;
    }
    return { now, days };
};

// filters: { operator, api, user }. api and user are used only for the admin (no userId).
export const getBiData = async ({ from, to, range, userId = null, filters = {} }) => {
    const admin = !userId;
    const onlyUser = userId ?? whole(filters.user);
    const operator = whole(filters.operator);
    const api = admin ? whole(filters.api) : null;
    const hourly = from === to;
    const between = [dayStart(from), dayEnd(to)];
    const base = () => {
        const query = db.from('recharges as r').whereBetween('r.created_at', between)
            .select('r.status').count('* as n').sum('r.amount as amount').sum('r.debited_amount as debited').groupBy('r.status');
        if (onlyUser) query.where('r.user_id', onlyUser);
        if (operator) query.where('r.operator_id', operator);
        if (api) query.where('r.api_id', api);
        return query;
    };
    const [slots, operators, balances, apis, users, reviews, newUsers] = await Promise.all([
        base().select(db.raw(`DATE_FORMAT(r.created_at, '${hourly ? '%H' : '%Y-%m-%d'}') as slot`)).groupBy('slot'),
        base().select('r.operator_name as name').groupBy('r.operator_name'),
        getBalances({ from, to, userId: onlyUser }),
        admin ? base().leftJoin('recharge_apis as a', 'a.id', 'r.api_id').select('r.api_id as id', 'a.name')
            .select(db.raw('SUM(CAST(r.response_time AS DECIMAL(12,3))) as seconds')).groupBy('r.api_id', 'a.name') : null,
        admin ? base().leftJoin('users as u', 'u.id', 'r.user_id').leftJoin('wallets as w', 'w.user_id', 'r.user_id')
            .select('r.user_id as id', 'u.name', 'u.outlet', 'w.balance').groupBy('r.user_id', 'u.name', 'u.outlet', 'w.balance') : null,
        admin ? db.from('vendor_callbacks').where('result', 'needs_review').whereNull('reviewed_at').count('* as n').first().catch(() => null) : null,
        admin ? db.from('users').where('role', 'Api').whereBetween('created_at', between).count('* as n').first() : null,
    ]);

    const bySlot = new Map(groupBy(slots, 'slot').map(({ first, ...counts }) => [first.slot, counts]));
    const names = hourly
        ? Array.from({ length: to === iso(today()) ? DateTime.now().setZone(ZONE).hour + 1 : 24 }, (_, h) => String(h).padStart(2, '0'))
        : balances.days.map((d) => d.day);
    const series = names.map((slot) => ({ slot, ...(bySlot.get(slot) ?? { ...emptyCounts(), rate: null }) }));
    const totals = slots.reduce(addRow, emptyCounts());
    const added = balances.days.reduce((sum, d) => round2(sum + d.added), 0);
    const byAmount = (a, b) => b.amount - a.amount || b.total - a.total;

    const data = {
        range, from, to, hourly,
        totals: { ...totals, rate: successRate(totals), balance: balances.now, added },
        series,
        operators: groupBy(operators, 'name').map(({ first, ...c }) => ({ name: first.name, ...c })).sort(byAmount),
        balances: balances.days,
    };
    if (admin) {
        data.apis = groupBy(apis, 'id').map(({ first, ...c }) => {
            const seconds = apis.filter((row) => row.id === first.id).reduce((sum, row) => sum + Number(row.seconds ?? 0), 0);
            return { name: first.name ?? 'No API called', ...c, seconds: c.total ? Math.round((seconds / c.total) * 100) / 100 : null };
        }).sort(byAmount);
        const people = groupBy(users, 'id').map(({ first, ...c }) => ({ id: first.id, name: first.name ?? 'Deleted user', outlet: first.outlet, balance: num(first.balance), ...c })).sort(byAmount);
        data.users = people.slice(0, TOP_USERS);
        Object.assign(data.totals, { activeUsers: people.length, newUsers: Number(newUsers.n), toReview: Number(reviews?.n ?? 0) });
    }
    return data;
};
