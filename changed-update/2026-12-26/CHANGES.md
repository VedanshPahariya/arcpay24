# Changes, 26 December 2026

How to install: see [UPGRADE.md](UPGRADE.md). Database: [upgrade.sql](upgrade.sql).

## Merged into main first

| PR | What it does |
|---|---|
| #7 | Refunds, admin status changes and wallet updates are safe |
| #8 | Clear vendor refusals are refunded, clearer messages, the recharge date stays fixed |
| #9 | Indian time (IST) everywhere |

`fix/report-timezones` was not merged. It is an older version of #9 and conflicts with it.

## 1. Recharge APIs

- The list shows only the name, the live balance, whether the vendor callback is on, and **View URLs** / **Edit**.
- Balances load on their own when the page opens. Each API is asked separately, so a slow vendor doesn't hold up the others. **Fetch balance** asks one again, **Refresh all balances** asks all.
- An API without a balance URL shows "No balance URL". A broken one shows why: vendor down, HTTP error, no answer in 15 seconds, or a wrong balance key.
- Spaces, tabs and line breaks are removed from every URL when it is shown, typed, pasted and saved.
- Editing is now its own page. An optional URL can be removed by emptying the box (before, the old one stayed).
- Fixed: adding an API with a name that already exists left a database connection open every time.

## 2. Reports

- Paging, filters and rows per page change only the table. The page is not loaded again.
- Page numbers, "Showing 11–20 of 243", rows per page, and "Go to" on long lists.
- Filters stay when you change the page (before, page 2 lost them). Back, reload and shared links work.
- Serial numbers continue on the next page.
- Recharges changed at the same second can no longer be repeated or missed between two pages.
- Changing a status (admin) or raising a dispute (client) refreshes only the table.
- Used on: recharge report (admin and client), fund requests (admin and client), wallet transfers (admin and client), SMS logs, all day books, fund request report.
- Fixed: the admin fund request page had no page buttons, so only the newest 10 were visible. The Vendor ID column was always empty. The API day book did not show the recharge amount.

## 3. BI Dashboard (new)

- Admin: `/admin/bi-dashboard`. Client: `/user/bi-dashboard`. Both are in the menu.
- Today, Yesterday, Last 7 days (default), This week (from Monday), This month, Custom. From 1 day up to 3 months back. One day is shown hour by hour.
- Both see: recharge amount, results, success rate, pending, commission, operators, and the wallet balance of every day.
- Only the admin sees: APIs, users, money added, active and new users, callbacks to review, and filters by API and user.
- The server decides what each role gets. A client always gets only his own data, whatever he writes in the address.
- Day balances are worked out from today's balance, the recharges and the wallet transfers, so they also work for past days. Not covered: a Failed recharge that an admin sets back to Success on a later day counts on its original day.

## 4. Callbacks (new)

**To our clients.** When a recharge succeeds, fails or changes later, we call the client's callback URL.

- POST: JSON with an `X-Signature` header (HMAC-SHA256 of the body, with the client's own secret). GET: values in the URL, such as `{reqID}` and `{status}`.
- If the client's server doesn't answer with HTTP 2xx in 10 seconds: again after 1, 5, 15, 60 and 360 minutes.
- The callback is saved together with the status change, so it can't get lost if the app restarts.
- The client's Callback URL page has a test button, the secret, sample code and a list of sent callbacks.
- Client URLs that point to private or local addresses are blocked.

**From vendors.** Every recharge API has its own secret address, `/vendor-callback/<key>`, shown on its Edit page. The admin enters the field names and codes of that vendor, so different vendors work without new code. A signing secret and allowed IP addresses are optional.

| Recharge is | Vendor says | What happens |
|---|---|---|
| Pending | Success | Success, live id saved |
| Pending | Failed | Failed, refunded once |
| Success | Failed (reversed later) | Failed, refunded once |
| Disputed | Failed | Refunded once |
| Failed or Refunded | Success | No money moves. Listed as "Needs review", because it would charge the client again |
| Disputed | Success | Listed as "Needs review" |
| Success, set by an admin by hand after a failure | Failed | No money moves. Listed as "Needs review" |
| Still running | anything | Waits until the vendor call is finished, then as above |
| any | the same again | Nothing |

**The whole chain.** Vendor C calls us → we update the recharge → we call client Z, if he has a callback URL. The client is also called when an admin changes a status, when he raises a dispute, and when a "Needs review" recharge is changed by the admin.

**API → Callback logs** (admin) shows everything received and sent, with "Send again".

## 5. UPI ID and QR code for banks (new)

- **Admin, Add / Edit bank:** new UPI ID box. The QR code shows next to the form, so you can scan it and check the name before saving. All ways to pay are now simple on/off boxes, each with its own charge.
- **Client, Add money:** shows the QR code and the bank details with Copy buttons. When he enters the amount, it goes into the QR code, so his UPI app fills it in. On a phone there is also an "Open UPI app" button.
- After paying, he sends the UTR, name and mobile number, and the admin approves or rejects, as before.
- The QR code is made on your own server. No UPI ID is sent to another website.
- New design: bank list, add / edit bank and fund requests (admin), and add money and fund requests (client).
- Admin fund requests: filter by status or UTR, everything needed in one pop-up, and a warning when the same UTR is on another request.
- Fixed: CDM was never saved when adding a bank. A way to pay could not be turned off, and a charge could not go back to 0. A client could send a request for a bank that was not his, or with a negative amount. The request time changed to "now" when the admin answered.

## New files

| File | What it is |
|---|---|
| `app/controllers/bi_dashboards_controller.js`, `app/helper/biHelper.js` | BI dashboard numbers |
| `app/controllers/callbacks_controller.js` | Vendor callback address, callback logs, client callback page |
| `app/helper/webhookHelper.js` | Callbacks to clients: queue, signature, retries |
| `app/helper/vendorCallbackHelper.js` | Callbacks from vendors: checks and rules |
| `app/helper/safeHttp.js` | Blocks private addresses in client URLs |
| `app/helper/upiHelper.js` | UPI link and QR code |
| `app/helper/balanceHelper.js`, `pagerHelper.js`, `textHelper.js` | API balance, paging, text cleaning |
| `start/callback_worker.js` | Sends waiting callbacks every 5 seconds, inside the app |
| `public/js/live-list.js`, `public/js/bi-dashboard.js` | Browser code for lists and charts |
| `resources/views/pages/admin/bi_dashboard.edge`, `callback_logs.edge`, `apis/bi_dashboard.edge` | New pages |
| `resources/views/pages/components/bi_dashboard.edge`, `recharge_report.edge`, `live_pager.edge`, `live_scripts.edge`, `delivery_result.edge`, `bank_parts.edge`, `copy_line.edge` | Shared page parts |

## Changed files

- Controllers: `admin_reports`, `api_recharges`, `bank_masters`, `recharge_apis`, `sms_apis`, `user_fund_requests`, `user_reports`, `userapikeys`, `users`
- `app/helper/rechargeHelper.js` (the refund code is now also used by vendor callbacks), `app/models/user.js`, `app/models/recharge_api.js`, `app/validators/recharge_api.js`
- `start/routes.js`, `start/env.js`, `adonisrc.js`, `config/shield.js`, `config/bodyparser.js`
- The report, recharge API, bank, fund request, callback, API document and menu pages
- `app/models/bank_master.js`, `app/validators/bank_master.js`, `app/enums/enums.js`
- `package.json`, `package-lock.json`: new package `uqr` (makes the QR code)
- `arcdb/` test database and test script

Removed: `app/helper/callbackHelper.js` (replaced by `webhookHelper.js`).

## Database

| Table | Change |
|---|---|
| `webhook_deliveries` | New: callbacks to clients |
| `vendor_callbacks` | New: callbacks from vendors |
| `users` | + `callback_method`, `callback_secret` |
| `recharge_apis` | + `callback_enabled`, `callback_key` and 9 callback settings |
| `bank_masters` | + `upi_id` |
| `fund_requests` | The request time no longer changes when the request is answered |
| `recharges` | 5 new indexes, for speed |

## Tests

`node arcdb/test_transactions.js` on a local MariaDB: 116 passed, 0 failed (`--slow` included). The pages were also clicked through in a browser as admin and client. With 600,000 recharges a report page took about 0.1 s and the 3-month admin dashboard about 2.5 s. MySQL 8 was not tested, and no real vendor was called.
