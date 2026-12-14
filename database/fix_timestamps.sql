-- =============================================================================
-- fix_timestamps.sql
--
-- Run ONCE on the live database, AFTER taking a backup:
--     mysqldump -u USER -p DBNAME > backup_before_fix_timestamps.sql
--     mysql     -u USER -p DBNAME < database/fix_timestamps.sql
--
-- Safe to run more than once (every statement is idempotent).
--
-- WHY
--   The tables were created while MariaDB had explicit_defaults_for_timestamp=OFF.
--   In that mode the FIRST timestamp column of a table silently gets
--   "ON UPDATE current_timestamp()" and the second one gets the default
--   '0000-00-00 00:00:00'. So in 11 tables the CREATION time (created_at /
--   requested_at) was overwritten every time the row was updated. Example:
--   a recharge made on Monday and refunded on Wednesday moved to Wednesday in
--   every date-wise report; a fund request moved to the day it was approved.
--
-- WHAT IT DOES
--   1. Replaces '0000-00-00 00:00:00' in updated_at with the row's created_at.
--   2. created_at / requested_at  -> DEFAULT current_timestamp()      (never changes again)
--      updated_at                 -> DEFAULT current_timestamp() ON UPDATE current_timestamp()
--   3. Prints the resulting column definitions so you can verify them.
--
-- NOT TOUCHED
--   wallets.last_transcation keeps ON UPDATE on purpose (it IS "last change time").
--
-- LIMITATION
--   Creation times that were already overwritten in the past cannot be
--   recovered; this script stops it from happening from now on.
-- =============================================================================

-- This session only: allow reading/replacing the existing zero dates even if the
-- server runs with NO_ZERO_DATE / strict mode. Does not change server settings.
SET SESSION sql_mode = 'NO_ENGINE_SUBSTITUTION';
SET SESSION time_zone = '+05:30';

-- -----------------------------------------------------------------------------
-- 1. Replace zero updated_at values.
--    `created_at` = `created_at` is deliberate: assigning it explicitly stops
--    its (still active) ON UPDATE from overwriting it during this UPDATE.
-- -----------------------------------------------------------------------------
UPDATE `auth_access_tokens` SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `commission_slabs`   SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `kycs`               SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `recharges`          SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `recharge_apis`      SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `slab_masters`       SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `sms_apis`           SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `users`              SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';
UPDATE `wallet_transfers`   SET `updated_at` = `created_at`, `created_at` = `created_at` WHERE `updated_at` = '0000-00-00 00:00:00';

-- -----------------------------------------------------------------------------
-- 2. Fix the column definitions.
-- -----------------------------------------------------------------------------
ALTER TABLE `auth_access_tokens`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `commission_slabs`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `kycs`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `recharges`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `recharge_apis`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `slab_masters`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `sms_apis`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `users`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `wallet_transfers`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  MODIFY `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `sms_logs`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp();

ALTER TABLE `fund_requests`
  MODIFY `requested_at` timestamp NOT NULL DEFAULT current_timestamp();

-- -----------------------------------------------------------------------------
-- 3. Verify: no created_at / requested_at should show "on update" in EXTRA,
--    and no column should have a '0000-00-00' default.
-- -----------------------------------------------------------------------------
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_DEFAULT, EXTRA
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME IN ('created_at', 'updated_at', 'requested_at')
ORDER BY TABLE_NAME, COLUMN_NAME;
