// ═══════════════════════════════════════════════════════════════════════════
// ArcPay24 — end-to-end transaction test (LOCAL TEST DATABASE ONLY)
//
// Calls the real API like a client would, then checks the database after every
// step: recharge status, wallet debit / refund, duplicate protection, all API
// switch modes, failover to the next vendor, parallel requests, balance & status
// endpoints, rate limits, callback & dispute, app stability, and a final
// "every rupee accounted for" ledger check.
//
// Needs (see arcdb/README.md):
//   1. the test database      mysql -u root -p < arcdb/arcpay24_local.sql
//   2. the mock vendor        node arcdb/mock_vendor.js
//   3. the app                npm start
// Then:
//   node arcdb/test_transactions.js            normal run (~30 s)
//   node arcdb/test_transactions.js --slow     + the 120 s vendor-timeout test
//   --url=http://127.0.0.1:3333   app address     --vendor=http://127.0.0.1:4000
//
// Safety: it only runs against the database named arcpay24_local and an app on
// this computer. It changes test settings while it runs and puts them back at
// the end (even if a test fails). Exit code: 0 = all passed, 1 = something failed.
// ═══════════════════════════════════════════════════════════════════════════
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

// ── settings ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, def) => (args.find(a => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=') || def;
const APP = opt('url', 'http://127.0.0.1:3333').replace(/\/$/, '');
const VENDOR = opt('vendor', 'http://127.0.0.1:4000').replace(/\/$/, '');
const UID = 2;
const TOKEN = 'arcpay24-local-test-token';
const ACCOUNT = '9876543210';
const RUN = `T${Date.now().toString(36)}`; // unique prefix → every run uses new reqIds
let seq = 0;
const reqId = (label) => `${RUN}-${++seq}-${label}`.slice(0, 60);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
    (fs.existsSync(path.join(ROOT, '.env')) ? fs.readFileSync(path.join(ROOT, '.env'), 'utf8') : '')
        .split(/\r?\n/).filter(l => /^\s*[A-Z_]+\s*=/.test(l))
        .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; })
);

// ── output ──────────────────────────────────────────────────────────────────
const tty = process.stdout.isTTY;
const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = s => c(32, s), red = s => c(31, s), yellow = s => c(33, s), dim = s => c(2, s), bold = s => c(1, s);
const results = [];
let currentGroup = '';
const group = (name) => { currentGroup = name; console.log(`\n${bold(name)}`); };
const pass = (name, info = '') => { results.push({ group: currentGroup, name, ok: true }); console.log(`  ${green('✔')} ${name}${info ? dim('  ' + info) : ''}`); };
const fail = (name, why) => { results.push({ group: currentGroup, name, ok: false, why }); console.log(`  ${red('✘')} ${name}\n      ${red(why)}`); };
const skip = (name, why) => { results.push({ group: currentGroup, name, ok: null, why }); console.log(`  ${yellow('–')} ${name} ${dim('(' + why + ')')}`); };

// One check = a name + a function that throws with a clear reason on failure.
async function check(name, fn) {
    try {
        const info = await fn();
        pass(name, typeof info === 'string' ? info : '');
    } catch (e) {
        fail(name, e.message);
    }
}
const expect = (cond, why) => { if (!cond) throw new Error(why); };
const money = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const rupee = n => `₹${money(n).toFixed(2)}`;
const sameMoney = (a, b) => Math.abs(money(a) - money(b)) < 0.005;

// ── HTTP + DB helpers ───────────────────────────────────────────────────────
async function api(pathname, params = {}, { auth = true, timeoutMs = 30000 } = {}) {
    const u = new URL(APP + pathname);
    if (auth) { u.searchParams.set('uid', UID); u.searchParams.set('token', TOKEN); }
    for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
    const t0 = Date.now();
    const res = await fetch(u, { signal: AbortSignal.timeout(timeoutMs) });
    const text = await res.text();
    let body; try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 200) }; }
    return { code: res.status, body, ms: Date.now() - t0 };
}
const recharge = (operator, amount, label = 'r', extra = {}, timeoutMs = 30000) =>
    api('/recharge-request', { accountNumber: ACCOUNT, operator, amount, reqId: extra.reqId ?? reqId(label), ...extra }, { timeoutMs });

let db;
const q = async (sql, params = []) => (await db.query(sql, params))[0];
const one = async (sql, params = []) => (await q(sql, params))[0];
const wallet = async () => Number((await one('SELECT balance FROM wallets WHERE user_id = ?', [UID])).balance);
const rowFor = (rid) => one('SELECT * FROM recharges WHERE user_id = ? AND request_id = ?', [UID, rid]);
const resetRateLimits = () => q('DELETE FROM rate_limits').catch(() => {});
let commissionByCode = {};
const expectedDebit = (op, amount) => money(amount - (amount * (commissionByCode[op].commission - commissionByCode[op].surcharge)) / 100);
let hasReqIdTable = false;

// Settings the tests change; saved first, always restored at the end.
let saved = {};
async function saveSettings() {
    saved.userSwitch = await one('SELECT user_api_switch_choices AS s, recharge_api_id AS a FROM user_api_switches WHERE user_id = ?', [UID]);
    saved.wallet = await one('SELECT capping FROM wallets WHERE user_id = ?', [UID]);
    saved.ops = await q('SELECT id, operator_down FROM operators');
    saved.user = await one('SELECT is_Active FROM users WHERE id = ?', [UID]);
    saved.api1 = await one('SELECT recharge_request_url AS url FROM recharge_apis WHERE id = 1');
    saved.client = await one('SELECT callback_url, callback_method, callback_secret FROM users WHERE id = ?', [UID]);
    const vendor = await one('SELECT * FROM recharge_apis WHERE id = 1');
    saved.vendor = Object.fromEntries(Object.entries(vendor).filter(([name]) => name.startsWith('callback_') || name.startsWith('balance_') || name === 'status_check_url'));
}
async function restoreSettings() {
    if (!db || !saved.userSwitch) return;
    await q('UPDATE user_api_switches SET user_api_switch_choices = ?, recharge_api_id = ? WHERE user_id = ?', [saved.userSwitch.s, saved.userSwitch.a, UID]);
    await q('UPDATE wallets SET capping = ? WHERE user_id = ?', [saved.wallet.capping, UID]);
    for (const o of saved.ops) await q('UPDATE operators SET operator_down = ? WHERE id = ?', [o.operator_down, o.id]);
    await q('UPDATE users SET is_Active = ? WHERE id = ?', [saved.user.is_Active, UID]);
    if (saved.api1) await q('UPDATE recharge_apis SET recharge_request_url = ? WHERE id = 1', [saved.api1.url]);
    if (saved.client) await q('UPDATE users SET ? WHERE id = ?', [saved.client, UID]);
    if (saved.vendor) await q('UPDATE recharge_apis SET ? WHERE id = 1', [saved.vendor]);
    for (const t of ['arcpay24_test_db_error', 'arcpay24_test_refund_error', 'arcpay24_test_slow_debit']) await q(`DROP TRIGGER IF EXISTS ${t}`).catch(() => {});
    await removeFailoverApi();
}
const setSwitch = (mode) => q('UPDATE user_api_switches SET user_api_switch_choices = ? WHERE user_id = ?', [mode, UID]);

// ── Admin website (login + form posts), used by group 10c ───────────────────
const ADMIN_PIN = '1234';
const adminSession = { cookies: {}, csrf: '' };
async function adminFetch(pathname, form) {
    const headers = { cookie: Object.entries(adminSession.cookies).map(([k, v]) => `${k}=${v}`).join('; ') };
    const res = await fetch(APP + pathname, {
        method: form ? 'POST' : 'GET', headers, redirect: 'manual', signal: AbortSignal.timeout(15000),
        body: form ? new URLSearchParams({ _csrf: adminSession.csrf, ...form }) : undefined,
    });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); adminSession.cookies[k] = v.join('='); }
    return res;
}
const readCsrf = async (res) => { const m = (await res.text()).match(/name=['"]_csrf['"] value=['"]([^'"]+)/); if (m) adminSession.csrf = m[1]; };
async function adminLogin(phone = '9000000001', password = 'Admin@123', formPage = '/admin/form') {
    adminSession.cookies = {};
    await readCsrf(await adminFetch('/login'));
    await adminFetch('/login', { phone, password });
    const page = await adminFetch(formPage);
    expect(page.status === 200, `login failed (HTTP ${page.status})`);
    await readCsrf(page);
}
const adminSetStatus = (rec, status, live = '') => adminFetch('/admin/report/edit', { rec, status, live });
const adminMoney = async (balAction, balance) => adminFetch('/admin/user/wallet', {
    id: (await one('SELECT id FROM wallets WHERE user_id = ?', [UID])).id,
    balance, balAction, capAction: 'noAction', capping: 0, pin: ADMIN_PIN, utr: 'TEST', remark: 'test',
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (ready, ms, why) => { const end = Date.now() + ms; while (!(await ready())) { if (Date.now() > end) throw new Error(why); await sleep(100); } };

// A small server that plays the client's callback URL (groups 10f, 10g). Needs CALLBACK_ALLOW_PRIVATE=true in .env.
async function startReceiver() {
    const box = { messages: [], answer: 200, delay: 0 };
    const server = http.createServer(async (req, res) => {
        let raw = '';
        for await (const part of req) raw += part;
        const url = new URL(req.url, 'http://x');
        let body = null;
        try { body = JSON.parse(raw); } catch { /* GET */ }
        box.messages.push({ method: req.method, headers: req.headers, raw, json: body, query: Object.fromEntries(url.searchParams) });
        const code = box.answer;
        if (box.delay) await sleep(box.delay);
        res.writeHead(code).end('ok');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    box.url = `http://127.0.0.1:${server.address().port}`;
    box.waitFor = async (match) => { let found; await until(() => (found = box.messages.find(match)), 9000, 'the callback did not arrive (is CALLBACK_ALLOW_PRIVATE=true in .env?)'); return found; };
    box.close = () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); });
    return box;
}
const waitForRow = async (rid) => { for (let i = 0; i < 50; i++) { const r = await rowFor(rid); if (r) return r; await sleep(50); } throw new Error('recharge row did not appear'); };

// A temporary second vendor that always fails (mock_vendor.js &force=fail), used to test failover.
let failoverApiId = null;
async function addFailoverApi() {
    const base = await one('SELECT * FROM recharge_apis WHERE id = 1');
    const r = await q(`INSERT INTO recharge_apis (name, api_method, recharge_request_url, status_key, liveid_key, response_id_key, message_key, success_codes, failed_codes, created_at, updated_at)
        VALUES (?, 'GET', ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [`TEST ${RUN} always-fail`, base.recharge_request_url + '&force=fail', base.status_key, base.liveid_key, base.response_id_key, base.message_key, base.success_codes, base.failed_codes]);
    failoverApiId = r.insertId;
    await q(`INSERT INTO recharge_api_operators (operator_id, operator_name, operator_code, transcation_rules, min_range, max_range, recharge_api)
        SELECT operator_id, operator_name, operator_code, transcation_rules, min_range, max_range, ? FROM recharge_api_operators WHERE recharge_api = 1`, [failoverApiId]);
    const sw = await one('SELECT id FROM user_api_switches WHERE user_id = ?', [UID]);
    // priority 900 → tried first (the app orders by priority, highest first)
    await q('INSERT INTO user_api_switch_groups (user_api_switch_id, operator_id, recharge_api_id, operator_blocked, priority_number) VALUES (?, 2, ?, 0, 900)', [sw.id, failoverApiId]);
}
async function removeFailoverApi() {
    if (!failoverApiId) return;
    await q('DELETE FROM user_api_switch_groups WHERE recharge_api_id = ?', [failoverApiId]);
    await q('DELETE FROM recharge_api_operators WHERE recharge_api = ?', [failoverApiId]);
    await q('UPDATE recharges SET api_id = NULL WHERE api_id = ?', [failoverApiId]);
    await q('DELETE FROM recharge_apis WHERE id = ?', [failoverApiId]);
    failoverApiId = null;
}

// Every recharge must be internally consistent; returns a short summary.
async function checkRow(rid, { status, debit, op }) {
    const row = await rowFor(rid);
    expect(row, `no row in recharges for reqId ${rid}`);
    expect(row.status === status, `DB status is "${row.status}", expected "${status}"`);
    expect(sameMoney(row.debited_amount, debit), `DB debited_amount ${rupee(row.debited_amount)}, expected ${rupee(debit)}`);
    if (op) expect(Number(row.operator_id) === commissionByCode[op].operator_id, `DB operator_id ${row.operator_id}, expected ${commissionByCode[op].operator_id} (${op})`);
    if (row.responses) {
        try { JSON.parse(row.responses); } catch { throw new Error('recharges.responses is not valid JSON'); }
    }
    if (hasReqIdTable) {
        const link = await one('SELECT recharge_id FROM recharge_request_ids WHERE user_id = ? AND request_id = ?', [UID, rid]);
        expect(link && Number(link.recharge_id) === Number(row.id), `recharge_request_ids row missing or not linked to recharge #${row.id}`);
    }
    return row;
}

// One recharge + every check that should hold for it.
async function rechargeCase(name, { op, amount, http, status, debited, message, label, timeoutMs = 30000 }) {
    await check(name, async () => {
        const before = await wallet();
        const rid = reqId(label || op);
        const r = await recharge(op, amount, label, { reqId: rid }, timeoutMs);
        expect(r.code === http, `HTTP ${r.code}, expected ${http} — ${JSON.stringify(r.body).slice(0, 160)}`);
        expect(r.body.status === status, `API status "${r.body.status}", expected "${status}" — ${r.body.message || ''}`);
        if (message) expect(String(r.body.message || '').includes(message), `message "${r.body.message}", expected to contain "${message}"`);
        const debit = debited ? expectedDebit(op, amount) : 0;
        const after = await wallet();
        expect(sameMoney(before - after, debit), `wallet moved ${rupee(before - after)}, expected ${rupee(debit)} (before ${rupee(before)}, after ${rupee(after)})`);
        await checkRow(rid, { status, debit, op });
        if (status === 'Success') expect(r.body.liveId, 'Success without liveId');
        return `${op} ₹${amount} → ${status}, debited ${rupee(debit)}, ${r.ms} ms`;
    });
}

// ════════════════════════════════════════════════════════════════════════════
async function main() {
    console.log(bold('ArcPay24 transaction test') + dim(`  run ${RUN}  app ${APP}  vendor ${VENDOR}`));

    // ── 0. Pre-flight ───────────────────────────────────────────────────────
    group('0. Pre-flight');
    const appHost = new URL(APP).hostname;
    if (!['127.0.0.1', 'localhost', '::1'].includes(appHost)) {
        console.log(red(`  Refusing to run: ${APP} is not this computer. This script is for the local test app only.`));
        process.exit(2);
    }
    if (env.DB_DATABASE !== 'arcpay24_local') {
        console.log(red(`  Refusing to run: .env DB_DATABASE is "${env.DB_DATABASE || '(missing)'}". This script only runs on the test database "arcpay24_local".`));
        process.exit(2);
    }
    try {
        db = await mysql.createConnection({
            host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306),
            user: env.DB_USER, password: env.DB_PASSWORD || '', database: env.DB_DATABASE, decimalNumbers: true,
        });
        pass('database reachable', `${env.DB_USER}@${env.DB_HOST}/${env.DB_DATABASE}`);
    } catch (e) {
        fail('database reachable', `${e.message} — is MySQL running and is .env correct?`);
        return;
    }
    let ready = true;
    await check('app reachable', async () => {
        const r = await fetch(APP + '/login', { signal: AbortSignal.timeout(8000) }).catch(e => { throw new Error(`${APP} not answering (${e.cause?.code || e.message}) — run: npm start`); });
        expect(r.ok, `GET /login → HTTP ${r.status}`);
    }).then(() => { if (results.at(-1).ok === false) ready = false; });
    await check('mock vendor reachable', async () => {
        const r = await fetch(VENDOR + '/balance', { signal: AbortSignal.timeout(5000) }).catch(e => { throw new Error(`${VENDOR} not answering (${e.cause?.code || e.message}) — run: node arcdb/mock_vendor.js`); });
        expect(r.ok, `GET /balance → HTTP ${r.status}`);
    }).then(() => { if (results.at(-1).ok === false) ready = false; });
    await check('test data present', async () => {
        const u = await one('SELECT id, role, ip, api_token, is_Active, slab_id FROM users WHERE id = ?', [UID]);
        expect(u, 'API test user (id 2) not found — re-import arcdb/arcpay24_local.sql');
        expect(u.role === 'Api' && u.api_token === TOKEN, 'API test user has wrong role/token — re-import arcdb/arcpay24_local.sql');
        expect(u.ip === '127.0.0.1', `API test user IP is "${u.ip}", must be 127.0.0.1`);
        const api1 = await one('SELECT recharge_request_url FROM recharge_apis WHERE id = 1');
        expect(api1 && api1.recharge_request_url.startsWith(VENDOR), `vendor API #1 does not point at the mock vendor (${api1?.recharge_request_url})`);
        for (const r of await q('SELECT cs.operator_code, cs.commission, cs.surcharge, cs.operator_id FROM commission_slabs cs WHERE cs.slab_master_id = ?', [u.slab_id])) {
            commissionByCode[r.operator_code] = { commission: Number(r.commission), surcharge: Number(r.surcharge), operator_id: Number(r.operator_id) };
        }
        for (const op of ['RJ01', 'AT01', 'VI01', 'BS01', 'GP01', 'TP01']) expect(commissionByCode[op], `operator ${op} missing from the commission package`);
        hasReqIdTable = !!(await one("SELECT 1 AS x FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'recharge_request_ids'"));
        expect(hasReqIdTable, 'table recharge_request_ids missing — re-import arcdb/arcpay24_local.sql');
        return `6 operators, wallet ${rupee(await wallet())}`;
    }).then(() => { if (results.at(-1).ok === false) ready = false; });
    if (!ready) return;

    await saveSettings();
    await setSwitch('user_wise');
    await q('UPDATE wallets SET capping = 0 WHERE user_id = ?', [UID]);
    // A run uses about ₹3,700 of test money; top the TEST wallet back up to ₹10,000 so repeated runs never run dry
    if (await wallet() < 8000) {
        await q('UPDATE wallets SET balance = 10000 WHERE user_id = ?', [UID]);
        console.log(dim('  (test wallet topped up to ₹10,000)'));
    }
    await resetRateLimits();
    let runStartWallet = await wallet();
    const runStart = await one('SELECT NOW() AS t');

    // ── 1. Sign-in and input checks ─────────────────────────────────────────
    group('1. API sign-in and input checks');
    await check('no uid / token → 401', async () => {
        const r = await api('/recharge-request', { accountNumber: ACCOUNT, operator: 'AT01', amount: 100, reqId: reqId('noauth') }, { auth: false });
        expect(r.code === 401, `HTTP ${r.code}`);
    });
    await check('wrong token → 401, nothing charged', async () => {
        const before = await wallet();
        const u = new URL(APP + '/recharge-request');
        Object.entries({ uid: UID, token: 'wrong-token', accountNumber: ACCOUNT, operator: 'AT01', amount: 100, reqId: reqId('badtok') }).forEach(([k, v]) => u.searchParams.set(k, v));
        const r = await fetch(u); expect(r.status === 401, `HTTP ${r.status}`);
        expect(sameMoney(before, await wallet()), 'wallet changed');
    });
    await check('admin account cannot use the API → 401', async () => {
        const u = new URL(APP + '/recharge-request');
        Object.entries({ uid: 1, token: TOKEN, accountNumber: ACCOUNT, operator: 'AT01', amount: 100, reqId: reqId('admin') }).forEach(([k, v]) => u.searchParams.set(k, v));
        const r = await fetch(u); expect(r.status === 401, `HTTP ${r.status}`);
    });
    for (const [name, params] of [
        ['missing amount → 400', { accountNumber: ACCOUNT, operator: 'AT01', reqId: reqId('noamt') }],
        ['amount "abc" → 400', { accountNumber: ACCOUNT, operator: 'AT01', amount: 'abc', reqId: reqId('abc') }],
        ['missing reqId → 400', { accountNumber: ACCOUNT, operator: 'AT01', amount: 100 }],
        ['missing account number → 400', { operator: 'AT01', amount: 100, reqId: reqId('noacc') }],
        ['unknown operator code → 400', { accountNumber: ACCOUNT, operator: 'XX99', amount: 100, reqId: reqId('badop') }],
    ]) {
        await check(name, async () => {
            const before = await wallet();
            const r = await api('/recharge-request', params);
            expect(r.code === 400, `HTTP ${r.code} — ${JSON.stringify(r.body).slice(0, 140)}`);
            expect(sameMoney(before, await wallet()), 'wallet changed');
        });
    }
    await check('inactive user → 403, nothing charged', async () => {
        await q('UPDATE users SET is_Active = 0 WHERE id = ?', [UID]);
        try {
            const before = await wallet();
            const r = await recharge('AT01', 100, 'inactive');
            expect(r.code === 403, `HTTP ${r.code}`);
            expect(sameMoney(before, await wallet()), 'wallet changed');
        } finally { await q('UPDATE users SET is_Active = 1 WHERE id = ?', [UID]); }
    });

    // ── 2. Successful recharge for every operator ───────────────────────────
    group('2. Successful recharge, every operator (debit = amount − commission %)');
    for (const [op, amount] of [['RJ01', 100], ['AT01', 150], ['VI01', 200], ['BS01', 250], ['GP01', 300], ['TP01', 400]]) {
        await rechargeCase(`${op} ₹${amount} succeeds`, { op, amount, http: 200, status: 'Success', debited: true });
    }

    // ── 3. Vendor results ───────────────────────────────────────────────────
    group('3. Vendor results');
    await rechargeCase('vendor says Failed → refunded in full (HTTP 422)', { op: 'AT01', amount: 107, http: 422, status: 'Failed', debited: false, label: 'vfail' });
    await rechargeCase('vendor says Pending → debit kept (HTTP 202)', { op: 'AT01', amount: 109, http: 202, status: 'Pending', debited: true, label: 'vpend' });
    if (flag('slow')) {
        console.log(dim('  … waiting up to 2 minutes for the slow vendor (this is expected)'));
        await rechargeCase('vendor too slow → gives up at 120 s → Pending, debit kept', { op: 'AT01', amount: 103, http: 202, status: 'Pending', debited: true, label: 'vslow', message: 'timed out', timeoutMs: 180000 });
    } else {
        skip('vendor too slow → Pending after 120 s', 'takes 2 minutes — run with --slow');
    }

    // ── 4. Amount rules and account limits ──────────────────────────────────
    group('4. Amount rules and limits (nothing may be charged)');
    await rechargeCase('below operator minimum (₹5, min ₹10) → Failed', { op: 'RJ01', amount: 5, http: 422, status: 'Failed', debited: false, message: 'amount is not allowed for this operator', label: 'min' });
    await rechargeCase('above operator maximum (₹6000, max ₹5000) → Failed', { op: 'RJ01', amount: 6000, http: 422, status: 'Failed', debited: false, message: 'amount is not allowed for this operator', label: 'max' });
    await rechargeCase('Google Play ₹250 (not one of 100/300/500/1000) → Failed', { op: 'GP01', amount: 250, http: 422, status: 'Failed', debited: false, message: 'amount is not allowed for this operator', label: 'choice' });
    await rechargeCase('Google Play ₹500 (allowed choice) → Success', { op: 'GP01', amount: 500, http: 200, status: 'Success', debited: true, label: 'choiceok' });
    await q('UPDATE operators SET operator_down = 1 WHERE operator_code = ?', ['VI01']);
    try {
        await rechargeCase('operator marked down → Failed', { op: 'VI01', amount: 100, http: 422, status: 'Failed', debited: false, message: 'operator is down', label: 'down' });
    } finally { await q('UPDATE operators SET operator_down = 0 WHERE operator_code = ?', ['VI01']); }
    {
        const bal = await wallet();
        await q('UPDATE wallets SET capping = ? WHERE user_id = ?', [money(bal - 50), UID]); // only ₹50 usable
        try {
            await rechargeCase('not enough usable balance (capping) → Failed', { op: 'AT01', amount: 100, http: 422, status: 'Failed', debited: false, message: 'Insufficient balance', label: 'nobal' });
        } finally { await q('UPDATE wallets SET capping = 0 WHERE user_id = ?', [UID]); }
    }

    // ── 5. Duplicate protection ─────────────────────────────────────────────
    group('5. Duplicate reqId protection');
    await check('same reqId twice → 2nd is 409, charged once', async () => {
        const rid = reqId('dup');
        const before = await wallet();
        const a = await recharge('AT01', 100, 'dup', { reqId: rid });
        const b = await recharge('AT01', 100, 'dup', { reqId: rid });
        expect(a.code === 200, `1st: HTTP ${a.code}`);
        expect(b.code === 409, `2nd: HTTP ${b.code}, expected 409`);
        const rows = await q('SELECT id FROM recharges WHERE user_id = ? AND request_id = ?', [UID, rid]);
        expect(rows.length === 1, `${rows.length} recharges stored for one reqId`);
        expect(sameMoney(before - await wallet(), expectedDebit('AT01', 100)), 'wallet not charged exactly once');
    });
    await check('failed recharge still uses up its reqId (retry needs a new one)', async () => {
        const rid = reqId('dupfail');
        const a = await recharge('AT01', 107, 'dupfail', { reqId: rid });
        const b = await recharge('AT01', 100, 'dupfail', { reqId: rid });
        expect(a.body.status === 'Failed', `1st: ${a.body.status}`);
        expect(b.code === 409, `retry with same reqId: HTTP ${b.code}, expected 409`);
    });

    // ── 6. API switch modes ─────────────────────────────────────────────────
    group('6. API switch modes (how the vendor is chosen)');
    await resetRateLimits();
    await setSwitch('user_wise');
    await rechargeCase('user wise → Success', { op: 'AT01', amount: 100, http: 200, status: 'Success', debited: true, label: 'uw' });
    await setSwitch('operator_wise');
    await rechargeCase('operator wise → Success', { op: 'VI01', amount: 100, http: 200, status: 'Success', debited: true, label: 'ow' });
    await setSwitch('group_wise');
    await rechargeCase('multiple APIs (group wise) → Success', { op: 'RJ01', amount: 100, http: 200, status: 'Success', debited: true, label: 'gw' });
    await setSwitch('unassign');
    await rechargeCase('unassign (tries every API) → Success', { op: 'BS01', amount: 100, http: 200, status: 'Success', debited: true, label: 'un' });
    await setSwitch('block');
    await rechargeCase('blocked user → Failed, refunded', { op: 'AT01', amount: 100, http: 422, status: 'Failed', debited: false, message: 'blocked', label: 'blk' });
    await setSwitch('group_wise');
    await addFailoverApi();
    try {
        await check('failover: 1st API fails → 2nd API succeeds → charged once', async () => {
            const before = await wallet();
            const rid = reqId('fo');
            const r = await recharge('AT01', 100, 'fo', { reqId: rid });
            expect(r.code === 200 && r.body.status === 'Success', `HTTP ${r.code} ${r.body.status} — ${r.body.message || ''}`);
            expect(sameMoney(before - await wallet(), expectedDebit('AT01', 100)), `wallet moved ${rupee(before - await wallet())}`);
            const row = await checkRow(rid, { status: 'Success', debit: expectedDebit('AT01', 100), op: 'AT01' });
            const log = JSON.parse(row.responses || '[]');
            expect(log.length === 2, `expected 2 vendor calls in the log, found ${log.length}`);
            expect(Number(row.api_id) === 1, `finished on API #${row.api_id}, expected #1`);
            return 'always-fail API tried first, mock vendor finished it';
        });
        await rechargeCase('failover: every API fails → Failed, refunded once', { op: 'AT01', amount: 107, http: 422, status: 'Failed', debited: false, label: 'foall' });
    } finally {
        await removeFailoverApi();
        await setSwitch('user_wise');
    }

    // ── 7. Many requests at the same time ───────────────────────────────────
    group('7. Many requests at the same time');
    await resetRateLimits();
    await check('10 different recharges in parallel → all succeed, wallet exact', async () => {
        const before = await wallet();
        const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => recharge('AT01', 100, `par${i}`)));
        const codes = rs.map(r => r.code);
        expect(codes.every(cd => cd === 200), `HTTP codes ${codes.join(',')}`);
        const want = money(expectedDebit('AT01', 100) * 10);
        const moved = money(before - await wallet());
        expect(sameMoney(moved, want), `wallet moved ${rupee(moved)}, expected ${rupee(want)} (lost or double update)`);
        return `${rupee(moved)} in ${Math.max(...rs.map(r => r.ms))} ms`;
    });
    await check('same reqId sent 5 times at once → exactly 1 accepted', async () => {
        const rid = reqId('race');
        const before = await wallet();
        const rs = await Promise.all(Array.from({ length: 5 }, () => recharge('AT01', 100, 'race', { reqId: rid })));
        const ok = rs.filter(r => r.code === 200).length, dup = rs.filter(r => r.code === 409).length;
        expect(ok === 1 && dup === 4, `accepted ${ok}, duplicates ${dup}, other ${5 - ok - dup}`);
        const rows = await q('SELECT id FROM recharges WHERE user_id = ? AND request_id = ?', [UID, rid]);
        expect(rows.length === 1, `${rows.length} recharges stored`);
        expect(sameMoney(before - await wallet(), expectedDebit('AT01', 100)), 'not charged exactly once');
    });

    // ── 8. Balance and status endpoints ─────────────────────────────────────
    group('8. Balance and status endpoints');
    await resetRateLimits();
    let lastSuccess = await one("SELECT request_id, amount FROM recharges WHERE user_id = ? AND status = 'Success' AND request_id LIKE ? ORDER BY id DESC LIMIT 1", [UID, `${RUN}-%`]);
    await check('get-balance matches the wallet in the database', async () => {
        const r = await api('/get-balance');
        expect(r.code === 200, `HTTP ${r.code}`);
        expect(sameMoney(r.body.balance, await wallet()), `API says ${r.body.balance}, DB says ${await wallet()}`);
        return rupee(r.body.balance);
    });
    await check('recharge-status returns the stored status', async () => {
        expect(lastSuccess, 'no successful recharge in this run to look up');
        const r = await api('/recharge-status', { reqId: lastSuccess.request_id });
        expect(r.code === 200 && r.body.status === 'Success', `HTTP ${r.code} status ${r.body.status}`);
        expect(Number(r.body.amount) === Number(lastSuccess.amount), `amount ${r.body.amount}`);
    });
    await check('recharge-status for an unknown reqId → not found (no data leaked)', async () => {
        const r = await api('/recharge-status', { reqId: reqId('nope') });
        expect(r.code !== 200 && !r.body.status, `HTTP ${r.code} ${JSON.stringify(r.body).slice(0, 100)}`);
    });
    await check('balance/status rate limit (5 per minute) kicks in → 429', async () => {
        await resetRateLimits();
        const codes = [];
        for (let i = 0; i < 6; i++) codes.push((await api('/get-balance')).code);
        expect(codes.slice(0, 5).every(cd => cd === 200) && codes[5] === 429, `codes ${codes.join(',')}`);
    });
    await resetRateLimits();

    // ── 9. /callback is removed ─────────────────────────────────────────────
    group('9. /callback removed (clients can no longer change a recharge)');
    await resetRateLimits();
    await check('/callback on a successful recharge → 410, no money moved, status unchanged', async () => {
        const rid = reqId('cb');
        const r = await recharge('AT01', 100, 'cb', { reqId: rid });
        expect(r.body.status === 'Success', `setup recharge: ${r.body.status}`);
        const before = await wallet();
        const codes = [];
        for (const status of ['Success', 'Pending', 'Failed', 'Refunded']) {
            codes.push((await api('/callback', { tid: rid, resId: r.body.responseId, op: 'AT01', status })).code);
        }
        const moved = money(before - await wallet());
        if (moved !== 0) await q('UPDATE wallets SET balance = balance + ? WHERE user_id = ?', [moved, UID]); // undo, keep the ledger meaningful
        expect(codes.every(cd => cd === 410), `HTTP ${codes.join(',')}, expected 410`);
        expect(moved === 0, `wallet moved ${rupee(moved)} — undone by the test`);
        expect((await rowFor(rid)).status === 'Success', `status changed to ${(await rowFor(rid)).status}`);
    });
    await check('/callback on a failed recharge → 410, stays Failed, nothing charged', async () => {
        const rid = reqId('cbf');
        const r = await recharge('AT01', 107, 'cbf', { reqId: rid });
        expect(r.body.status === 'Failed', `setup recharge: ${r.body.status}`);
        const before = await wallet();
        const c = await api('/callback', { tid: rid, resId: r.body.responseId, op: 'AT01', status: 'Success' });
        expect(c.code === 410, `HTTP ${c.code}`);
        expect(sameMoney(before, await wallet()), 'wallet changed');
        await checkRow(rid, { status: 'Failed', debit: 0, op: 'AT01' });
    });

    // ── 10. App stability ───────────────────────────────────────────────────
    group('10. App stability (these used to crash or freeze the app)');
    const appAnswers = async () => {
        await resetRateLimits();
        return api('/get-balance', {}, { timeoutMs: 6000 }).then(r => r.code === 200).catch(() => false);
    };
    await check('50 /callback requests → app still answers', async () => {
        for (let i = 0; i < 25; i++) await api('/callback', { tid: 'x' }, { timeoutMs: 4000 }).catch(() => {});
        for (let i = 0; i < 25; i++) await api('/callback', { tid: 'nope', resId: 'nope', op: 'AT01', status: 'Success' }, { timeoutMs: 4000 }).catch(() => {});
        expect(await appAnswers(), 'app stopped answering (database connections leaked) — restart the app');
    });
    await check('dispute on a successful recharge → Disputed, app keeps running', async () => {
        expect(await appAnswers(), 'app is not answering before this check — restart it');
        const rid = reqId('disp');
        const r = await recharge('AT01', 100, 'disp', { reqId: rid });
        expect(r.body.status === 'Success', `setup recharge: ${r.body.status}`);
        const before = await wallet();
        const d = await api('/dispute-request', { resId: r.body.responseId }, { timeoutMs: 8000 });
        expect(d.body.status === 'Disputed', `HTTP ${d.code} ${JSON.stringify(d.body).slice(0, 100)}`);
        await new Promise(res => setTimeout(res, 2000)); // background step runs
        expect(await appAnswers(), 'the app CRASHED after /dispute-request — restart it');
        expect(sameMoney(before, await wallet()), 'a dispute moved money');
        const row = await rowFor(rid);
        expect(['Disputed', 'Success'].includes(row.status), `status ${row.status}`);
        try { JSON.parse(row.responses || '[]'); } catch { throw new Error('responses log is no longer valid JSON'); }
    });
    await check('dispute on a recharge that is not Success → refused', async () => {
        const rid = reqId('dispf');
        const r = await recharge('AT01', 107, 'dispf', { reqId: rid });
        const d = await api('/dispute-request', { resId: r.body.responseId });
        expect(d.code === 401 && (await rowFor(rid)).status === 'Failed', `HTTP ${d.code}, status ${(await rowFor(rid)).status}`);
    });

    // ── 10b. When something breaks (refund only when allowed) ───────────────
    group('10b. When something breaks — refund only if no vendor was called or the vendor said Failed');
    await resetRateLimits();
    await check('account number longer than 50 characters → 400, nothing charged (was: free money)', async () => {
        const before = await wallet();
        const rid = reqId('longacc');
        const r = await api('/recharge-request', { accountNumber: '9'.repeat(300), operator: 'AT01', amount: 100, reqId: rid });
        expect(r.code === 400, `HTTP ${r.code}`);
        expect(sameMoney(before, await wallet()), `wallet moved ${rupee(await wallet() - before)} (money created from nothing)`);
        expect(!(await rowFor(rid)), 'a recharge row was stored');
    });
    await check('reqId longer than 100 characters → 400, nothing charged', async () => {
        const before = await wallet();
        const r = await api('/recharge-request', { accountNumber: ACCOUNT, operator: 'AT01', amount: 100, reqId: 'R'.repeat(150) });
        expect(r.code === 400, `HTTP ${r.code}`);
        expect(sameMoney(before, await wallet()), 'wallet changed');
    });
    const baseUrl = saved.api1.url;
    const forceVendor = (mode) => q('UPDATE recharge_apis SET recharge_request_url = ? WHERE id = 1', [baseUrl + '&force=' + mode]);
    try {
        await forceVendor('longref');
        await check('vendor Success with a 150-character reference → Success, charged once, reference trimmed', async () => {
            const before = await wallet();
            const rid = reqId('longref');
            const r = await recharge('AT01', 100, 'longref', { reqId: rid });
            expect(r.code === 200 && r.body.status === 'Success', `HTTP ${r.code} ${r.body.status} — ${r.body.message || ''}`);
            expect(sameMoney(before - await wallet(), expectedDebit('AT01', 100)), `wallet moved ${rupee(before - await wallet())}`);
            const row = await checkRow(rid, { status: 'Success', debit: expectedDebit('AT01', 100), op: 'AT01' });
            expect(String(row.live_id).length === 100, `live_id length ${String(row.live_id).length}`);
        });
        // Temporary trigger = a database error at the exact moment ArcPay24 saves the vendor's reply
        await q('DROP TRIGGER IF EXISTS arcpay24_test_db_error');
        await q(`CREATE TRIGGER arcpay24_test_db_error BEFORE UPDATE ON recharges FOR EACH ROW
                 BEGIN IF NEW.vendor_id = 'SIMULATED-DB-ERROR' THEN
                   SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'simulated database error (test)'; END IF; END`);
        await forceVendor('savefail');
        await check('vendor said Success, then a database error → NOT refunded, Pending for admin (202)', async () => {
            const before = await wallet();
            const rid = reqId('savefail');
            const r = await recharge('AT01', 100, 'savefail', { reqId: rid });
            expect(r.code === 202 && r.body.status === 'Pending', `HTTP ${r.code} ${r.body.status} — the client must not be told Failed`);
            const want = expectedDebit('AT01', 100);
            expect(sameMoney(before - await wallet(), want), `wallet moved ${rupee(before - await wallet())}, expected ${rupee(want)} kept (customer was recharged)`);
            const row = await checkRow(rid, { status: 'Pending', debit: want, op: 'AT01' });
            expect(String(row.message).includes('needs check'), `message "${row.message}"`);
            return 'debit kept, flagged "needs check"';
        });
        await forceVendor('failsavefail');
        await check('vendor said Failed, then a database error → refunded once, record says ₹0', async () => {
            const before = await wallet();
            const rid = reqId('failsave');
            const r = await recharge('AT01', 100, 'failsave', { reqId: rid });
            expect(r.body.status === 'Failed', `${r.code} ${r.body.status}`);
            expect(sameMoney(before, await wallet()), `wallet moved ${rupee(before - await wallet())}, expected full refund`);
            await checkRow(rid, { status: 'Failed', debit: 0, op: 'AT01' });
        });
    } finally {
        await q('DROP TRIGGER IF EXISTS arcpay24_test_db_error').catch(() => {});
        await q('UPDATE recharge_apis SET recharge_request_url = ? WHERE id = 1', [baseUrl]);
    }

    // ── 10c. Refund, admin and wallet safety ────────────────────────────────
    group('10c. Refunds, admin actions and wallet changes at the same time');
    await resetRateLimits();
    const setVendorUrl = (url) => q('UPDATE recharge_apis SET recharge_request_url = ? WHERE id = 1', [url]);
    const debit100 = expectedDebit('AT01', 100);
    try {
        await adminLogin();
        for (const [name, account] of [['with a hidden &amount=999', '9876543210&amount=999'], ['with letters', '98765abcde'], ['too short', '12345']]) {
            await check(`account number ${name} → 400, vendor not called, nothing charged`, async () => {
                const before = await wallet();
                const rid = reqId('badacc');
                const r = await api('/recharge-request', { accountNumber: account, operator: 'AT01', amount: 100, reqId: rid });
                expect(r.code === 400, `HTTP ${r.code}`);
                expect(sameMoney(before, await wallet()) && !(await rowFor(rid)), 'wallet changed or a row was stored');
            });
        }
        await check('admin sets Failed while the vendor is still working → refused, result saved, charged once', async () => {
            await setVendorUrl(baseUrl + '&force=success&delay=1500');
            const before = await wallet();
            const rid = reqId('inproc');
            const pending = recharge('AT01', 100, 'inproc', { reqId: rid });
            const row = await waitForRow(rid);
            await adminSetStatus(row.id, 'Failed');
            expect((await rowFor(rid)).status === 'Pending', 'admin could change a recharge that is still running');
            const r = await pending;
            expect(r.body.status === 'Success', `client got ${r.body.status}`);
            expect(sameMoney(before - await wallet(), debit100), `wallet moved ${rupee(before - await wallet())}, expected ${rupee(debit100)}`);
            await checkRow(rid, { status: 'Success', debit: debit100, op: 'AT01' });
        });
        await check('admin already refunded it, then the vendor says Failed → refunded once, not twice', async () => {
            await setVendorUrl(baseUrl + '&force=fail&delay=1500');
            const before = await wallet();
            const rid = reqId('dblref');
            const pending = recharge('AT01', 100, 'dblref', { reqId: rid });
            const row = await waitForRow(rid);
            await q('UPDATE recharges SET updated_at = NOW() - INTERVAL 10 MINUTE WHERE id = ?', [row.id]); // past the 5-minute guard
            await adminSetStatus(row.id, 'Failed');
            expect(sameMoney(before, await wallet()), 'admin refund did not arrive');
            const r = await pending;
            expect(r.body.status === 'Failed', `client got ${r.body.status}`);
            expect(sameMoney(before, await wallet()), `refunded twice: wallet is ${rupee(await wallet() - before)} too high`);
            await checkRow(rid, { status: 'Failed', debit: 0, op: 'AT01' });
        });
        await check('vendor says Failed but the refund itself fails → client told Pending, admin can refund it', async () => {
            await setVendorUrl(baseUrl + '&force=fail');
            const before = await wallet();
            const rid = reqId('reffail');
            await q('DROP TRIGGER IF EXISTS arcpay24_test_refund_error');
            await q(`CREATE TRIGGER arcpay24_test_refund_error BEFORE UPDATE ON wallets FOR EACH ROW
                     BEGIN IF NEW.balance > OLD.balance THEN
                       SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'simulated refund error (test)'; END IF; END`);
            const r = await recharge('AT01', 100, 'reffail', { reqId: rid });
            await q('DROP TRIGGER arcpay24_test_refund_error');
            expect(r.code === 202 && r.body.status === 'Pending', `HTTP ${r.code} ${r.body.status} — money is still held, the client must not be told Failed`);
            const row = await checkRow(rid, { status: 'Pending', debit: debit100, op: 'AT01' });
            expect(row.message === 'Refund failed - needs check', `message "${row.message}"`);
            await adminSetStatus(row.id, 'Failed');
            expect(sameMoney(before, await wallet()), `wallet moved ${rupee(before - await wallet())} after the admin refund`);
            await checkRow(rid, { status: 'Failed', debit: 0, op: 'AT01' });
        });
        await setVendorUrl(baseUrl + '&force=success');
        await check('Disputed → admin Refunded: money back once, a second click adds nothing', async () => {
            const before = await wallet();
            const rid = reqId('disref');
            await recharge('AT01', 100, 'disref', { reqId: rid });
            const row = await rowFor(rid);
            await adminSetStatus(row.id, 'Disputed');
            expect((await rowFor(rid)).status === 'Disputed', 'admin could not mark it Disputed');
            await Promise.all([adminSetStatus(row.id, 'Refunded'), adminSetStatus(row.id, 'Refunded')]);
            expect(sameMoney(before, await wallet()), `wallet moved ${rupee(await wallet() - before)}, expected full refund once`);
            await checkRow(rid, { status: 'Refunded', debit: 0, op: 'AT01' });
        });
        await check('15 admin clicks that change nothing → app still answers (was: froze after about 10)', async () => {
            const rid = reqId('leak');
            await recharge('AT01', 100, 'leak', { reqId: rid });
            const row = await rowFor(rid);
            for (let i = 0; i < 15; i++) await adminSetStatus(i % 2 ? row.id : 99999999, i % 3 ? 'Success' : 'Wrong');
            const r = await recharge('AT01', 100, 'leak2', {}, 10000);
            expect(r.body.status === 'Success', `HTTP ${r.code} ${r.body.status}`);
        });
        await check('admin adds ₹500 while a recharge is being debited → both are kept', async () => {
            await q('DROP TRIGGER IF EXISTS arcpay24_test_slow_debit');
            await q(`CREATE TRIGGER arcpay24_test_slow_debit BEFORE INSERT ON recharges FOR EACH ROW
                     BEGIN IF NEW.mobile_number = '9000000099' THEN DO SLEEP(1); END IF; END`);
            const before = await wallet();
            const pending = recharge('AT01', 100, 'race', { accountNumber: '9000000099' });
            await sleep(400);
            await adminMoney('add', 500);
            await pending;
            await q('DROP TRIGGER arcpay24_test_slow_debit');
            const moved = await wallet() - before;
            await adminMoney('withdraw', 500);
            expect(sameMoney(moved, 500 - debit100), `wallet moved ${rupee(moved)}, expected ${rupee(500 - debit100)}`);
            expect(sameMoney(before - await wallet(), debit100), 'withdraw did not bring the wallet back');
        });
        await check('the same fund request approved twice at once → added once', async () => {
            const f = await q(`INSERT INTO fund_requests (user_id, outlet_name, bank_name, payment_method, utr, requested_amount, mobile_number_in_bank, status, amount_to_transfer)
                               VALUES (?, 'Test', 'Test', 'UPI', ?, '200', '9000000002', 'Pending', '200')`, [UID, reqId('fund')]);
            const before = await wallet();
            const approve = () => adminFetch('/admin/bank/fund-request', { fid: f.insertId, uid: UID, pin: ADMIN_PIN, status: 'Approved' });
            await Promise.all([approve(), approve()]);
            const moved = await wallet() - before;
            if (moved > 0) await adminMoney('withdraw', moved);
            await q('DELETE FROM fund_requests WHERE id = ?', [f.insertId]);
            expect(sameMoney(moved, 200), `wallet moved ${rupee(moved)}, expected ₹200.00`);
        });
        await check('vendor log: indented in the database, real JSON in the admin popup, reason saved when the vendor is down', async () => {
            await setVendorUrl('http://127.0.0.1:9/recharge?mobile={MOBILE}&amount={AMOUNT}&op={OPERATOR}&tid={TID}');
            const rid = reqId('down');
            const r = await recharge('AT01', 100, 'down', { reqId: rid });
            expect(r.body.status === 'Pending', `client got ${r.body.status}`);
            const row = await checkRow(rid, { status: 'Pending', debit: debit100, op: 'AT01' });
            expect(row.responses.startsWith('[\n  {\n'), 'stored log is not indented');
            const popup = await (await adminFetch(`/admin/report/res?rid=${row.id}`)).json();
            expect(Array.isArray(popup.responses), 'popup still gets JSON inside a string');
            expect(popup.responses[0].response?.error, `no reason saved: ${JSON.stringify(popup.responses[0].response)}`);
            return popup.responses[0].response.error;
        });
    } catch (e) {
        fail('group 10c could run', e.message);
    } finally {
        for (const t of ['arcpay24_test_refund_error', 'arcpay24_test_slow_debit']) await q(`DROP TRIGGER IF EXISTS ${t}`).catch(() => {});
        await setVendorUrl(baseUrl);
    }

    // ── 10d. Vendor refusals, messages and dates ────────────────────────────
    group('10d. Vendor refuses with an HTTP error, clear messages, recharge date');
    await resetRateLimits();
    const switchRow = await one('SELECT id, recharge_api_id FROM user_api_switches WHERE user_id = ?', [UID]);
    try {
        await setSwitch('user_wise');
        for (const [name, query, status, http] of [
            ['403 + clear Failed → Failed, refunded, vendor reason not shown', '&http=403', 'Failed', 422],
            ['500 + Failed → stays Pending', '&http=500', 'Pending', 202],
            ['408 timeout + Failed → stays Pending', '&http=408', 'Pending', 202],
            ['403 + unclear reply → stays Pending', '&http=403&body=unclear', 'Pending', 202],
            ['403 + Success → stays Pending', '&http=403&body=ok', 'Pending', 202],
            ['403 + HTML page → stays Pending', '&http=403&body=html', 'Pending', 202],
        ]) {
            await check(`vendor answers HTTP ${name}`, async () => {
                await setVendorUrl(baseUrl + query);
                const before = await wallet();
                const rid = reqId('httperr');
                const r = await recharge('AT01', 100, 'httperr', { reqId: rid });
                expect(r.code === http && r.body.status === status, `HTTP ${r.code} ${r.body.status}`);
                const debit = status === 'Pending' ? debit100 : 0;
                expect(sameMoney(before - await wallet(), debit), `wallet moved ${rupee(before - await wallet())}`);
                const row = await checkRow(rid, { status, debit, op: 'AT01' });
                expect(!JSON.stringify(r.body).includes('SECRET'), 'the client can see the vendor reason');
                if (status === 'Failed') {
                    expect(r.body.message === 'Recharge failed.', `message "${r.body.message}"`);
                    expect(row.responses.includes('SECRET VENDOR REASON'), 'vendor reason missing from the admin log');
                }
            });
        }
        await setVendorUrl(baseUrl);
        await rechargeCase('vendor says Failed → message "Recharge failed."', { op: 'AT01', amount: 107, http: 422, status: 'Failed', debited: false, message: 'Recharge failed.', label: 'msgfail' });
        await q('UPDATE user_api_switches SET recharge_api_id = NULL WHERE user_id = ?', [UID]);
        await rechargeCase('no vendor set for the user → clear message, refunded', { op: 'AT01', amount: 100, http: 422, status: 'Failed', debited: false, message: 'not set for your account', label: 'nouser' });
        await q('UPDATE user_api_switches SET recharge_api_id = ? WHERE user_id = ?', [switchRow.recharge_api_id, UID]);
        const op2 = await one('SELECT recharge_api FROM operators WHERE id = 2');
        await setSwitch('operator_wise');
        await q('UPDATE operators SET recharge_api = NULL WHERE id = 2');
        await rechargeCase('no vendor set for the operator → clear message, refunded', { op: 'AT01', amount: 100, http: 422, status: 'Failed', debited: false, message: 'not set for this operator', label: 'noop' });
        await q('UPDATE operators SET recharge_api = ? WHERE id = 2', [op2.recharge_api]);
        await setSwitch('user_wise');
        await check('same reqId from another user is allowed, from the same user it is a duplicate', async () => {
            const rid = reqId('shared');
            await q('INSERT INTO recharge_request_ids (user_id, request_id) VALUES (1, ?)', [rid]);
            const a = await recharge('AT01', 100, 'shared', { reqId: rid });
            const b = await recharge('AT01', 100, 'shared', { reqId: rid });
            await q('DELETE FROM recharge_request_ids WHERE user_id = 1 AND request_id = ?', [rid]);
            expect(a.code === 200, `other user's reqId blocked this one: HTTP ${a.code}`);
            expect(b.code === 409 && /Duplicate reqId/.test(b.body.msg), `HTTP ${b.code} ${b.body.msg}`);
        });
        await check('recharge date stays the same when the recharge is changed later', async () => {
            const rid = reqId('date');
            await recharge('AT01', 100, 'date', { reqId: rid });
            const row = await rowFor(rid);
            await q("UPDATE recharges SET created_at = '2026-01-15 10:00:00' WHERE id = ?", [row.id]);
            await adminSetStatus(row.id, 'Refunded');
            const after = await one("SELECT status, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS d FROM recharges WHERE id = ?", [row.id]);
            expect(after.status === 'Refunded', `status ${after.status}`);
            expect(after.d === '2026-01-15 10:00:00', `date moved to ${after.d} — run database/recharges_created_at.sql`);
        });
    } catch (e) {
        fail('group 10d could run', e.message);
    } finally {
        await setVendorUrl(baseUrl);
        await q('UPDATE user_api_switches SET recharge_api_id = ? WHERE user_id = ?', [switchRow.recharge_api_id, UID]);
        await q('UPDATE operators SET recharge_api = 1 WHERE id = 2 AND recharge_api IS NULL');
    }

    // ── 10e. Indian time ────────────────────────────────────────────────────
    group('10e. Dates and reports use Indian time (IST)');
    await resetRateLimits();
    const marks = [['2020-02-09 23:30:00', 3], ['2020-02-10 00:30:00', 40], ['2020-02-10 23:30:00', 500], ['2020-02-11 00:30:00', 6000]];
    const removeMarks = () => q("DELETE FROM recharges WHERE request_id LIKE ?", [`IST-${RUN}-%`]);
    try {
        await q("SET time_zone = '+05:30'");
        await adminLogin();
        await check('a new recharge is saved with the right time and shown in IST', async () => {
            const rid = reqId('ist');
            const start = Date.now() / 1000;
            await recharge('AT01', 100, 'ist', { reqId: rid });
            const row = await one("SELECT UNIX_TIMESTAMP(created_at) AS u, DATE_FORMAT(created_at, '%h:%i:%s %p') AS t FROM recharges WHERE request_id = ?", [rid]);
            expect(Math.abs(Number(row.u) - start) < 10, `saved ${((Number(row.u) - start) / 3600).toFixed(1)} hours wrong`);
            const page = await (await adminFetch('/admin/live')).text();
            expect(page.includes(row.t), `live page does not show ${row.t}`);
            return row.t;
        });
        for (const [t, amount] of marks) {
            await q(`INSERT INTO recharges (user_id, outlet_name, mobile_number, operator_id, operator_name, request_id, response_id, status, amount, debited_amount, response_time, api_id, created_at)
                     VALUES (?, 'Test', ?, 2, 'Airtel', ?, ?, 'Success', ?, ?, '1 seconds', 1, ?)`, [UID, ACCOUNT, `IST-${RUN}-${amount}`, `IST-${RUN}-${amount}`, amount, amount, t]);
        }
        // 10 Feb in IST = ₹40 (00:30) + ₹500 (23:30)
        for (const name of ['operator-day-book', 'api-day-book', 'date-book']) {
            await check(`admin ${name}: 10 Feb counts only 10 Feb in IST`, async () => {
                const page = await (await adminFetch(`/admin/report/${name}?date=2020-02-10`)).text();
                expect(/\b540(\.00)?\b/.test(page), 'total is not ₹540');
            });
        }
        const onlyThatDay = (page) => [3, 40, 500, 6000].filter(a => page.includes(`IST-${RUN}-${a}`)).join(',');
        await check('admin recharge report: date filter uses IST days', async () => {
            const got = onlyThatDay(await (await adminFetch('/admin/report?f=2020-02-10&t=2020-02-10')).text());
            expect(got === '40,500', `rows shown: ${got}`);
        });
        await adminLogin('9000000002', 'Api@123', '/user/api/edit-self');
        await check('user recharge report: date filter uses IST days', async () => {
            const got = onlyThatDay(await (await adminFetch('/user/report?f=2020-02-10&t=2020-02-10')).text());
            expect(got === '40,500', `rows shown: ${got}`);
        });
        await check('user day book opens and counts only that IST day', async () => {
            const res = await adminFetch('/user/report/daybook?date=2020-02-10');
            expect(res.status === 200, `HTTP ${res.status}`);
            expect(/\b540(\.00)?\b/.test(await res.text()), 'total is not ₹540');
        });
    } catch (e) {
        fail('group 10e could run', e.message);
    } finally {
        await removeMarks();
        await q('SET time_zone = @@global.time_zone');
    }

    // ── 10f. Callbacks to clients ───────────────────────────────────────────
    group('10f. Callbacks to our clients (webhooks)');
    await resetRateLimits();
    const inbox = await startReceiver();
    const SECRET = 'test-signing-secret';
    const setCallback = (url, method = 'POST') => q('UPDATE users SET callback_url = ?, callback_method = ?, callback_secret = ? WHERE id = ?', [url, method, SECRET, UID]);
    const deliveriesFor = async (rid) => q('SELECT * FROM webhook_deliveries WHERE recharge_id = ? ORDER BY id', [(await rowFor(rid)).id]);
    const dueNow = () => q("UPDATE webhook_deliveries SET next_attempt_at = NOW() - INTERVAL 1 SECOND WHERE status = 'pending'");
    try {
        await setSwitch('user_wise');
        await setCallback(`${inbox.url}/cb`);
        await check('Success → signed POST with the right values', async () => {
            const rid = reqId('cbok');
            const r = await recharge('AT01', 100, 'cbok', { reqId: rid });
            const got = await inbox.waitFor((m) => m.json?.reqId === rid);
            expect(got.method === 'POST', `sent as ${got.method}`);
            expect(got.headers['x-signature'] === crypto.createHmac('sha256', SECRET).update(got.raw).digest('hex'), 'wrong X-Signature');
            const { json } = got;
            expect(json.status === 'Success' && json.responseId === r.body.responseId && json.liveId === r.body.liveId, `values: ${got.raw}`);
            expect(json.amount === 100 && sameMoney(json.debited, expectedDebit('AT01', 100)) && json.account === ACCOUNT && json.operatorCode === 'AT01', `values: ${got.raw}`);
            expect(/\+05:30$/.test(json.updatedAt), `time ${json.updatedAt}`);
        });
        await check('Failed → callback says Failed, nothing debited; Pending → no callback yet', async () => {
            const bad = reqId('cbfail'), wait = reqId('cbpend'), refused = reqId('cbmin');
            await recharge('AT01', 107, 'cbfail', { reqId: bad });
            await recharge('AT01', 109, 'cbpend', { reqId: wait });
            await recharge('RJ01', 5, 'cbmin', { reqId: refused });
            const got = await inbox.waitFor((m) => m.json?.reqId === bad);
            expect(got.json.status === 'Failed' && got.json.debited === 0, got.raw);
            expect((await inbox.waitFor((m) => m.json?.reqId === refused)).json.status === 'Failed', 'no callback for a recharge below the minimum');
            await sleep(700);
            expect(!inbox.messages.some((m) => m.json?.reqId === wait), 'a Pending recharge was reported');
        });
        await check('admin refund → callback says Refunded', async () => {
            await adminLogin();
            const rid = reqId('cbrefund');
            await recharge('AT01', 100, 'cbrefund', { reqId: rid });
            await adminSetStatus((await rowFor(rid)).id, 'Refunded');
            await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Refunded' && m.json.debited === 0);
        });
        await check('GET: {placeholders} are filled in and encoded', async () => {
            await setCallback(`${inbox.url}/get?ref={reqID}&rid={resId}&s={status}&op={op}`, 'GET');
            const rid = `${reqId('cbget')} &x=1`;
            const r = await recharge('AT01', 100, 'cbget', { reqId: rid });
            const got = await inbox.waitFor((m) => m.method === 'GET' && m.query.ref === rid);
            expect(got.query.s === 'Success' && got.query.op === 'AT01' && got.query.rid === r.body.responseId && !('x' in got.query), JSON.stringify(got.query));
        });
        await check('client server down → tried again later, then delivered', async () => {
            await setCallback(`${inbox.url}/cb`);
            inbox.answer = 500;
            const rid = reqId('cbretry');
            await recharge('AT01', 100, 'cbretry', { reqId: rid });
            await inbox.waitFor((m) => m.json?.reqId === rid);
            await sleep(300);
            let [row] = await deliveriesFor(rid);
            expect(row.status === 'pending' && row.attempts === 1 && row.http_status === 500, `after the 1st try: ${row.status}, ${row.attempts} tries, HTTP ${row.http_status}`);
            inbox.answer = 200;
            await dueNow();
            await until(async () => (await deliveriesFor(rid))[0].status === 'delivered', 9000, 'not delivered on the 2nd try');
            [row] = await deliveriesFor(rid);
            expect(row.attempts === 2, `${row.attempts} tries`);
        });
        await check('old status still waiting when a newer one comes → only the newer is sent', async () => {
            inbox.answer = 500;
            const rid = reqId('cborder');
            await recharge('AT01', 100, 'cborder', { reqId: rid });
            await inbox.waitFor((m) => m.json?.reqId === rid);
            inbox.answer = 200;
            await adminSetStatus((await rowFor(rid)).id, 'Refunded');
            await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Refunded');
            await dueNow();
            await until(async () => (await deliveriesFor(rid))[0].status === 'replaced', 9000, 'the old status was not replaced');
            const sent = inbox.messages.filter((m) => m.json?.reqId === rid).map((m) => m.json.status).join(',');
            expect(sent === 'Success,Refunded', `sent: ${sent}`);
        });
        await check('a slow client server does not slow down recharges', async () => {
            inbox.delay = 3000;
            const r = await recharge('AT01', 100, 'cbslow');
            inbox.delay = 0;
            expect(r.code === 200 && r.ms < 1500, `HTTP ${r.code} after ${r.ms} ms`);
        });
    } catch (e) {
        fail('group 10f could run', e.message);
    } finally {
        await q('UPDATE users SET callback_url = NULL WHERE id = ?', [UID]);
    }

    // ── 10g. Callbacks from vendors ─────────────────────────────────────────
    group('10g. Callbacks from vendors');
    await resetRateLimits();
    const KEY = crypto.randomBytes(24).toString('hex');
    const setVendor = (values) => q('UPDATE recharge_apis SET ? WHERE id = 1', [values]);
    const fromVendor = async (body, { key = KEY, method = 'POST', type = 'application/json', secret, headers = {} } = {}) => {
        const raw = method === 'POST' ? JSON.stringify(body) : undefined;
        const url = `${APP}/vendor-callback/${key}${method === 'GET' ? `?${new URLSearchParams(body)}` : ''}`;
        if (secret) headers = { 'X-Signature': crypto.createHmac('sha256', secret).update(raw).digest('hex'), ...headers };
        const res = await fetch(url, { method, body: raw, headers: { ...(raw ? { 'Content-Type': type } : {}), ...headers } });
        return res.status;
    };
    const lastResult = async (rechargeId) => (await one('SELECT result, note FROM vendor_callbacks WHERE recharge_id = ? ORDER BY id DESC LIMIT 1', [rechargeId]))?.result;
    // A Pending recharge (amount ends in 9), as a vendor that answers later leaves it.
    const pendingRecharge = async (label) => {
        const before = await wallet();
        const rid = reqId(label);
        const r = await recharge('AT01', 109, label, { reqId: rid });
        expect(r.body.status === 'Pending', `recharge is ${r.body.status}`);
        return { rid, before, row: await rowFor(rid) };
    };
    const vendorUrl = saved.api1.url;
    try {
        await setVendor({
            callback_enabled: 1, callback_key: KEY, callback_ref_key: 'client_ref', callback_vendor_id_key: 'order_id', callback_status_key: 'status',
            callback_liveid_key: 'operator_ref', callback_success_codes: 'completed', callback_failed_codes: 'failed', callback_secret: null, callback_ips: null, callback_signature_header: null,
        });
        const message = (row, status, extra = {}) => ({ client_ref: String(row.id), order_id: row.vendor_id, status, operator_ref: 'OPCB123', amount: 109, ...extra });
        await check('Pending + "completed" → Success with the live id, wallet not touched again', async () => {
            const { rid, row } = await pendingRecharge('vcok');
            const before = await wallet();
            expect(await fromVendor(message(row, 'completed')) === 200, 'not accepted');
            const after = await rowFor(rid);
            expect(after.status === 'Success' && after.live_id === 'OPCB123', `${after.status}, live id ${after.live_id}`);
            expect(sameMoney(before, await wallet()), 'the wallet moved');
            expect(JSON.parse(after.responses).at(-1).type === 'vendor-callback', 'not in the recharge log');
        });
        await check('Pending + "failed", sent 8 times at once → refunded exactly once', async () => {
            const { rid, before, row } = await pendingRecharge('vcfail');
            await Promise.all(Array.from({ length: 8 }, () => fromVendor(message(row, 'failed'))));
            const after = await rowFor(rid);
            expect(after.status === 'Failed' && Number(after.debited_amount) === 0, `${after.status}, debited ${after.debited_amount}`);
            expect(sameMoney(before, await wallet()), `wallet is ${rupee(await wallet())}, expected ${rupee(before)}`);
        });
        await check('GET callback, and JSON sent as text/plain, work too', async () => {
            const a = await pendingRecharge('vcget');
            expect(await fromVendor(message(a.row, 'COMPLETED'), { method: 'GET' }) === 200, 'GET not accepted');
            expect((await rowFor(a.rid)).status === 'Success', 'GET did not finish it');
            const b = await pendingRecharge('vctext');
            await fromVendor(message(b.row, 'completed'), { type: 'text/plain' });
            expect((await rowFor(b.rid)).status === 'Success', 'text/plain did not finish it');
        });
        const heard = (rid) => inbox.messages.filter((m) => m.json?.reqId === rid).map((m) => m.json.status).join(',');
        await setCallback(`${inbox.url}/cb`);
        await check('vendor reverses a Success (5 times at once) → Failed, refunded once, client is told', async () => {
            const before = await wallet();
            const rid = reqId('vcrev');
            await recharge('AT01', 100, 'vcrev', { reqId: rid });
            await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Success');
            const row = await rowFor(rid);
            await Promise.all(Array.from({ length: 5 }, () => fromVendor(message(row, 'failed'))));
            const after = await rowFor(rid);
            expect(after.status === 'Failed' && Number(after.debited_amount) === 0 && sameMoney(before, await wallet()), `${after.status}, wallet ${rupee(await wallet())}, expected ${rupee(before)}`);
            const got = await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Failed');
            expect(got.json.debited === 0, got.raw);
            await sleep(700);
            expect(heard(rid) === 'Success,Failed', `client heard ${heard(rid)}`);
        });
        await check('client disputes, vendor accepts → client hears Disputed, then Refunded; money back once', async () => {
            const before = await wallet();
            const rid = reqId('vcdisp');
            const r = await recharge('AT01', 100, 'vcdisp', { reqId: rid });
            await inbox.waitFor((m) => m.json?.reqId === rid);
            expect((await api('/dispute-request', { resId: r.body.responseId })).body.status === 'Disputed', 'the dispute was refused');
            await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Disputed');
            const row = await rowFor(rid);
            await fromVendor(message(row, 'failed'));
            await fromVendor(message(row, 'failed'));
            await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Refunded');
            expect((await rowFor(rid)).status === 'Refunded' && sameMoney(before, await wallet()), 'not refunded exactly once');
            expect(await lastResult(row.id) === 'duplicate', `the repeat gave ${await lastResult(row.id)}`);
        });
        await check('late Success after a refund → client not charged; admin changes it → client is told', async () => {
            const { rid, row } = await pendingRecharge('vcflip');
            await fromVendor(message(row, 'failed'));
            const back = await wallet();
            await fromVendor(message(row, 'completed'));
            expect((await rowFor(rid)).status === 'Failed' && sameMoney(back, await wallet()), 'a refunded recharge changed');
            expect(await lastResult(row.id) === 'needs_review', `result ${await lastResult(row.id)}`);
            await adminLogin();
            await adminSetStatus(row.id, 'Success', 'OPCB123');
            await inbox.waitFor((m) => m.json?.reqId === rid && m.json.status === 'Success');
            const charged = await wallet();
            expect(sameMoney(back - charged, expectedDebit('AT01', 109)), 'the admin change did not charge the client');
            // The vendor's old "failed" comes once more: the admin already decided
            await fromVendor(message(row, 'failed'));
            expect((await rowFor(rid)).status === 'Success' && sameMoney(charged, await wallet()), 'an old callback undid the admin decision');
        });
        await q('UPDATE users SET callback_url = NULL WHERE id = ?', [UID]);
        await check('unknown status, unknown id, other vendor\'s id → nothing changes', async () => {
            const { rid, row } = await pendingRecharge('vcodd');
            const before = await wallet();
            for (const body of [message(row, 'processing'), message(row, ''), message(row, 'failed', { order_id: 'SOMEONE-ELSE' }), { status: 'failed' }, { client_ref: '99999999', status: 'failed' }, { client_ref: `${row.id} OR 1=1`, status: 'failed' }]) {
                expect(await fromVendor(body) === 200, `not answered with 200: ${JSON.stringify(body)}`);
            }
            expect((await rowFor(rid)).status === 'Pending' && sameMoney(before, await wallet()), 'something changed');
            // Not from the vendor that has this recharge
            await addFailoverApi();
            const otherKey = crypto.randomBytes(24).toString('hex');
            await q("UPDATE recharge_apis SET callback_enabled = 1, callback_key = ?, callback_ref_key = 'client_ref', callback_success_codes = 'completed', callback_failed_codes = 'failed' WHERE id = ?", [otherKey, failoverApiId]);
            await fromVendor({ client_ref: String(row.id), status: 'failed' }, { key: otherKey });
            expect((await rowFor(rid)).status === 'Pending' && sameMoney(before, await wallet()), 'another vendor could fail the recharge');
            await removeFailoverApi();
        });
        await check('wrong key, callback turned off, wrong signature, wrong IP → refused', async () => {
            const { rid, row } = await pendingRecharge('vcauth');
            const body = message(row, 'failed');
            expect(await fromVendor(body, { key: '0'.repeat(48) }) === 404, 'a wrong key was accepted');
            await setVendor({ callback_secret: 'vendor-secret' });
            expect(await fromVendor(body) === 401, 'accepted without a signature');
            expect(await fromVendor(body, { secret: 'wrong' }) === 401, 'accepted with a wrong signature');
            expect(await fromVendor(body, { method: 'GET' }) === 401, 'an unsigned GET was accepted');
            await setVendor({ callback_ips: '203.0.113.9' });
            expect(await fromVendor(body, { secret: 'vendor-secret' }) === 401, 'accepted from a wrong IP');
            await setVendor({ callback_ips: null, callback_enabled: 0 });
            expect(await fromVendor(body, { secret: 'vendor-secret' }) === 404, 'accepted while turned off');
            expect((await rowFor(rid)).status === 'Pending', 'the recharge changed');
            await setVendor({ callback_enabled: 1 });
            expect(await fromVendor(body, { secret: 'vendor-secret' }) === 200, 'the right signature was refused');
            expect((await rowFor(rid)).status === 'Failed', 'the signed callback did nothing');
            await setVendor({ callback_secret: null });
        });
        await check('callback arrives while the vendor call is still running → waits, then refunded once', async () => {
            await setVendor({ recharge_request_url: `${vendorUrl}&force=pending&delay=1500` });
            const before = await wallet();
            const rid = reqId('vcearly');
            const running = recharge('AT01', 100, 'vcearly', { reqId: rid });
            const row = await waitForRow(rid);
            await sleep(300);
            await fromVendor({ client_ref: String(row.id), status: 'failed' });
            expect(await lastResult(row.id) === 'deferred' && (await rowFor(rid)).status === 'Pending', 'it was applied during the vendor call');
            expect((await running).body.status === 'Pending', 'the recharge did not end as Pending');
            await until(async () => (await rowFor(rid)).status === 'Failed', 12000, 'the waiting callback was not applied');
            expect(sameMoney(before, await wallet()), 'not refunded exactly once');
        });
        await check('vendor callback → our client is told too', async () => {
            await setVendor({ recharge_request_url: vendorUrl });
            await setCallback(`${inbox.url}/cb`);
            const { rid, row } = await pendingRecharge('vcchain');
            await fromVendor(message(row, 'completed'));
            const got = await inbox.waitFor((m) => m.json?.reqId === rid);
            expect(got.json.status === 'Success' && got.json.liveId === 'OPCB123', got.raw);
        });
    } catch (e) {
        fail('group 10g could run', e.message);
    } finally {
        await setVendor({ recharge_request_url: vendorUrl });
        await q('UPDATE users SET callback_url = NULL WHERE id = ?', [UID]);
        await inbox.close();
    }

    // ── 10h. Recharge APIs, report pages, BI dashboard ──────────────────────
    group('10h. API balances, report pages, BI dashboard');
    await resetRateLimits();
    const json = async (path) => { const res = await adminFetch(path); return { status: res.status, body: await res.json().catch(() => null) }; };
    const day = (offset) => new Date(Date.now() + 5.5 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10);
    try {
        await q("SET time_zone = '+05:30'"); // the dates below are Indian dates
        await adminLogin();
        await check('balance: number shown; no URL, broken URL and wrong key each say why', async () => {
            const original = await one('SELECT balance_check_url AS u, balance_key AS k FROM recharge_apis WHERE id = 1');
            const get = async (u, k) => { await setVendor({ balance_check_url: u, balance_key: k }); return (await json('/admin/recharge-api/balance/1')).body; };
            try {
                const ok = await get(`${VENDOR}/balance`, 'balance');
                expect(ok.state === 'ok' && ok.balance === 50000, JSON.stringify(ok));
                expect((await get(null, 'balance')).state === 'not_set', 'no URL');
                const wrongs = [await get('http://127.0.0.1:9/x', 'balance'), await get(`${VENDOR}/balance`, 'nothere'), await get(`${VENDOR}/recharge?http=500`, 'balance')];
                expect(wrongs.every((w) => w.state === 'error' && w.message), JSON.stringify(wrongs));
            } finally { await setVendor({ balance_check_url: original.u, balance_key: original.k }); }
        });
        await check('edit API: spaces and line breaks are removed from every URL, an emptied URL is removed', async () => {
            const row = await one('SELECT * FROM recharge_apis WHERE id = 1');
            const formPage = await (await adminFetch('/admin/recharge-api/edit/1')).text();
            for (const name of ['recharge_request_url', 'status_key', 'response_id_key', 'success_codes', 'balance_key']) {
                const shown = formPage.match(new RegExp(`name="${name}"[^>]*?value="([^"]*)"`))?.[1] ?? formPage.match(new RegExp(`name="${name}"[^>]*>([^<]*)<`))?.[1];
                expect(shown?.replace(/&amp;/g, '&').replace(/&#x3D;/g, '=') === row[name], `the form shows "${shown}" for ${name}`);
            }
            const form = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && !(v instanceof Date)));
            await adminFetch('/admin/recharge-api/edit', { ...form, recharge_request_url: `  ${row.recharge_request_url.replace('&op', ' \n&op')} \t`, balance_check_url: ` ${row.balance_check_url} `, status_check_url: '   ', callback_enabled: '1' });
            const after = await one('SELECT * FROM recharge_apis WHERE id = 1');
            expect(after.recharge_request_url === row.recharge_request_url && after.balance_check_url === row.balance_check_url && after.status_check_url === null, `${after.recharge_request_url} | ${after.balance_check_url} | ${after.status_check_url}`);
        });
        await check('report pages: every recharge exactly once over all pages, filters kept', async () => {
            const total = Number((await one("SELECT COUNT(*) AS n FROM recharges WHERE status = 'Success'")).n);
            const apiName = (await one('SELECT name FROM recharge_apis WHERE id = 1')).name;
            const seen = [];
            let path = '/admin/report?status=Success&limit=10';
            for (let i = 0; path && i < 200; i++) {
                const page = await (await adminFetch(path)).text();
                seen.push(...[...page.matchAll(/data-show-log="(\d+)"/g)].map((m) => m[1]));
                expect(!/@!?component|undefined/.test(page) && page.includes(`>${apiName}<`), 'the page shows raw template code or no API name');
                const next = page.match(/href="(\?[^"]*)" rel="next"/)?.[1]?.replace(/&amp;/g, '&');
                expect(!next || /status=Success/.test(next), 'the filter is lost on the next page');
                path = next ? `/admin/report${next}` : null;
            }
            expect(seen.length === total && new Set(seen).size === total, `${seen.length} rows, ${new Set(seen).size} different, expected ${total}`);
            const past = await (await adminFetch('/admin/report?page=99999')).text();
            expect(/data-show-log/.test(past), 'a page after the last one is empty');
            return `${total} recharges`;
        });
        await check('status change from the report page (without reload) answers ok / not ok correctly', async () => {
            const rid = reqId('jsonstatus');
            await recharge('AT01', 100, 'jsonstatus', { reqId: rid });
            const { id } = await rowFor(rid);
            const change = async (status) => {
                const res = await fetch(`${APP}/admin/report/edit`, {
                    method: 'POST', headers: { Accept: 'application/json', cookie: Object.entries(adminSession.cookies).map(([k, v]) => `${k}=${v}`).join('; ') },
                    body: new URLSearchParams({ _csrf: adminSession.csrf, rec: id, status, live: '' }),
                });
                return { code: res.status, ...(await res.json()) };
            };
            const good = await change('Refunded');
            expect(good.code === 200 && good.ok === true, JSON.stringify(good));
            const bad = await change('Disputed');
            expect(bad.code === 422 && bad.ok === false && /Cannot change/.test(bad.message), JSON.stringify(bad));
        });
        await check('BI dashboard: admin totals = database', async () => {
            const { body } = await json(`/admin/bi-dashboard/data?range=custom&from=${day(-30)}&to=${day(0)}`);
            const sum = await one("SELECT COUNT(*) AS n, SUM(status = 'Success') AS s, SUM(IF(status = 'Success', amount, 0)) AS a FROM recharges WHERE created_at >= ?", [`${day(-30)} 00:00:00`]);
            expect(body.totals.total === Number(sum.n) && body.totals.success === Number(sum.s) && sameMoney(body.totals.amount, sum.a), `${JSON.stringify(body.totals)} / ${JSON.stringify(sum)}`);
            expect(body.series.length === 31 && Array.isArray(body.apis) && Array.isArray(body.users), 'days, APIs or users are missing');
            expect(body.series.reduce((n, d) => n + d.total, 0) === body.totals.total, 'days do not add up');
        });
        await check('BI dashboard: dates over 3 months back, in the future or reversed are refused', async () => {
            for (const [from, to] of [[day(-100), day(0)], [day(0), day(1)], [day(0), day(-2)], ['x', day(0)]]) {
                expect((await json(`/admin/bi-dashboard/data?range=custom&from=${from}&to=${to}`)).status === 422, `${from} to ${to} was accepted`);
            }
            for (const range of ['today', 'yesterday', '7days', 'week', 'month']) expect((await json(`/admin/bi-dashboard/data?range=${range}`)).status === 200, `${range} failed`);
        });
        await adminLogin('9000000002', 'Api@123', '/user/api/edit-self');
        await check('BI dashboard: a client sees only his own data, never APIs or other users', async () => {
            const other = await q(`INSERT INTO recharges (user_id, outlet_name, mobile_number, operator_id, operator_name, request_id, response_id, status, amount, debited_amount, api_id) VALUES (1, 'Other', '9', 2, 'Airtel', ?, ?, 'Success', 7777, 7777, 1)`, [`OTHER-${RUN}`, `OTHER-${RUN}`]);
            try {
                const mine = await one("SELECT SUM(IF(status = 'Success', amount, 0)) AS a FROM recharges WHERE user_id = ? AND created_at >= ?", [UID, `${day(0)} 00:00:00`]);
                for (const trick of ['', '&user=1', '&userId=1', '&user_id=1', '&api=1']) {
                    const { body } = await json(`/user/bi-dashboard/data?range=today${trick}`);
                    expect(sameMoney(body.totals.amount, mine.a), `${trick}: ${body.totals.amount}, own is ${mine.a}`);
                    expect(!('apis' in body) && !('users' in body) && !('activeUsers' in body.totals) && !JSON.stringify(body).includes('Mock Vendor'), 'admin data in the client answer');
                }
                for (const path of ['/admin/bi-dashboard', '/admin/bi-dashboard/data', '/admin/callback-logs', '/admin/recharge-api/balance/1']) {
                    const res = await adminFetch(path);
                    expect(res.status === 302 && /forbidden/.test(res.headers.get('location')), `${path} opened for a client (HTTP ${res.status})`);
                }
            } finally { await q('DELETE FROM recharges WHERE id = ?', [other.insertId]); }
        });
        await check('BI dashboard: every day balance (money added, spent, refunded on a later day)', async () => {
            const w = await one('SELECT id, balance FROM wallets WHERE user_id = ?', [UID]);
            const read = async () => (await json(`/user/bi-dashboard/data?range=custom&from=${day(-20)}&to=${day(-10)}`)).body.balances;
            const before = await read();
            const at = (n, time) => `${day(n)} ${time}`;
            const add = (label, status, debited, created, updated) => q(`INSERT INTO recharges (user_id, outlet_name, mobile_number, operator_id, operator_name, request_id, response_id, status, amount, debited_amount, commission, created_at, updated_at) VALUES (?, 'T', '9', 2, 'Airtel', ?, ?, ?, 100, ?, 3, ?, ?)`, [UID, `BAL-${RUN}-${label}`, `BAL-${RUN}-${label}`, status, debited, created, updated]);
            try {
                await q("INSERT INTO wallet_transfers (wallet_id, amount, closing_amount, transcation_type, transcation_status, transcation_initiator, remark, created_at) VALUES (?, '500', '0', 'add', 'Success', 'x', ?, ?), (?, '900', '0', 'add', 'Failed', 'x', ?, ?)", [w.id, `BAL-${RUN}`, at(-15, '10:00:00'), w.id, `BAL-${RUN}`, at(-15, '10:00:00')]);
                await add('spent', 'Success', 97, at(-14, '23:59:00'), at(-14, '23:59:01'));
                await add('late', 'Refunded', 0, at(-13, '12:00:00'), at(-11, '09:00:00'));
                const days = Object.fromEntries((await read()).map((d) => [d.day, d]));
                const base = Object.fromEntries(before.map((d) => [d.day, d.closing]));
                // Today's balance is unchanged, so the earlier days move by what happened after them.
                const change = (n) => money(days[day(n)].closing - base[day(n)]);
                expect(change(-10) === 0 && change(-11) === 0 && change(-12) === -97 && change(-13) === -97 && change(-14) === 0 && change(-15) === 97 && change(-16) === -403, [-16, -15, -14, -13, -12, -11, -10].map((n) => `${n}: ${change(n)}`).join(', '));
                expect(days[day(-15)].added === 500 && days[day(-14)].spent === 97 && days[day(-13)].spent === 97 && days[day(-11)].refunded === 97, JSON.stringify(days[day(-11)]));
            } finally {
                await q('DELETE FROM wallet_transfers WHERE remark = ?', [`BAL-${RUN}`]);
                await q('DELETE FROM recharges WHERE request_id LIKE ?', [`BAL-${RUN}-%`]);
            }
        });
    } catch (e) {
        fail('group 10h could run', e.message);
    } finally {
        await q('SET time_zone = @@global.time_zone');
    }

    // ── 10i. Banks, UPI QR codes, fund requests ─────────────────────────────
    group('10i. Banks, UPI QR codes, fund requests');
    const bankNo = `T${Date.now()}`;
    const testBank = () => one('SELECT * FROM bank_masters WHERE account_number = ?', [bankNo]);
    const bankForm = (values = {}) => ({ bank_name: 'AXIS BANK', branch_name: 'Test', account_holder_name: 'Test & Co', account_number: bankNo, ifsc_code: 'utib 0000000', upi: '1', upi_id: ' test.pay@testbank ', cdm: '1', cdm_charge: '25', ...values });
    const requestsWith = (utr) => q('SELECT * FROM fund_requests WHERE utr = ?', [utr]);
    try {
        await adminLogin();
        await readCsrf(await adminFetch('/admin/bank/add'));
        await check('add bank: UPI ID is checked and saved, every way to pay is saved', async () => {
            await adminFetch('/admin/bank/add', bankForm({ upi_id: '' }));
            await adminFetch('/admin/bank/add', bankForm({ upi_id: 'not a upi id' }));
            expect(!(await testBank()), 'saved with a missing or wrong UPI ID');
            await adminFetch('/admin/bank/add', bankForm());
            const bank = await testBank();
            expect(bank?.upi_id === 'test.pay@testbank' && bank.upi === 1 && bank.cdm === 1 && bank.imps === 0 && bank.cdm_charge === 25 && bank.ifsc_code === 'UTIB0000000', JSON.stringify(bank));
        });
        const bank = await testBank();
        await check('edit bank: a way to pay can be turned off, a charge can go back to 0', async () => {
            await adminFetch('/admin/bank/modify', { ...bankForm({ cdm: '', cdm_charge: '0', imps: '1' }), id: bank.id });
            let row = await testBank();
            expect(row.cdm === 0 && row.cdm_charge === 0 && row.imps === 1, JSON.stringify(row));
            await adminFetch('/admin/bank/modify', { ...bankForm(), id: bank.id });
            row = await testBank();
            expect(row.cdm === 1 && row.cdm_charge === 25, 'could not be turned on again');
        });
        await adminLogin('9000000002', 'Api@123', '/user/api/edit-self');
        await check('client: a bank that is not his → no page, no QR code, no fund request', async () => {
            expect((await adminFetch(`/user/bank/fundrequest/${bank.id}`)).status === 302, 'the page opened');
            expect((await adminFetch(`/user/bank/qr/${bank.id}`)).status === 404, 'the QR code opened');
            await adminFetch('/user/bank/fundrequest', { bank: bank.id, method: 'upi', amount: '100', utr: `${RUN}-X`, name: 'T', phone: '9876543210' });
            expect((await requestsWith(`${RUN}-X`)).length === 0, 'the request was saved');
        });
        await q('INSERT INTO user_banks (user_id, bank_id) VALUES (?, ?)', [UID, bank.id]);
        await check('client: QR code opens for his bank, not when UPI is off', async () => {
            const res = await adminFetch(`/user/bank/qr/${bank.id}?amount=100`);
            expect(res.status === 200 && /svg/.test(res.headers.get('content-type')) && /<path/.test(await res.text()), `HTTP ${res.status}`);
            await q('UPDATE bank_masters SET upi = 0 WHERE id = ?', [bank.id]);
            expect((await adminFetch(`/user/bank/qr/${bank.id}`)).status === 404, 'shown while UPI is off');
            await q('UPDATE bank_masters SET upi = 1 WHERE id = ?', [bank.id]);
        });
        await check('fund request: wrong amounts and ways to pay are refused, the charge is taken off', async () => {
            const send = (values) => adminFetch('/user/bank/fundrequest', { bank: bank.id, method: 'upi', amount: '100', utr: `${RUN}-F`, name: 'T', phone: '9876543210', ...values });
            for (const bad of [{ amount: '-5' }, { amount: '0' }, { amount: '1e5' }, { amount: 'abc' }, { method: 'imps' }, { method: 'id' }, { method: '' }, { method: 'cdm', amount: '25' }, { utr: ' ' }, { phone: '12' }]) {
                await send(bad);
                expect((await requestsWith(`${RUN}-F`)).length === 0 && (await requestsWith('')).length === 0, `accepted: ${JSON.stringify(bad)}`);
            }
            await send({ method: 'cdm', amount: '500.50' });
            const [row] = await requestsWith(`${RUN}-F`);
            expect(row?.status === 'Pending' && row.requested_amount === '500.5' && row.amount_to_transfer === '475.5', JSON.stringify(row));
        });
        await adminLogin();
        await check('fund request: a wrong PIN adds nothing, approving twice adds the money once, the request time stays', async () => {
            const [row] = await requestsWith(`${RUN}-F`);
            await q("UPDATE fund_requests SET requested_at = '2026-01-15 10:00:00' WHERE id = ?", [row.id]);
            const before = await wallet();
            await adminFetch('/admin/bank/fund-request', { fid: row.id, pin: '9999', status: 'Approved' });
            expect(sameMoney(before, await wallet()), 'approved with a wrong PIN');
            await adminFetch('/admin/bank/fund-request', { fid: row.id, pin: ADMIN_PIN, status: 'Approved' });
            await adminFetch('/admin/bank/fund-request', { fid: row.id, pin: ADMIN_PIN, status: 'Approved' });
            expect(sameMoney(await wallet() - before, 475.5), `wallet moved ${rupee(await wallet() - before)}`);
            const after = await one("SELECT status, DATE_FORMAT(requested_at, '%Y-%m-%d %H:%i') AS t FROM fund_requests WHERE id = ?", [row.id]);
            expect(after.status === 'Approved' && after.t === '2026-01-15 10:00', JSON.stringify(after));
            runStartWallet += 475.5; // for the ledger below
        });
    } catch (e) {
        fail('group 10i could run', e.message);
    } finally {
        await q('DELETE FROM wallet_transfers WHERE utr LIKE ?', [`${RUN}-%`]);
        await q('DELETE FROM fund_requests WHERE utr LIKE ?', [`${RUN}-%`]);
        await q('DELETE FROM bank_masters WHERE account_number = ?', [bankNo]);
    }

    // ── 11. Ledger ──────────────────────────────────────────────────────────
    group('11. Ledger: every rupee accounted for');
    await check('wallet change = sum of debits of this run (no money lost or created)', async () => {
        const rows = await q('SELECT status, debited_amount FROM recharges WHERE user_id = ? AND request_id LIKE ?', [UID, `${RUN}-%`]);
        const sum = money(rows.reduce((s, r) => s + Number(r.debited_amount || 0), 0));
        const moved = money(runStartWallet - await wallet());
        expect(sameMoney(sum, moved), `recharges say ${rupee(sum)} was charged, wallet moved ${rupee(moved)} — difference ${rupee(moved - sum)}`);
        const failedCharged = rows.filter(r => r.status === 'Failed' && Number(r.debited_amount) !== 0).length;
        expect(failedCharged === 0, `${failedCharged} Failed recharges still have money debited`);
        return `${rows.length} recharges, ${rupee(sum)} charged`;
    });
    await check('every recharge of this run has a reqId record', async () => {
        const missing = await one(`SELECT COUNT(*) AS n FROM recharges r LEFT JOIN recharge_request_ids x ON x.user_id = r.user_id AND x.request_id = r.request_id
            WHERE r.user_id = ? AND r.request_id LIKE ? AND x.id IS NULL`, [UID, `${RUN}-%`]);
        expect(Number(missing.n) === 0, `${missing.n} recharges without a recharge_request_ids row`);
    });
    await check('no recharge left in an unfinished state', async () => {
        const odd = await q("SELECT request_id, status FROM recharges WHERE user_id = ? AND request_id LIKE ? AND status NOT IN ('Success','Failed','Pending','Disputed','Refunded')", [UID, `${RUN}-%`]);
        expect(odd.length === 0, `unexpected statuses: ${odd.map(o => `${o.request_id}=${o.status}`).join(', ')}`);
    });
    void runStart;
}

// ── run + always restore + summary ──────────────────────────────────────────
// Ctrl+C (or a closed terminal) mid-run: put the test settings back before exiting,
// so the test user is never left inactive / blocked / with a changed switch.
let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, async () => {
        if (stopping) process.exit(130);
        stopping = true;
        console.log(yellow(`\n\nStopped (${sig}) — putting test settings back…`));
        try { await restoreSettings(); await resetRateLimits(); console.log(green('Test settings restored.')); }
        catch (e) { console.log(red(`Could not restore: ${e.message} — re-import arcdb/arcpay24_local.sql`)); }
        process.exit(130);
    });
}
const started = Date.now();
let crashed = null;
try { await main(); } catch (e) { crashed = e; }
try { await restoreSettings(); } catch (e) { console.log(red(`\nCould not restore test settings: ${e.message} — re-import arcdb/arcpay24_local.sql`)); }
try { await resetRateLimits(); } catch { /* ignore */ }
if (db) await db.end().catch(() => {});

const passed = results.filter(r => r.ok === true).length;
const failed = results.filter(r => r.ok === false);
const skipped = results.filter(r => r.ok === null).length;
console.log('\n' + '─'.repeat(70));
if (crashed) console.log(red(`Test run stopped early: ${crashed.message}`));
console.log(`${bold('Result')}  ${green(passed + ' passed')}   ${failed.length ? red(failed.length + ' failed') : '0 failed'}   ${yellow(skipped + ' skipped')}   ${dim(((Date.now() - started) / 1000).toFixed(1) + ' s')}`);
if (failed.length) {
    console.log(red('\nFailed:'));
    for (const f of failed) console.log(`  ${red('✘')} [${f.group.split('.')[0]}] ${f.name}\n      ${f.why}`);
}
console.log(dim('\nTest settings were put back. Run again any time; each run uses new reqIds.'));
process.exit(failed.length || crashed ? 1 : 0);
