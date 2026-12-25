// ═══════════════════════════════════════════════════════════════════════════
// ArcPay24 — fake recharge vendor for LOCAL TESTING ONLY (no packages needed)
//
//   node arcdb/mock_vendor.js          → listens on http://127.0.0.1:4000
//
// The test database (arcpay24_local.sql) points "Local Mock Vendor" here.
// The result depends on the LAST DIGIT of the amount, so you can test every case:
//   ends in 7 → Failed   (status 2)  → ArcPay24 tries the next API / refunds
//   ends in 9 → Pending  (status 0)  → stays Pending, no refund
//   ends in 3 → slow: answers after 130 s → ArcPay24 gives up at 120 s → Pending
//   anything else → Success (status 1)
// Add &force=fail / &force=pending / &force=success to the URL to always get that
// result (the test script uses this to test switching to the next API).
// Also: /dispute (always accepts) and /status (Success, or &force=fail / &force=pending).
// Test-only: &delay=2000 waits before answering, &force=longref (150-char reference), &force=savefail / failsavefail (see below).
// ═══════════════════════════════════════════════════════════════════════════
import http from 'node:http';

const PORT = Number(process.env.MOCK_VENDOR_PORT || 4000);

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const delay = Number(url.searchParams.get('delay') || 0);
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const send = (body) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
    };

    if (url.pathname === '/balance') {
        return send({ status: 1, balance: '50000.00', msg: 'Mock vendor balance' });
    }
    // Dispute + status check (used when a recharge API has dispute / status-check URLs).
    // /status answers Success unless &force=fail or &force=pending is in the URL.
    if (url.pathname === '/dispute') {
        return send({ status: 1, msg: 'Dispute received (mock)' });
    }
    if (url.pathname === '/status') {
        const f = url.searchParams.get('force');
        return send({ status: f === 'fail' ? 2 : f === 'pending' ? 0 : 1, msg: `Status (mock${f ? ': force=' + f : ''})` });
    }
    // Test-only: &http=403 answers with that HTTP error; &body=ok / unclear / html changes the reply (default Failed)
    const httpError = Number(url.searchParams.get('http') || 0);
    if (httpError) {
        const kind = url.searchParams.get('body');
        res.writeHead(httpError, { 'Content-Type': kind === 'html' ? 'text/html' : 'application/json' });
        return res.end(kind === 'html' ? '<html>Forbidden</html>'
            : JSON.stringify({ status: kind === 'ok' ? 1 : kind === 'unclear' ? 'CHECK' : 2, txid: 'HTTPERR', msg: 'SECRET VENDOR REASON' }));
    }
    if (url.pathname !== '/recharge') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 2, msg: 'Unknown path' }));
    }

    const amount = String(url.searchParams.get('amount') || '');
    const tid = url.searchParams.get('tid') || '';
    const force = url.searchParams.get('force');
    const last = amount.slice(-1);
    const txid = `MOCK${Date.now()}`;
    console.log(new Date().toISOString(), 'recharge', Object.fromEntries(url.searchParams));

    if (force === 'fail') return send({ status: 2, opid: null, txid, msg: 'Failed (mock: force=fail)' });
    if (force === 'pending') return send({ status: 0, opid: null, txid, msg: 'Pending (mock: force=pending)' });
    // Success, but with a 150-character operator reference (longer than the 100-character DB column)
    if (force === 'longref') return send({ status: 1, opid: 'OPREF-' + 'X'.repeat(144), txid, msg: 'Success (mock: long operator ref)' });
    // Answer with vendor txid SIMULATED-DB-ERROR: the test script's temporary DB trigger then
    // makes ArcPay24's save fail right after the vendor's reply (simulated database hiccup).
    if (force === 'savefail') return send({ status: 1, opid: `OP${tid}`, txid: 'SIMULATED-DB-ERROR', msg: 'Success (mock), then DB error' });
    if (force === 'failsavefail') return send({ status: 2, opid: null, txid: 'SIMULATED-DB-ERROR', msg: 'Failed (mock), then DB error' });
    if (force === 'success') return send({ status: 1, opid: `OP${tid}`, txid, msg: 'Success (mock: force=success)' });
    if (last === '7') return send({ status: 2, opid: null, txid, msg: 'Failed (mock: amount ends in 7)' });
    if (last === '9') return send({ status: 0, opid: null, txid, msg: 'Pending (mock: amount ends in 9)' });
    if (last === '3') {
        setTimeout(() => send({ status: 1, opid: `OP${tid}`, txid, msg: 'Late success (mock)' }), 130000);
        return;
    }
    return send({ status: 1, opid: `OP${tid}`, txid, msg: 'Success (mock)' });
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`Mock vendor running on http://127.0.0.1:${PORT}`);
    console.log('Amount ending: 7 = Failed, 9 = Pending, 3 = slow (timeout), else Success');
});
