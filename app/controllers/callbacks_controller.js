import db from '@adonisjs/lucid/services/db';
import { pageInput, pagerFor, paginate } from '../helper/pagerHelper.js';
import { cleanUrl, randomKey } from '../helper/textHelper.js';
import { receiveCallback } from '../helper/vendorCallbackHelper.js';
import { MAX_ATTEMPTS, WEBHOOK_PLACEHOLDERS, buildPayload, resendWebhook, sendToClient } from '../helper/webhookHelper.js';
import { CallbackURLValidator } from '#validators/recharge_api';

const VENDOR_RESULTS = ['applied', 'needs_review', 'duplicate', 'no_change', 'not_found', 'refused', 'deferred'];
const DELIVERY_RESULTS = ['pending', 'delivered', 'failed', 'replaced', 'cancelled'];
const errorText = (error) => (error.code === 'E_VALIDATION_ERROR' && error.messages?.[0]?.message ? error.messages[0].message : error.message);

export default class CallbacksController {
    // GET or POST /vendor-callback/:key: a vendor tells us the result of a recharge.
    // Answers 200 for every callback that was saved, so the vendor doesn't keep sending it.
    async receive({ params, request, response }) {
        const api = /^[a-f0-9]{48}$/.test(params.key)
            ? await db.from('recharge_apis').where('callback_key', params.key).first()
            : null;
        if (!api || !api.callback_enabled) return response.status(404).json({ status: 'error', message: 'Unknown callback address' });
        const rawBody = request.method() === 'POST' ? request.raw() : null;
        let data = request.all();
        if (rawBody && !Object.keys(request.body()).length) {
            try {
                const parsed = JSON.parse(rawBody); // JSON sent as text/plain
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = { ...request.qs(), ...parsed };
            }
            catch { /* not JSON: saved as it came */ }
        }
        try {
            const outcome = await receiveCallback(api, {
                data, rawBody, method: request.method(), ip: request.ip(),
                signature: request.header((api.callback_signature_header || 'X-Signature').toLowerCase()),
            });
            if (outcome.refused) return response.status(401).json({ status: 'error', message: 'Not accepted' });
            return response.json({ status: 'ok' });
        }
        catch (error) {
            console.error('[vendor-callback]', error.message);
            return response.status(500).json({ status: 'error', message: 'Please send it again' });
        }
    }

    // ── Admin: API → Callback logs ───────────────────────────────────────────
    async adminLogs({ request, view }) {
        const tab = request.input('tab') === 'out' ? 'out' : 'in';
        const { page, limit } = pageInput(request, { size: 20 });
        const { result, api, user } = request.qs();
        const id = /^\d{1,18}$/.test(String(request.input('id') ?? '')) ? request.input('id') : null;
        let query;
        if (tab === 'in') {
            query = db.from('vendor_callbacks as c').leftJoin('recharge_apis as a', 'a.id', 'c.api_id')
                .select('c.*', 'a.name as api_name').orderBy('c.id', 'desc');
            if (VENDOR_RESULTS.includes(result)) query.where('c.result', result);
            if (/^\d+$/.test(api ?? '')) query.where('c.api_id', api);
            if (id) query.where('c.recharge_id', id);
        }
        else {
            query = db.from('webhook_deliveries as d').leftJoin('users as u', 'u.id', 'd.user_id')
                .select('d.*', 'u.name as user_name', 'u.outlet').orderBy('d.id', 'desc');
            if (DELIVERY_RESULTS.includes(result)) query.where('d.status', result);
            if (/^\d+$/.test(user ?? '')) query.where('d.user_id', user);
            if (id) query.where('d.recharge_id', id);
        }
        const list = await paginate(query, page, limit);
        const review = await db.from('vendor_callbacks').where('result', 'needs_review').whereNull('reviewed_at').count('* as n').first();
        return view.render('pages/admin/callback_logs', {
            title: 'Callback logs', tab, list, pager: pagerFor(list, request), maxAttempts: MAX_ATTEMPTS,
            apis: await db.from('recharge_apis').select('id', 'name').orderBy('name'),
            users: await db.from('users').where('role', 'Api').select('id', 'name', 'outlet').orderBy('name'),
            results: tab === 'in' ? VENDOR_RESULTS : DELIVERY_RESULTS,
            filter: { result, api, user, id }, toReview: Number(review.n),
        });
    }
    // The admin has looked at a "needs review" callback.
    async markReviewed({ request, response }) {
        await db.from('vendor_callbacks').where('id', Number(request.input('id')) || 0).where('result', 'needs_review').update({ reviewed_at: new Date() });
        return response.json({ ok: true, message: 'Marked as checked' });
    }
    async adminResend({ request, response }) {
        const ok = await resendWebhook(Number(request.input('id')) || 0);
        return response.status(ok ? 200 : 422).json({ ok, message: ok ? 'Sending again' : 'This callback can not be sent again' });
    }

    // ── Client: API & Settings → Callback URL ────────────────────────────────
    async userPage({ auth, request, view }) {
        const user = auth.getUserOrFail();
        const { page, limit } = pageInput(request);
        const list = await paginate(db.from('webhook_deliveries as d').leftJoin('recharges as r', 'r.id', 'd.recharge_id')
            .where('d.user_id', user.id)
            .select('d.id', 'd.event_status', 'd.status', 'd.attempts', 'd.http_status', 'd.last_error', 'd.created_at', 'd.next_attempt_at', 'd.payload', 'r.request_id')
            .orderBy('d.id', 'desc'), page, limit);
        const example = buildPayload({
            response_id: 'RecBy5201234$k3x9ab', request_id: 'MYREF001', status: 'Success', operator_name: 'Airtel',
            live_id: 'OP123456789', amount: 239, mobile_number: '9876543210', debited_amount: 231.83, updatedAt: new Date(),
        }, 'AT01');
        return view.render('pages/apis/callback_url', {
            title: 'Callback URL', url: user.callback_url ?? '', method: user.callback_method ?? 'POST',
            secret: user.callback_secret ?? '', list, pager: pagerFor(list, request), maxAttempts: MAX_ATTEMPTS,
            example: JSON.stringify(example, null, 2), placeholders: WEBHOOK_PLACEHOLDERS.map((name) => `{${name}}`),
        });
    }
    async userSave({ auth, request, response, session }) {
        const user = auth.getUserOrFail();
        const done = (message, type) => {
            session.flash('notification', { message, type });
            return response.redirect().toRoute('api.user.get-callback');
        };
        try {
            const { pin, callback, method } = await CallbackURLValidator.validate({
                pin: request.input('pin'), callback: cleanUrl(request.input('callback')), method: request.input('method'),
            });
            if (user.pin !== pin) return done('Wrong PIN.', 'error');
            user.callback_url = callback;
            user.callback_method = method;
            if (method === 'POST' && (!user.callback_secret || request.input('new_secret'))) user.callback_secret = randomKey();
            await user.save();
            return done(callback ? 'Callback settings saved.' : 'Callbacks are turned off.', 'success');
        }
        catch (error) {
            return done(errorText(error), 'error');
        }
    }
    // Sends the example to the client's own URL and says what their server answered.
    async userTest({ auth, response }) {
        const user = auth.getUserOrFail();
        if (!user.callback_url) return response.status(422).json({ ok: false, message: 'Save a callback URL first.' });
        const payload = buildPayload({
            response_id: 'TEST', request_id: 'TEST', status: 'Success', operator_name: 'Test operator',
            live_id: 'TEST', amount: 10, mobile_number: '9999999999', debited_amount: 0, updatedAt: new Date(),
        }, 'TEST');
        const result = await sendToClient(user, { ...payload, event: 'test' }, 'test');
        return response.json({ ok: result.ok, message: result.ok ? `Delivered. Your server answered HTTP ${result.httpStatus}.` : result.error });
    }
    async userResend({ auth, request, response }) {
        const ok = await resendWebhook(Number(request.input('id')) || 0, auth.getUserOrFail().id);
        return response.status(ok ? 200 : 422).json({ ok, message: ok ? 'Sending again' : 'This callback can not be sent again' });
    }
}
