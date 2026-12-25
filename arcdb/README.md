# arcdb — run ArcPay24 locally

Everything you need to run and test the app on your own computer with a clean test database.

| File | What it is |
|---|---|
| `arcpay24_local.sql` | All 24 tables (the 23 from the latest dump + the new `recharge_request_ids`), keys, foreign keys and **test data only** |
| `mock_vendor.js` | A fake recharge vendor on port 4000, so recharges work without a real vendor |
| `env.local.example` | Settings for a local `.env` |
| `test_transactions.js` | Automatic end-to-end test of every transaction type (see below) |

> ⚠️ **Local testing only.** The SQL file **drops and re-creates every table** in the database `arcpay24_local`. Never run it on the live server.

## What's in the test data

| | |
|---|---|
| **Admin login** | phone `9000000001` · password `Admin@123` · pin `1234` |
| **API user login** | phone `9000000002` · password `Api@123` · pin `1234` |
| **API credentials** | `uid=2` · `token=arcpay24-local-test-token` · allowed IP `127.0.0.1` · wallet ₹10,000 |
| **Operators** | Reliance JIO `RJ01` · Airtel `AT01` · VI `VI01` · BSNL `BS01` · Google Play `GP01` (amount choices 100/300/500/1000) · Tata Play `TP01` (DTH) |
| **Commission package** | "Default": JIO 2.5% · Airtel 3% · VI 4.2% · BSNL 5% − 0.5% surcharge · Google Play 1% · Tata Play 3.5% |
| **Vendor API** | "Local Mock Vendor" → `mock_vendor.js`, with vendor codes JIO / AIR / VIL / BSNL / GPL / TATA |
| **Company info** | ArcPay24 · support@arcpay24.com |

## Setup (once)

You need **Node.js 20+** and **MySQL 8** or **MariaDB 10.4+** (XAMPP works).

```bash
# 1. install packages (from the repo folder)
npm ci

# 2. create the test database (asks for your MySQL root password)
mysql -u root -p < arcdb/arcpay24_local.sql

# 3. settings: copy the example and set your MySQL user/password in it
cp arcdb/env.local.example .env
#    then generate a fresh APP_KEY:
node ace generate:key
```

## Run

Use two terminals:

```bash
node arcdb/mock_vendor.js     # terminal 1 — fake vendor on http://127.0.0.1:4000
npm start                     # terminal 2 — the app on http://127.0.0.1:3333
```

Open **http://127.0.0.1:3333/login** and sign in as the admin.

The pages load Tailwind, Alpine.js, Flowbite and fonts from CDNs, so your computer needs internet access for the full look and for menus to open.

## Test a recharge

Use `127.0.0.1`, not `localhost`. The API user is locked to IP `127.0.0.1`, and `localhost` can arrive as `::1`, which gives a 401.

```bash
curl "http://127.0.0.1:3333/recharge-request?uid=2&token=arcpay24-local-test-token&accountNumber=9876543210&operator=AT01&amount=100&reqId=TEST1"
```

The mock vendor decides by the **last digit of the amount**:

| Amount ends in | Result | Wallet |
|---|---|---|
| 7 (e.g. 107) | **Failed** | refunded |
| 9 (e.g. 109) | **Pending** | debit kept |
| 3 (e.g. 103) | vendor is slow → ArcPay24 stops waiting at **120 s** → **Pending** | debit kept |
| anything else | **Success** | debited (amount − commission %) |

Every `reqId` can be used **once** per user. Sending the same one again returns **409 Duplicate reqId**.

## Automatic transaction test

With the app and the mock vendor running, open a third terminal:

```bash
node arcdb/test_transactions.js
```

In about 30 seconds it runs more than 100 checks against the real API and database, and prints ✔ / ✘ for each:

| Group | What it checks |
|---|---|
| 1. Sign-in and input | wrong/missing token → 401, admin can't use the API, missing or bad fields → 400, inactive user → 403, nothing charged |
| 2. Every operator | a successful recharge for all 6 operators; debit = amount − commission % exactly |
| 3. Vendor results | Failed → full refund, Pending → debit kept, (with `--slow`) 120 s timeout → Pending |
| 4. Amount rules | below min, above max, not an allowed choice, operator down, not enough balance → Failed, nothing charged |
| 5. Duplicates | the same reqId is charged only once (409 the second time) |
| 6. API switch modes | user wise, operator wise, multiple APIs, unassign, blocked, and **failover** (1st vendor fails → next vendor succeeds → charged once) |
| 7. Parallel requests | 10 recharges at once → wallet exact; the same reqId 5× at once → exactly 1 accepted |
| 8. Balance & status | get-balance = database, recharge-status, rate limit → 429 |
| 9. /callback removed | answers 410 for every status and never moves money or changes a recharge |
| 10. Stability | 50 /callback calls and a dispute → the app keeps running, no money moved |
| 10b. When something breaks | too-long input → 400 before any money moves; vendor Success then a database error → **not refunded**, Pending for admin; vendor Failed then a database error → refunded once |
| 10c. Refunds, admin, wallet | hidden characters in the account number → 400; no refund twice; a failed refund stays Pending; Disputed → Refunded once; admin clicks don't freeze the app; admin top-ups and fund approvals can't overwrite a recharge debit; vendor log is readable |
| 10d. Refusals, messages, date | vendor HTTP 4xx with a clear Failed → refunded, everything unclear stays Pending; clear error messages; the vendor's reason is never sent to the client; same reqId allowed for different users; the recharge date doesn't move |
| 10e. Indian time | recharges are saved and shown in IST; day books and date filters use IST days |
| 10f. Callbacks to clients | signed POST and GET, right values, tried again when the client's server is down, an old status is never sent after a newer one, a slow client doesn't slow down recharges |
| 10g. Callbacks from vendors | Pending → Success or refunded once (also 8 callbacks at once), a later reversal refunds once and tells the client, a change back to Success waits for the admin, wrong key / signature / IP refused, a callback during the vendor call waits |
| 10h. Pages | API balance (ok, no URL, broken), URLs cleaned, every recharge once over all report pages, BI totals = database, a client sees only his own data, day balances |
| 10i. Banks | UPI ID checked, ways to pay on and off, QR code only for the client's own banks, wrong amounts refused, charge taken off, approving twice adds the money once |
| 11. Ledger | wallet change = sum of every debit in the run; no Failed recharge keeps money |

Options:

| | |
|---|---|
| `--slow` | also runs the 120-second vendor-timeout test (about 2 minutes) |

**Safe by design:** it only runs when `.env` points at `arcpay24_local` and the app is on this computer. It changes test settings while it runs (e.g. marks the operator down, switches modes) and **always puts them back**, even if a check fails or you press Ctrl+C. Each run uses new reqIds, and it tops the test wallet back up to ₹10,000 when needed, so you can run it as often as you like. Exit code `0` = all passed, `1` = something failed.

## Start over

Run the SQL file again. It resets every table to the test data above:

```bash
mysql -u root -p < arcdb/arcpay24_local.sql
```

## Notes

- Built from `zappiodi_abhi.sql` (latest dump, May 2026). Columns, keys and foreign keys are the same as production. Two things changed so it imports on MySQL 8 too:
  - `'0000-00-00 00:00:00'` defaults became `current_timestamp()`.
  - Production auto-increment counters were removed.
- Tested on MariaDB 10.11, in its default mode and in MySQL 8's strict mode. The app ran against it with logins, the instant-save admin pages and recharges in every API-switch mode.
- The app stores and checks passwords as **plain text**, which is why they appear in plain text here. That's worth fixing before going live.
