-- ═══════════════════════════════════════════════════════════════════════════
-- ArcPay24 — LOCAL TEST DATABASE
-- Built from zappiodi_abhi.sql (latest dump, May 2026) + all changes up to Dec 2026.
--
--   • All 23 app tables (same columns, keys and foreign keys as production)
--   • NEW table recharge_request_ids (duplicate reqId protection, PR #1)
--   • Test data only — NO real users, phones, passwords or production data
--
-- !! FOR LOCAL TESTING ONLY. This file DROPS and re-creates every table in the
-- !! database you run it in. Never run it on the live database.
--
-- Run:   mysql -u root -p < arcdb/arcpay24_local.sql
--        (creates and fills the database `arcpay24_local`)
--
-- Test logins (the app compares passwords as plain text):
--   Admin     phone 9000000001   password Admin@123   pin 1234
--   API user  phone 9000000002   password Api@123     pin 1234
--             uid 2, token arcpay24-local-test-token, allowed IP 127.0.0.1
--
-- Works with MySQL 8.x and MariaDB 10.4+ (also in strict mode).
-- ═══════════════════════════════════════════════════════════════════════════

CREATE DATABASE IF NOT EXISTS `arcpay24_local` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `arcpay24_local`;

SET NAMES utf8mb4;
SET time_zone = "+00:00";
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET FOREIGN_KEY_CHECKS = 0;

-- ───────────────────────────────────────────────────────────────────────────
-- 0. Clean start (safe to run again: everything is reset)
-- ───────────────────────────────────────────────────────────────────────────
DROP TABLE IF EXISTS `admins`;
DROP TABLE IF EXISTS `adonis_schema`;
DROP TABLE IF EXISTS `adonis_schema_versions`;
DROP TABLE IF EXISTS `auth_access_tokens`;
DROP TABLE IF EXISTS `bank_masters`;
DROP TABLE IF EXISTS `commission_slabs`;
DROP TABLE IF EXISTS `fund_requests`;
DROP TABLE IF EXISTS `kycs`;
DROP TABLE IF EXISTS `locks`;
DROP TABLE IF EXISTS `operators`;
DROP TABLE IF EXISTS `rate_limits`;
DROP TABLE IF EXISTS `recharges`;
DROP TABLE IF EXISTS `recharge_apis`;
DROP TABLE IF EXISTS `recharge_api_operators`;
DROP TABLE IF EXISTS `slab_masters`;
DROP TABLE IF EXISTS `sms_apis`;
DROP TABLE IF EXISTS `sms_logs`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `user_api_switches`;
DROP TABLE IF EXISTS `user_api_switch_groups`;
DROP TABLE IF EXISTS `user_banks`;
DROP TABLE IF EXISTS `wallets`;
DROP TABLE IF EXISTS `wallet_transfers`;
DROP TABLE IF EXISTS `recharge_request_ids`;
DROP TABLE IF EXISTS `webhook_deliveries`;
DROP TABLE IF EXISTS `vendor_callbacks`;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Tables
--    Same as production, except: '0000-00-00 00:00:00' defaults → current_timestamp()
--    (MySQL 8 refuses zero dates in strict mode)
-- ───────────────────────────────────────────────────────────────────────────
CREATE TABLE `admins` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `phone` varchar(255) DEFAULT NULL,
  `customer_care_number` varchar(255) DEFAULT NULL,
  `gst` varchar(255) DEFAULT NULL,
  `address` varchar(100) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `company_name` varchar(100) DEFAULT NULL,
  `pincode` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `adonis_schema` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL,
  `migration_time` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `adonis_schema_versions` (
  `version` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `auth_access_tokens` (
  `id` int(10) UNSIGNED NOT NULL,
  `tokenable_id` bigint(20) UNSIGNED NOT NULL,
  `type` varchar(255) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `hash` varchar(255) NOT NULL,
  `abilities` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `bank_masters` (
  `id` int(10) UNSIGNED NOT NULL,
  `bank_name` varchar(255) NOT NULL,
  `branch_name` varchar(255) NOT NULL,
  `account_holder_name` varchar(255) NOT NULL,
  `account_number` varchar(255) NOT NULL,
  `ifsc_code` varchar(255) NOT NULL,
  `cdm_charge` int(11) NOT NULL,
  `third_party_transfer_charge` int(11) NOT NULL,
  `cash_deposite_charge` int(11) NOT NULL,
  `upi` tinyint(1) DEFAULT 0,
  `upi_id` varchar(255) DEFAULT NULL,
  `imps` tinyint(1) DEFAULT 1,
  `neft` tinyint(1) DEFAULT 0,
  `rtgs` tinyint(1) DEFAULT 0,
  `cdm` tinyint(1) DEFAULT 0,
  `third_party_transfer` tinyint(1) DEFAULT 0,
  `cash_deposit` tinyint(1) DEFAULT 0,
  `remark` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `commission_slabs` (
  `id` int(10) UNSIGNED NOT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `operator_type` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `operator_name` varchar(255) NOT NULL,
  `commission` decimal(7,2) NOT NULL DEFAULT 0.00,
  `surcharge` decimal(7,2) NOT NULL DEFAULT 0.00,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `slab_master_id` int(10) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `fund_requests` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `bank_id` int(10) UNSIGNED DEFAULT NULL,
  `outlet_name` varchar(255) NOT NULL,
  `bank_name` varchar(255) NOT NULL,
  `payment_method` varchar(255) NOT NULL,
  `utr` varchar(255) NOT NULL,
  `requested_amount` varchar(255) NOT NULL,
  `mobile_number_in_bank` varchar(255) NOT NULL,
  `name_in_account` varchar(255) DEFAULT NULL,
  `status` varchar(255) NOT NULL,
  `remark` varchar(255) DEFAULT NULL,
  `requested_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `admin_response_at` timestamp NULL DEFAULT NULL,
  `amount_to_transfer` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `kycs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `aadhar_verified` tinyint(1) DEFAULT 0,
  `pan_verified` tinyint(1) DEFAULT 0,
  `gst_verified` tinyint(1) DEFAULT 0,
  `kyc_status` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `aadhar` mediumblob DEFAULT NULL,
  `pan` mediumblob DEFAULT NULL,
  `gst` mediumblob DEFAULT NULL,
  `aadhar_type` varchar(255) DEFAULT NULL,
  `pan_type` varchar(255) DEFAULT NULL,
  `gst_type` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `locks` (
  `key` varchar(255) NOT NULL,
  `owner` varchar(255) NOT NULL,
  `expiration` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `operators` (
  `id` int(10) UNSIGNED NOT NULL,
  `operator_type` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `operator_name` varchar(255) NOT NULL,
  `operator_down` tinyint(1) DEFAULT 0,
  `transcation_rules` varchar(255) DEFAULT 'range',
  `min_range` bigint(20) DEFAULT 1,
  `max_range` bigint(20) DEFAULT 100000,
  `amount_accepted` varchar(255) DEFAULT NULL,
  `recharge_api` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rate_limits` (
  `key` varchar(255) NOT NULL,
  `points` int(9) NOT NULL DEFAULT 0,
  `expire` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `recharges` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `outlet_name` varchar(255) NOT NULL,
  `mobile_number` varchar(255) NOT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `operator_name` varchar(100) NOT NULL,
  `request_id` varchar(100) NOT NULL,
  `live_id` varchar(100) DEFAULT NULL,
  `vendor_id` varchar(100) DEFAULT NULL,
  `response_id` varchar(100) DEFAULT NULL,
  `status` varchar(50) NOT NULL,
  `opening_bal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `debited_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `commission` decimal(7,2) NOT NULL DEFAULT 0.00,
  `closing_bal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `responses` text DEFAULT NULL,
  `api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `request_mode` varchar(50) DEFAULT NULL,
  `response_time` varchar(100) DEFAULT NULL,
  `message` varchar(50) DEFAULT NULL,
  `api_request_number` int(11) DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `amount` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `recharge_apis` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `api_method` varchar(255) NOT NULL,
  `recharge_request_url` text NOT NULL,
  `balance_check_url` text DEFAULT NULL,
  `status_check_url` text DEFAULT NULL,
  `dispute_request_url` text DEFAULT NULL,
  `callback_url` text DEFAULT NULL,
  `callback_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `callback_key` VARCHAR(64) NULL DEFAULT NULL,
  `callback_ref_key` VARCHAR(100) NULL DEFAULT NULL,
  `callback_vendor_id_key` VARCHAR(100) NULL DEFAULT NULL,
  `callback_status_key` VARCHAR(100) NULL DEFAULT NULL,
  `callback_liveid_key` VARCHAR(100) NULL DEFAULT NULL,
  `callback_success_codes` VARCHAR(255) NULL DEFAULT NULL,
  `callback_failed_codes` VARCHAR(255) NULL DEFAULT NULL,
  `callback_secret` VARCHAR(255) NULL DEFAULT NULL,
  `callback_signature_header` VARCHAR(100) NULL DEFAULT NULL,
  `callback_ips` VARCHAR(255) NULL DEFAULT NULL,
  `status_key` varchar(255) NOT NULL,
  `liveid_key` varchar(255) NOT NULL,
  `response_id_key` varchar(255) NOT NULL,
  `message_key` varchar(255) NOT NULL,
  `success_codes` varchar(255) NOT NULL,
  `failed_codes` varchar(255) NOT NULL,
  `balance_key` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `recharge_api_operators` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `operator_name` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `transcation_rules` varchar(255) DEFAULT 'range',
  `min_range` bigint(20) DEFAULT 1,
  `max_range` bigint(20) DEFAULT 100000,
  `amount_accepted` varchar(255) DEFAULT NULL,
  `recharge_api` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `slab_masters` (
  `id` int(10) UNSIGNED NOT NULL,
  `package_name` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `sms_apis` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `api_url` text NOT NULL,
  `transcation_types` varchar(255) NOT NULL,
  `api_method` varchar(255) NOT NULL,
  `response_key` varchar(255) NOT NULL,
  `success_codes` varchar(255) NOT NULL,
  `failed_codes` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `sms_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `transcation_types` varchar(255) NOT NULL,
  `sms_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `msg_status` varchar(255) NOT NULL,
  `res_id` varchar(255) NOT NULL,
  `sms` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `phone` varchar(255) NOT NULL,
  `email` varchar(254) DEFAULT NULL,
  `pincode` varchar(255) NOT NULL,
  `outlet` varchar(255) NOT NULL,
  `gstnumber` varchar(255) DEFAULT NULL,
  `role` varchar(255) NOT NULL,
  `kyc_status` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `pin` varchar(255) NOT NULL,
  `ip` varchar(255) DEFAULT NULL,
  `api_token` varchar(255) DEFAULT NULL,
  `is_Active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `slab_id` int(10) UNSIGNED DEFAULT NULL,
  `callback_url` text DEFAULT NULL,
  `callback_method` VARCHAR(10) NOT NULL DEFAULT 'POST',
  `callback_secret` VARCHAR(100) NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_api_switches` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `transcation_rules` varchar(255) DEFAULT 'range',
  `user_api_switch_choices` varchar(255) DEFAULT 'unassign',
  `min_range` bigint(20) DEFAULT 1,
  `max_range` bigint(20) DEFAULT 100000,
  `amount_accepted` varchar(255) DEFAULT NULL,
  `recharge_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_api_switch_groups` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_api_switch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `recharge_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `operator_blocked` tinyint(1) DEFAULT 0,
  `priority_number` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_banks` (
  `id` int(10) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `bank_id` int(10) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `wallets` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `balance` decimal(12,2) NOT NULL DEFAULT 0.00,
  `capping` decimal(12,2) NOT NULL DEFAULT 0.00,
  `last_transcation` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `user_id` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `wallet_transfers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `wallet_id` bigint(20) UNSIGNED DEFAULT NULL,
  `amount` varchar(50) NOT NULL,
  `closing_amount` varchar(50) NOT NULL,
  `transcation_type` varchar(50) NOT NULL,
  `transcation_status` varchar(50) DEFAULT NULL,
  `transcation_initiator` varchar(50) NOT NULL,
  `utr` varchar(100) DEFAULT NULL,
  `remark` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- NEW (Dec 2026, PR #1): one row per (user, reqId) so the same reqId can't be charged twice.
-- Same as database/recharge_request_ids.sql
CREATE TABLE `recharge_request_ids` (
  `id`          bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     bigint(20) UNSIGNED NOT NULL,
  `request_id`  varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `recharge_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at`  timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `recharge_request_ids_user_request_unique` (`user_id`, `request_id`),
  KEY `recharge_request_ids_recharge_id_index` (`recharge_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- NEW (26 Dec 2026): callback queue and log. Same as changed-update/2026-12-26/upgrade.sql
CREATE TABLE `webhook_deliveries` (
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

CREATE TABLE `vendor_callbacks` (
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

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Keys and auto-increment (auto-increment starts after the test data)
-- ───────────────────────────────────────────────────────────────────────────
ALTER TABLE `admins`
  ADD PRIMARY KEY (`id`);


ALTER TABLE `adonis_schema`
  ADD PRIMARY KEY (`id`);


ALTER TABLE `adonis_schema_versions`
  ADD PRIMARY KEY (`version`);


ALTER TABLE `auth_access_tokens`
  ADD PRIMARY KEY (`id`),
  ADD KEY `auth_access_tokens_tokenable_id_foreign` (`tokenable_id`);


ALTER TABLE `bank_masters`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `bank_masters_account_number_unique` (`account_number`);


ALTER TABLE `commission_slabs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `commission_slabs_operator_id_foreign` (`operator_id`),
  ADD KEY `commission_slabs_slab_master_id_foreign` (`slab_master_id`);


ALTER TABLE `fund_requests`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fund_requests_user_id_foreign` (`user_id`),
  ADD KEY `fund_requests_bank_id_foreign` (`bank_id`);


ALTER TABLE `kycs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `kycs_user_id_foreign` (`user_id`);


ALTER TABLE `locks`
  ADD PRIMARY KEY (`key`);


ALTER TABLE `operators`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `operators_operator_code_unique` (`operator_code`),
  ADD UNIQUE KEY `operators_operator_name_unique` (`operator_name`),
  ADD KEY `operators_recharge_api_foreign` (`recharge_api`);


ALTER TABLE `rate_limits`
  ADD PRIMARY KEY (`key`);


ALTER TABLE `recharges`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `recharges_response_id_unique` (`response_id`),
  ADD KEY `recharges_user_id_foreign` (`user_id`),
  ADD KEY `recharges_operator_id_foreign` (`operator_id`),
  ADD KEY `recharges_response_id_index` (`response_id`),
  ADD KEY `recharges_api_id_foreign` (`api_id`),
  ADD KEY `recharges_created_at_index` (`created_at`),
  ADD KEY `recharges_updated_at_index` (`updated_at`),
  ADD KEY `recharges_user_created_index` (`user_id`, `created_at`),
  ADD KEY `recharges_user_updated_index` (`user_id`, `updated_at`),
  ADD KEY `recharges_api_vendor_index` (`api_id`, `vendor_id`);


ALTER TABLE `recharge_apis`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `recharge_apis_callback_key_unique` (`callback_key`);


ALTER TABLE `recharge_api_operators`
  ADD PRIMARY KEY (`id`),
  ADD KEY `recharge_api_operators_operator_id_foreign` (`operator_id`),
  ADD KEY `recharge_api_operators_recharge_api_foreign` (`recharge_api`);


ALTER TABLE `slab_masters`
  ADD PRIMARY KEY (`id`);


ALTER TABLE `sms_apis`
  ADD PRIMARY KEY (`id`);


ALTER TABLE `sms_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `sms_logs_sms_api_id_foreign` (`sms_api_id`);


ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `users_phone_unique` (`phone`),
  ADD UNIQUE KEY `users_email_unique` (`email`),
  ADD UNIQUE KEY `users_gstnumber_unique` (`gstnumber`),
  ADD KEY `users_phone_index` (`phone`),
  ADD KEY `users_slab_id_foreign` (`slab_id`);


ALTER TABLE `user_api_switches`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_api_switches_recharge_api_id_foreign` (`recharge_api_id`),
  ADD KEY `user_api_switches_user_id_foreign` (`user_id`);


ALTER TABLE `user_api_switch_groups`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_api_switch_groups_user_api_switch_id_foreign` (`user_api_switch_id`),
  ADD KEY `user_api_switch_groups_operator_id_foreign` (`operator_id`),
  ADD KEY `user_api_switch_groups_recharge_api_id_foreign` (`recharge_api_id`);


ALTER TABLE `user_banks`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_banks_user_id_bank_id_unique` (`user_id`,`bank_id`),
  ADD KEY `user_banks_bank_id_foreign` (`bank_id`);


ALTER TABLE `wallets`
  ADD PRIMARY KEY (`id`),
  ADD KEY `wallets_user_id_foreign` (`user_id`);


ALTER TABLE `wallet_transfers`
  ADD PRIMARY KEY (`id`),
  ADD KEY `wallet_transfers_wallet_id_index` (`wallet_id`);


ALTER TABLE `admins`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `adonis_schema`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `auth_access_tokens`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `bank_masters`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `commission_slabs`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `fund_requests`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `kycs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `operators`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `recharges`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `recharge_apis`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `recharge_api_operators`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `slab_masters`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `sms_apis`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `sms_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `user_api_switches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `user_api_switch_groups`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `user_banks`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `wallets`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


ALTER TABLE `wallet_transfers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;


-- ───────────────────────────────────────────────────────────────────────────
-- 3. Test data
-- ───────────────────────────────────────────────────────────────────────────

-- Migration history (so `node ace migration:status` sees everything as already run)
INSERT INTO `adonis_schema` (`id`, `name`, `batch`, `migration_time`) VALUES
(1, 'database/migrations/1712134555432_create_wallets_table', 1, '2024-07-30 12:11:48'),
(2, 'database/migrations/1712134771096_create_kycs_table', 1, '2024-07-30 12:11:50'),
(3, 'database/migrations/1712135022610_create_users_table', 1, '2024-07-30 12:11:54'),
(4, 'database/migrations/1712138335264_create_smsapis_table', 1, '2024-07-30 12:11:55'),
(5, 'database/migrations/1712138487061_create_smslogs_table', 1, '2024-07-30 12:11:57'),
(6, 'database/migrations/1712140319205_create_operators_table', 1, '2024-07-30 12:12:00'),
(7, 'database/migrations/1712140529667_create_commission_slabs_table', 1, '2024-07-30 12:12:03'),
(8, 'database/migrations/1712140717093_create_slab_masters_table', 1, '2024-07-30 12:12:04'),
(9, 'database/migrations/1712141329427_create_alter_commission_slab_01_s_table', 1, '2024-07-30 12:12:06'),
(10, 'database/migrations/1712141820628_create_bank_masters_table', 1, '2024-07-30 12:12:07'),
(11, 'database/migrations/1712141833961_create_fund_requests_table', 1, '2024-07-30 12:12:09'),
(12, 'database/migrations/1712143322247_create_recharge_apis_table', 1, '2024-07-30 12:12:09'),
(13, 'database/migrations/1712143538374_create_recharge_api_operators_table', 1, '2024-07-30 12:12:10'),
(14, 'database/migrations/1712144108091_create_recharges_table', 1, '2024-07-30 12:12:11'),
(15, 'database/migrations/1712145523989_create_alter_users_02_s_table', 1, '2024-07-30 12:12:13'),
(16, 'database/migrations/1712145541976_create_alter_kyc_01_s_table', 1, '2024-07-30 12:12:15'),
(17, 'database/migrations/1712309625480_create_user_banks_table', 1, '2024-07-30 12:12:17'),
(18, 'database/migrations/1712309647137_create_auth_access_tokens_table', 1, '2024-07-30 12:12:17'),
(19, 'database/migrations/1712310981399_create_alter_kyc_for_images_03_s_table', 1, '2024-07-30 12:12:18'),
(20, 'database/migrations/1713512330418_create_add_user_in_wallets_table', 1, '2024-07-30 12:12:20'),
(21, 'database/migrations/1715848464552_create_locks_table', 1, '2024-07-30 12:12:21'),
(22, 'database/migrations/1715936795845_create_rate_limits_table', 1, '2024-07-30 12:12:23'),
(23, 'database/migrations/1716058829905_create_alter_operator_table_to_add_recharge_apis_table', 1, '2024-07-30 12:12:24'),
(24, 'database/migrations/1719250337163_create_user_api_switches_table', 1, '2024-07-30 12:12:27'),
(25, 'database/migrations/1719254694563_create_user_api_switch_groups_table', 1, '2024-07-30 12:12:30'),
(26, 'database/migrations/1720982459132_create_wallet_transfers_table', 1, '2024-07-30 12:12:33'),
(27, 'database/migrations/1721130926732_create_alter_fund_requests_table', 1, '2024-07-30 12:12:34'),
(28, 'database/migrations/1721295667616_create_alter_kyc_add_mime_types_table', 1, '2024-07-30 12:12:36'),
(29, 'database/migrations/1722019600982_create_alter_sms_logs_001_s_table', 1, '2024-07-30 12:12:40'),
(30, 'database/migrations/1722107101622_create_add_amount_in_recharges_table', 1, '2024-07-30 12:12:42'),
(31, 'database/migrations/1722189541831_create_admins_table', 1, '2024-07-30 12:12:44'),
(32, 'database/migrations/1722225599288_create_add_callback_to_users_table', 1, '2024-07-30 12:12:46');

INSERT INTO `adonis_schema_versions` (`version`) VALUES
(2);

-- Company info (shown on the landing page and admin "Change Info")
INSERT INTO `admins` (`id`, `phone`, `customer_care_number`, `gst`, `address`, `email`, `company_name`, `pincode`) VALUES
(1, '9000000000', '1800000000', NULL, 'Test address, Jaipur', 'support@arcpay24.com', 'ArcPay24', '302001');

-- One commission package
INSERT INTO `slab_masters` (`id`, `package_name`, `created_at`, `updated_at`) VALUES
(1, 'Default', NOW(), NOW());

-- Test vendor API → the small mock server in arcdb/mock_vendor.js (port 4000)
-- Reply format: {"status": 1|2|0, "opid": "...", "txid": "...", "msg": "..."}
--   1 = Success, 2 = Failed, anything else = Pending
INSERT INTO `recharge_apis` (`id`, `name`, `api_method`, `recharge_request_url`, `balance_check_url`, `status_check_url`, `dispute_request_url`, `callback_url`, `status_key`, `liveid_key`, `response_id_key`, `message_key`, `success_codes`, `failed_codes`, `balance_key`, `created_at`, `updated_at`) VALUES
(1, 'Local Mock Vendor', 'GET', 'http://127.0.0.1:4000/recharge?mobile={MOBILE}&amount={AMOUNT}&op={OPERATOR}&tid={TID}', 'http://127.0.0.1:4000/balance', NULL, NULL, NULL, 'status', 'opid', 'txid', 'msg', '1', '2', 'balance', NOW(), NOW());

-- Banks for adding money (invented accounts and UPI IDs, don't pay to them)
INSERT INTO `bank_masters` (`id`, `bank_name`, `branch_name`, `account_holder_name`, `account_number`, `ifsc_code`, `cdm_charge`, `third_party_transfer_charge`, `cash_deposite_charge`, `upi`, `upi_id`, `imps`, `neft`, `rtgs`, `cdm`, `third_party_transfer`, `cash_deposit`, `remark`) VALUES
(1, 'HDFC BANK LTD.', 'Andheri East, Mumbai', 'ArcPay24 Demo', '00000012345678', 'HDFC0000000', 25, 0, 50, 1, 'arcpay24.demo@testbank', 1, 1, 1, 1, 0, 1, 'Cash deposits are checked the next working day'),
(2, 'STATE BANK OF INDIA', 'MP Nagar, Bhopal', 'ArcPay24 Demo', '00000098765432', 'SBIN0000000', 0, 0, 0, 0, NULL, 1, 1, 0, 0, 0, 0, NULL);

INSERT INTO `user_banks` (`user_id`, `bank_id`) VALUES (2, 1), (2, 2);

-- Operators and their operator codes (same codes as production)
INSERT INTO `operators` (`id`, `operator_type`, `operator_code`, `operator_name`, `operator_down`, `transcation_rules`, `min_range`, `max_range`, `amount_accepted`, `recharge_api`) VALUES
(1, 'Prepaid', 'RJ01', 'Reliance JIO', 0, 'range', 10, 5000, NULL, 1),
(2, 'Prepaid', 'AT01', 'Airtel',       0, 'range', 10, 5000, NULL, 1),
(3, 'Prepaid', 'VI01', 'VI',           0, 'range', 10, 5000, NULL, 1),
(4, 'Prepaid', 'BS01', 'BSNL',         0, 'range', 10, 5000, NULL, 1),
(5, 'Prepaid', 'GP01', 'Google Play',  0, 'choices', 1, 100000, '100,300,500,1000', 1),
(6, 'DTH',     'TP01', 'Tata Play',    0, 'range', 100, 10000, NULL, 1);

-- Vendor-side operator codes for the mock vendor (what /admin/apiOperator edits)
INSERT INTO `recharge_api_operators` (`id`, `operator_id`, `operator_name`, `operator_code`, `transcation_rules`, `min_range`, `max_range`, `amount_accepted`, `recharge_api`) VALUES
(1, 1, 'Reliance JIO', 'JIO',  'range', 10, 5000, NULL, 1),
(2, 2, 'Airtel',       'AIR',  'range', 10, 5000, NULL, 1),
(3, 3, 'VI',           'VIL',  'range', 10, 5000, NULL, 1),
(4, 4, 'BSNL',         'BSNL', 'range', 10, 5000, NULL, 1),
(5, 5, 'Google Play',  'GPL',  'choices', 1, 100000, '100,300,500,1000', 1),
(6, 6, 'Tata Play',    'TATA', 'range', 100, 10000, NULL, 1);

-- Commission % per operator in the "Default" package (what /admin/slab-master/list edits)
INSERT INTO `commission_slabs` (`id`, `operator_id`, `operator_type`, `operator_code`, `operator_name`, `commission`, `surcharge`, `created_at`, `updated_at`, `slab_master_id`) VALUES
(1, 1, 'Prepaid', 'RJ01', 'Reliance JIO', 2.50, 0.00, NOW(), NOW(), 1),
(2, 2, 'Prepaid', 'AT01', 'Airtel',       3.00, 0.00, NOW(), NOW(), 1),
(3, 3, 'Prepaid', 'VI01', 'VI',           4.20, 0.00, NOW(), NOW(), 1),
(4, 4, 'Prepaid', 'BS01', 'BSNL',         5.00, 0.50, NOW(), NOW(), 1),
(5, 5, 'Prepaid', 'GP01', 'Google Play',  1.00, 0.00, NOW(), NOW(), 1),
(6, 6, 'DTH',     'TP01', 'Tata Play',    3.50, 0.00, NOW(), NOW(), 1);

-- Users (passwords are plain text because the app compares them that way)
INSERT INTO `users` (`id`, `name`, `phone`, `email`, `pincode`, `outlet`, `gstnumber`, `role`, `kyc_status`, `password`, `pin`, `ip`, `api_token`, `is_Active`, `created_at`, `updated_at`, `slab_id`, `callback_url`) VALUES
(1, 'ArcPay24 Admin', '9000000001', 'admin@arcpay24.local', '302001', 'ArcPay24 HQ',   NULL, 'Admin', 'verified', 'Admin@123', '1234', NULL,        NULL,                        1, NOW(), NOW(), 1, NULL),
(2, 'Test API User',  '9000000002', 'api@arcpay24.local',   '302001', 'Test Retailer', NULL, 'Api',   'verified', 'Api@123',   '1234', '127.0.0.1', 'arcpay24-local-test-token', 1, NOW(), NOW(), 1, NULL);

-- Wallets (the API user starts with ₹10,000 to test recharges)
INSERT INTO `wallets` (`id`, `balance`, `capping`, `last_transcation`, `user_id`) VALUES
(1, 0.00,     0.00, NOW(), 1),
(2, 10000.00, 0.00, NOW(), 2);

-- KYC rows (the app creates one per user)
INSERT INTO `kycs` (`id`, `aadhar_verified`, `pan_verified`, `gst_verified`, `kyc_status`, `created_at`, `updated_at`, `user_id`) VALUES
(1, 1, 1, 0, 'verified', NOW(), NOW(), 1),
(2, 1, 1, 0, 'verified', NOW(), NOW(), 2);

-- API switches (what /admin/user/api-switch edits). API user → "user_wise" on the mock vendor.
INSERT INTO `user_api_switches` (`id`, `transcation_rules`, `user_api_switch_choices`, `min_range`, `max_range`, `amount_accepted`, `recharge_api_id`, `user_id`) VALUES
(1, 'range', 'unassign',  1, 100000, NULL, NULL, 1),
(2, 'range', 'user_wise', 1, 100000, NULL, 1,    2);

-- "Multiple APIs" list for the API user (what the Multiple APIs section edits), so the
-- "group_wise" switch also works: every operator → mock vendor, not blocked, priority 101
INSERT INTO `user_api_switch_groups` (`id`, `user_api_switch_id`, `operator_id`, `recharge_api_id`, `operator_blocked`, `priority_number`) VALUES
(1, 2, 1, 1, 0, 101),
(2, 2, 2, 1, 0, 101),
(3, 2, 3, 1, 0, 101),
(4, 2, 4, 1, 0, 101),
(5, 2, 5, 1, 0, 101),
(6, 2, 6, 1, 0, 101);

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Foreign keys (added after the data, so the data is checked against them)
-- ───────────────────────────────────────────────────────────────────────────
ALTER TABLE `auth_access_tokens`
  ADD CONSTRAINT `auth_access_tokens_tokenable_id_foreign` FOREIGN KEY (`tokenable_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;


ALTER TABLE `commission_slabs`
  ADD CONSTRAINT `commission_slabs_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `commission_slabs_slab_master_id_foreign` FOREIGN KEY (`slab_master_id`) REFERENCES `slab_masters` (`id`) ON DELETE CASCADE;


ALTER TABLE `fund_requests`
  ADD CONSTRAINT `fund_requests_bank_id_foreign` FOREIGN KEY (`bank_id`) REFERENCES `bank_masters` (`id`),
  ADD CONSTRAINT `fund_requests_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);


ALTER TABLE `kycs`
  ADD CONSTRAINT `kycs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;


ALTER TABLE `operators`
  ADD CONSTRAINT `operators_recharge_api_foreign` FOREIGN KEY (`recharge_api`) REFERENCES `recharge_apis` (`id`);


ALTER TABLE `recharges`
  ADD CONSTRAINT `recharges_api_id_foreign` FOREIGN KEY (`api_id`) REFERENCES `recharge_apis` (`id`),
  ADD CONSTRAINT `recharges_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`),
  ADD CONSTRAINT `recharges_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);


ALTER TABLE `recharge_api_operators`
  ADD CONSTRAINT `recharge_api_operators_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`),
  ADD CONSTRAINT `recharge_api_operators_recharge_api_foreign` FOREIGN KEY (`recharge_api`) REFERENCES `recharge_apis` (`id`);


ALTER TABLE `sms_logs`
  ADD CONSTRAINT `sms_logs_sms_api_id_foreign` FOREIGN KEY (`sms_api_id`) REFERENCES `sms_apis` (`id`);


ALTER TABLE `users`
  ADD CONSTRAINT `users_slab_id_foreign` FOREIGN KEY (`slab_id`) REFERENCES `slab_masters` (`id`) ON DELETE CASCADE;


ALTER TABLE `user_api_switches`
  ADD CONSTRAINT `user_api_switches_recharge_api_id_foreign` FOREIGN KEY (`recharge_api_id`) REFERENCES `recharge_apis` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `user_api_switches_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;


ALTER TABLE `user_api_switch_groups`
  ADD CONSTRAINT `user_api_switch_groups_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_api_switch_groups_recharge_api_id_foreign` FOREIGN KEY (`recharge_api_id`) REFERENCES `recharge_apis` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_api_switch_groups_user_api_switch_id_foreign` FOREIGN KEY (`user_api_switch_id`) REFERENCES `user_api_switches` (`id`) ON DELETE CASCADE;


ALTER TABLE `user_banks`
  ADD CONSTRAINT `user_banks_bank_id_foreign` FOREIGN KEY (`bank_id`) REFERENCES `bank_masters` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_banks_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;


ALTER TABLE `wallets`
  ADD CONSTRAINT `wallets_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);


ALTER TABLE `wallet_transfers`
  ADD CONSTRAINT `wallet_transfers_wallet_id_foreign` FOREIGN KEY (`wallet_id`) REFERENCES `wallets` (`id`);

SET FOREIGN_KEY_CHECKS = 1;

-- Quick check after import:
--   SELECT id, name, phone, role FROM users;
--   SELECT operator_code, operator_name FROM operators;
