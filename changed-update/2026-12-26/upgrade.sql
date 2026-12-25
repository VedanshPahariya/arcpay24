-- ArcPay24 database upgrade, 2026-12-26
--
-- Run once on the live database BEFORE starting the new code. MariaDB 10.4+ or MySQL 8.
--   mysql -u USER -p DATABASE < upgrade.sql        (or phpMyAdmin: choose the database → Import)
--
-- Safe to run again: every step first checks if it is already done.
-- It only adds tables, columns and indexes. No recharge, wallet or user row is changed, except
-- users.callback_method (step 3). Take a backup first anyway.

SET NAMES utf8mb4;

-- 1. From the earlier updates (PR #1 and #8). Does nothing if you already ran them.
CREATE TABLE IF NOT EXISTS `recharge_request_ids` (
  `id`          bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     bigint(20) UNSIGNED NOT NULL,
  -- utf8mb4_bin = exact match, so "abc1" and "ABC1" are treated as different reqIds
  `request_id`  varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `recharge_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at`  timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `recharge_request_ids_user_request_unique` (`user_id`, `request_id`),
  KEY `recharge_request_ids_recharge_id_index` (`recharge_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `recharges` MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp();
-- The same fault in fund requests: the request time jumped to "now" when the admin answered.
ALTER TABLE `fund_requests` MODIFY `requested_at` timestamp NOT NULL DEFAULT current_timestamp();

-- 2. Callbacks: clients (users) and vendors (recharge_apis). Banks: UPI ID for the QR code (bank_masters)
SET @had_method = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'callback_method');
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'callback_method') = 0,
  'ALTER TABLE `users` ADD COLUMN `callback_method` VARCHAR(10) NOT NULL DEFAULT ''POST'' AFTER `callback_url`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'callback_secret') = 0,
  'ALTER TABLE `users` ADD COLUMN `callback_secret` VARCHAR(100) NULL DEFAULT NULL AFTER `callback_method`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bank_masters' AND COLUMN_NAME = 'upi_id') = 0,
  'ALTER TABLE `bank_masters` ADD COLUMN `upi_id` VARCHAR(255) NULL DEFAULT NULL AFTER `upi`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_enabled') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_enabled` TINYINT(1) NOT NULL DEFAULT 0 AFTER `callback_url`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_key') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_key` VARCHAR(64) NULL DEFAULT NULL AFTER `callback_enabled`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_ref_key') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_ref_key` VARCHAR(100) NULL DEFAULT NULL AFTER `callback_key`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_vendor_id_key') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_vendor_id_key` VARCHAR(100) NULL DEFAULT NULL AFTER `callback_ref_key`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_status_key') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_status_key` VARCHAR(100) NULL DEFAULT NULL AFTER `callback_vendor_id_key`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_liveid_key') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_liveid_key` VARCHAR(100) NULL DEFAULT NULL AFTER `callback_status_key`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_success_codes') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_success_codes` VARCHAR(255) NULL DEFAULT NULL AFTER `callback_liveid_key`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_failed_codes') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_failed_codes` VARCHAR(255) NULL DEFAULT NULL AFTER `callback_success_codes`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_secret') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_secret` VARCHAR(255) NULL DEFAULT NULL AFTER `callback_failed_codes`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_signature_header') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_signature_header` VARCHAR(100) NULL DEFAULT NULL AFTER `callback_secret`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND COLUMN_NAME = 'callback_ips') = 0,
  'ALTER TABLE `recharge_apis` ADD COLUMN `callback_ips` VARCHAR(255) NULL DEFAULT NULL AFTER `callback_signature_header`', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Clients who already saved a callback URL keep receiving it as GET, as before.
--    New clients start with signed POST. Skipped when this file is run again.
UPDATE `users` SET `callback_method` = 'GET', `updated_at` = `updated_at`, `created_at` = `created_at`
WHERE @had_method = 0 AND `callback_url` IS NOT NULL AND `callback_url` <> '';

-- 4. Log and queue of callbacks
CREATE TABLE IF NOT EXISTS `webhook_deliveries` (
  `id`              bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`         bigint(20) UNSIGNED NOT NULL,
  `recharge_id`     bigint(20) UNSIGNED DEFAULT NULL,
  `event_status`    varchar(50) NOT NULL,
  `payload`         text NOT NULL,
  -- pending, delivered, failed, replaced (a newer status was sent instead), cancelled (URL removed)
  `status`          varchar(20) NOT NULL DEFAULT 'pending',
  `attempts`        int(11) NOT NULL DEFAULT 0,
  `next_attempt_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `url`             text DEFAULT NULL,
  `http_status`     int(11) DEFAULT NULL,
  `last_error`      varchar(255) DEFAULT NULL,
  `last_attempt_at` timestamp NULL DEFAULT NULL,
  `created_at`      timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `webhook_deliveries_due_index` (`status`, `next_attempt_at`),
  KEY `webhook_deliveries_user_index` (`user_id`, `id`),
  KEY `webhook_deliveries_recharge_index` (`recharge_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vendor_callbacks` (
  `id`            bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `api_id`        bigint(20) UNSIGNED NOT NULL,
  `recharge_id`   bigint(20) UNSIGNED DEFAULT NULL,
  `method`        varchar(10) NOT NULL,
  `ip`            varchar(60) DEFAULT NULL,
  `payload`       text NOT NULL,
  `our_ref`       varchar(100) DEFAULT NULL,
  `vendor_ref`    varchar(100) DEFAULT NULL,
  `live_id`       varchar(100) DEFAULT NULL,
  `vendor_status` varchar(100) DEFAULT NULL,
  `status`        varchar(50) DEFAULT NULL,
  -- applied, duplicate, no_change, needs_review, not_found, refused, deferred (recharge still running)
  `result`        varchar(20) NOT NULL,
  `note`          varchar(255) DEFAULT NULL,
  `created_at`    timestamp NOT NULL DEFAULT current_timestamp(),
  `processed_at`  timestamp NULL DEFAULT NULL,
  `reviewed_at`   timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `vendor_callbacks_result_index` (`result`, `id`),
  KEY `vendor_callbacks_recharge_index` (`recharge_id`),
  KEY `vendor_callbacks_api_index` (`api_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Indexes for the reports, the BI dashboard and the callback lookup.
--    On a very large recharges table this step can take a few minutes.
SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharge_apis' AND INDEX_NAME = 'recharge_apis_callback_key_unique') = 0,
  'ALTER TABLE `recharge_apis` ADD UNIQUE KEY `recharge_apis_callback_key_unique` (`callback_key`)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharges' AND INDEX_NAME = 'recharges_created_at_index') = 0,
  'ALTER TABLE `recharges` ADD KEY `recharges_created_at_index` (`created_at`)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharges' AND INDEX_NAME = 'recharges_updated_at_index') = 0,
  'ALTER TABLE `recharges` ADD KEY `recharges_updated_at_index` (`updated_at`)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharges' AND INDEX_NAME = 'recharges_user_created_index') = 0,
  'ALTER TABLE `recharges` ADD KEY `recharges_user_created_index` (`user_id`, `created_at`)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharges' AND INDEX_NAME = 'recharges_user_updated_index') = 0,
  'ALTER TABLE `recharges` ADD KEY `recharges_user_updated_index` (`user_id`, `updated_at`)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recharges' AND INDEX_NAME = 'recharges_api_vendor_index') = 0,
  'ALTER TABLE `recharges` ADD KEY `recharges_api_vendor_index` (`api_id`, `vendor_id`)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
