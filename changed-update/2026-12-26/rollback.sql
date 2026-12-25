-- ArcPay24: undo upgrade.sql of 2026-12-26
--
-- NOT needed to go back to the old code: the old code works with the upgraded database.
-- Run it only if you really want the new tables and columns removed.
-- It deletes the callback logs, all callback settings and the UPI IDs of the banks. recharge_request_ids and the
-- recharges.created_at rule stay, because the old code needs them too.

DROP TABLE IF EXISTS `webhook_deliveries`;
DROP TABLE IF EXISTS `vendor_callbacks`;
ALTER TABLE `recharges`
  DROP KEY `recharges_created_at_index`,
  DROP KEY `recharges_updated_at_index`,
  DROP KEY `recharges_user_created_index`,
  DROP KEY `recharges_user_updated_index`,
  DROP KEY `recharges_api_vendor_index`;
ALTER TABLE `recharge_apis`
  DROP KEY `recharge_apis_callback_key_unique`,
  DROP COLUMN `callback_enabled`,
  DROP COLUMN `callback_key`,
  DROP COLUMN `callback_ref_key`,
  DROP COLUMN `callback_vendor_id_key`,
  DROP COLUMN `callback_status_key`,
  DROP COLUMN `callback_liveid_key`,
  DROP COLUMN `callback_success_codes`,
  DROP COLUMN `callback_failed_codes`,
  DROP COLUMN `callback_secret`,
  DROP COLUMN `callback_signature_header`,
  DROP COLUMN `callback_ips`;
ALTER TABLE `bank_masters` DROP COLUMN `upi_id`;
ALTER TABLE `users`
  DROP COLUMN `callback_method`,
  DROP COLUMN `callback_secret`;
