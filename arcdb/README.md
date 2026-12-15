# arcdb — run ArcPay24 locally

Everything you need to run and test the app on your own computer with a clean test database.

| File | What it is |
|---|---|
| `arcpay24_local.sql` | All 24 tables (the 23 from the latest dump + the new `recharge_request_ids`), keys, foreign keys and **test data only** |
| `mock_vendor.js` | A fake recharge vendor on port 4000, so recharges work without a real vendor |
| `env.local.example` | Settings for a local `.env` |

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
