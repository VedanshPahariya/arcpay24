# How to upgrade, 26 December 2026

Do the steps in this order. The database comes first: it works with the old code too, so nothing breaks in between.

## 1. Check one thing first

Since PR #9 the app saves all times in Indian time. If your app server and MySQL were running in **different time zones** until now, dates saved earlier are 5:30 hours off. Open a recent recharge in the old report and compare its time with the real time. If it is wrong, correct the old dates before you go on.

## 2. Back up

```bash
mysqldump -u USER -p DATABASE > backup-before-2026-12-26.sql
```

## 3. Upgrade the database

```bash
mysql -u USER -p DATABASE < changed-update/2026-12-26/upgrade.sql
```

Or in phpMyAdmin: choose the database → Import → `upgrade.sql`. It can be run again safely. It also contains the two earlier database files (`recharge_request_ids.sql` and `recharges_created_at.sql`), so you don't need them separately.

On a very large `recharges` table the indexes can take a few minutes. Choose a quiet time.

## 4. Update the code

```bash
git checkout main
git pull
npm ci
```

`npm ci` is needed this time: it installs one new package, `uqr`, for the QR codes.

## 5. Settings in `.env`

```
APP_URL=https://your-domain.com
```

This is the address used in the vendor callback URLs. Optional, but recommended.

Do **not** put `CALLBACK_ALLOW_PRIVATE` in the live `.env`. It is only for local tests.

## 6. Restart the app

Restart it the way you normally do (PM2, cPanel …). Callbacks are sent by the app itself. No cron job is needed.

If the host stops the app when nobody uses it, waiting callbacks go out when it starts again.

## 7. Check

1. Sign in as admin → API → Recharge Apis. The balances should appear.
2. BI Dashboard → Last 7 days.
3. Report → Recharge report → Next. Only the table should change.
4. Make one small recharge and look at it in the report.

## 8. Turn on callbacks

**For a vendor:** Recharge Apis → Edit → Vendor callback.

For the vendor in your example (`order_id`, `client_ref`, `status`, `operator_ref`, `X-Signature`) enter:

| Box | Value |
|---|---|
| This vendor tells us the result by callback | on |
| Our recharge id field | `client_ref` |
| Vendor id field | `order_id` |
| Status field | `status` |
| Live ID field | `operator_ref` |
| Success codes | `completed` |
| Failed codes | `failed` |
| Signing secret | the secret this vendor gave you |
| Signature header | empty (`X-Signature`) |

- `client_ref` must be the `{TID}` you send in that vendor's recharge URL.
- `order_id` must be the same id that the vendor gives in its first reply ("Vendor's recharge id"). If they are different ids, leave "Vendor id field" empty.

- If this vendor uses other words for a reversal, such as `refunded` or `reversed`, add them to Failed codes: `failed,refunded,reversed`.
- When this vendor fails a recharge that was already Success, your client is refunded automatically and gets his callback.

Save, open Edit again, copy the address and enter it at the vendor. Then watch API → Callback logs with one small recharge.

**For your clients:** they set it themselves in API & Settings → Callback URL.

> Clients who already have a callback URL keep getting it as GET. But until now it was called only after a dispute. **From now on it is called for every recharge that succeeds or fails, and for later status changes.** Tell these clients before you upgrade.

## 9. Add your UPI IDs

Bank → Bank Management → Edit → turn on UPI, enter the UPI ID and scan the QR code to check the name. Then save. Banks that already have UPI on show "Add the UPI ID" in the list. Until you add it, clients see no QR code for that bank.

## Going back

Check out the old code and restart. The old code works with the upgraded database, so leave the database as it is. `rollback.sql` removes the new tables and columns, but you normally don't need it.

## Later: old callback logs

Every callback is kept. If the tables get big, delete old rows, for example:

```sql
DELETE FROM webhook_deliveries WHERE status <> 'pending' AND created_at < NOW() - INTERVAL 90 DAY;
DELETE FROM vendor_callbacks WHERE result NOT IN ('deferred', 'needs_review') AND created_at < NOW() - INTERVAL 90 DAY;
```
