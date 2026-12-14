-- MySQL Database Import Script
-- Modified for direct MySQL CLI usage on Ubuntu VPS
-- 
-- INSTRUCTIONS:
-- 1. Replace 'your_database_name' below with your actual database name
-- 2. Save this file (e.g., as import.sql)
-- 3. Import using: mysql -u your_username -p your_database_name < import.sql
-- 

-- Use your database (replace with your actual database name)
USE final_build;

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- --------------------------------------------------------
-- Table structure for table `admins`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `admins`;
CREATE TABLE `admins` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `phone` varchar(255) DEFAULT NULL,
  `customer_care_number` varchar(255) DEFAULT NULL,
  `gst` varchar(255) DEFAULT NULL,
  `address` varchar(100) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `company_name` varchar(100) DEFAULT NULL,
  `pincode` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `adonis_schema`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `adonis_schema`;
CREATE TABLE `adonis_schema` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL,
  `migration_time` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- --------------------------------------------------------
-- Table structure for table `adonis_schema_versions`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `adonis_schema_versions`;
CREATE TABLE `adonis_schema_versions` (
  `version` int(10) UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `adonis_schema_versions` (`version`) VALUES (2);

-- --------------------------------------------------------
-- Table structure for table `slab_masters`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `slab_masters`;
CREATE TABLE `slab_masters` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `package_name` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `slab_masters` (`id`, `package_name`, `created_at`, `updated_at`) VALUES
(1, 'package 01', '2024-07-31 01:29:18', '2024-07-31 01:29:18'),
(2, 'demo package', '2024-08-22 06:48:58', '2024-08-22 06:48:58');

-- --------------------------------------------------------
-- Table structure for table `users`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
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
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `slab_id` int(10) UNSIGNED DEFAULT NULL,
  `callback_url` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_phone_unique` (`phone`),
  UNIQUE KEY `users_email_unique` (`email`),
  UNIQUE KEY `users_gstnumber_unique` (`gstnumber`),
  KEY `users_phone_index` (`phone`),
  KEY `users_slab_id_foreign` (`slab_id`),
  CONSTRAINT `users_slab_id_foreign` FOREIGN KEY (`slab_id`) REFERENCES `slab_masters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`id`, `name`, `phone`, `email`, `pincode`, `outlet`, `gstnumber`, `role`, `kyc_status`, `password`, `pin`, `ip`, `api_token`, `is_Active`, `created_at`, `updated_at`, `slab_id`, `callback_url`) VALUES
(1, 'Admin', '7030999991', 'admin@admin.com', '210507', 'admin outlet', NULL, 'Admin', 'not verified', 'Om@112255', '000000', '103.149.68.47', NULL, 1, '2025-06-28 19:19:37', '2024-07-31 01:29:49', 1, NULL),
(2, 'demo user 1', '1111111112', 'demouser1@gmail.com', '451010', 'demo user 1', NULL, 'Api', 'not verified', 'WMwjhkQc', '102629', NULL, '8ec1c0b23bf35b5e7a9e3d23c52925bc0b2612f9b87a84e97bbf7f500a7d7bfd', 1, '2024-08-22 07:19:20', '2024-08-22 07:19:20', 2, NULL),
(3, 'BPFM 1', '1122334455', 'bpfm1@gmail.com', '208003', 'nothing', '32FOVPS6642G1ZB', 'Api', 'not verified', 'VGeJavHK', '538902', '159.65.156.128', '33b2b2d8639373946080e37c7336dc7e316457547fa718d46db48d25f1c2f2c2', 1, '2025-07-04 01:56:07', '2025-07-04 01:56:07', 2, NULL),
(4, 'BPFM 2', '3545798756', 'bpfm2@gmail.com', '208003', 'real nothing ', '32FOVPS6642G1ZT', 'Api', 'not verified', '3FgBduUJ', '653583', NULL, 'aef64ace180ca29d4dd11426688c33b8ba0bfb10afe165b77039258ae7031c2d', 1, '2025-07-03 20:40:11', '2025-07-03 20:40:11', 2, NULL);

-- --------------------------------------------------------
-- Table structure for table `auth_access_tokens`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `auth_access_tokens`;
CREATE TABLE `auth_access_tokens` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `tokenable_id` bigint(20) UNSIGNED NOT NULL,
  `type` varchar(255) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `hash` varchar(255) NOT NULL,
  `abilities` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `auth_access_tokens_tokenable_id_foreign` (`tokenable_id`),
  CONSTRAINT `auth_access_tokens_tokenable_id_foreign` FOREIGN KEY (`tokenable_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `auth_access_tokens` (`id`, `tokenable_id`, `type`, `name`, `hash`, `abilities`, `created_at`, `updated_at`, `last_used_at`, `expires_at`) VALUES
(1, 2, 'auth_token', NULL, '8ec1c0b23bf35b5e7a9e3d23c52925bc0b2612f9b87a84e97bbf7f500a7d7bfd', '[\"*\"]', '2024-08-22 07:19:20', '2024-08-22 07:19:20', NULL, NULL),
(3, 4, 'auth_token', NULL, 'aef64ace180ca29d4dd11426688c33b8ba0bfb10afe165b77039258ae7031c2d', '[\"*\"]', '2025-07-03 20:40:11', '2025-07-03 20:40:11', NULL, NULL),
(4, 3, 'auth_token', NULL, '33b2b2d8639373946080e37c7336dc7e316457547fa718d46db48d25f1c2f2c2', '[\"*\"]', '2025-07-04 01:53:56', '2025-07-04 01:53:56', NULL, NULL);

-- --------------------------------------------------------
-- Table structure for table `bank_masters`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `bank_masters`;
CREATE TABLE `bank_masters` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `bank_name` varchar(255) NOT NULL,
  `branch_name` varchar(255) NOT NULL,
  `account_holder_name` varchar(255) NOT NULL,
  `account_number` varchar(255) NOT NULL,
  `ifsc_code` varchar(255) NOT NULL,
  `cdm_charge` int(11) NOT NULL,
  `third_party_transfer_charge` int(11) NOT NULL,
  `cash_deposite_charge` int(11) NOT NULL,
  `upi` tinyint(1) DEFAULT 0,
  `imps` tinyint(1) DEFAULT 1,
  `neft` tinyint(1) DEFAULT 0,
  `rtgs` tinyint(1) DEFAULT 0,
  `cdm` tinyint(1) DEFAULT 0,
  `third_party_transfer` tinyint(1) DEFAULT 0,
  `cash_deposit` tinyint(1) DEFAULT 0,
  `remark` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bank_masters_account_number_unique` (`account_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `recharge_apis`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `recharge_apis`;
CREATE TABLE `recharge_apis` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `api_method` varchar(255) NOT NULL,
  `recharge_request_url` text NOT NULL,
  `balance_check_url` text DEFAULT NULL,
  `status_check_url` text DEFAULT NULL,
  `dispute_request_url` text DEFAULT NULL,
  `callback_url` text DEFAULT NULL,
  `status_key` varchar(255) NOT NULL,
  `liveid_key` varchar(255) NOT NULL,
  `response_id_key` varchar(255) NOT NULL,
  `message_key` varchar(255) NOT NULL,
  `success_codes` varchar(255) NOT NULL,
  `failed_codes` varchar(255) NOT NULL,
  `balance_key` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `recharge_apis` (`id`, `name`, `api_method`, `recharge_request_url`, `balance_check_url`, `status_check_url`, `dispute_request_url`, `callback_url`, `status_key`, `liveid_key`, `response_id_key`, `message_key`, `success_codes`, `failed_codes`, `balance_key`, `created_at`, `updated_at`) VALUES
(1, 'Recharge queen', 'GET', 'https://www.rechargequeen.in/apiservice.asmx/Recharge?apiToken=5b7437a2f6ad4a0ba400473aba5fefac&mn={MOBILE}&op={OPERATOR}&amt={AMOUNT}&reqid={TID}&field1=&field2=', NULL, NULL, NULL, NULL, 'status', 'field1', 'field1', 'remark', 'SUCCESS', 'FAILED,FREQUENT,REFUND', 'bal', '2025-06-28 19:37:06', '2025-06-28 19:37:06');

-- --------------------------------------------------------
-- Table structure for table `operators`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `operators`;
CREATE TABLE `operators` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_type` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `operator_name` varchar(255) NOT NULL,
  `operator_down` tinyint(1) DEFAULT 0,
  `transcation_rules` varchar(255) DEFAULT 'range',
  `min_range` bigint(20) DEFAULT 1,
  `max_range` bigint(20) DEFAULT 100000,
  `amount_accepted` varchar(255) DEFAULT NULL,
  `recharge_api` bigint(20) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `operators_operator_code_unique` (`operator_code`),
  UNIQUE KEY `operators_operator_name_unique` (`operator_name`),
  KEY `operators_recharge_api_foreign` (`recharge_api`),
  CONSTRAINT `operators_recharge_api_foreign` FOREIGN KEY (`recharge_api`) REFERENCES `recharge_apis` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `operators` (`id`, `operator_type`, `operator_code`, `operator_name`, `operator_down`, `transcation_rules`, `min_range`, `max_range`, `amount_accepted`, `recharge_api`) VALUES
(1, 'Prepaid', 'RJ01', 'Reliance JIO', 0, 'range', 1, 100000, NULL, NULL),
(2, 'Prepaid', 'AT 01', 'Airtel', 0, 'range', 1, 100000, NULL, NULL),
(3, 'Prepaid', 'VI01', 'VI', 0, 'range', 1, 100000, NULL, NULL),
(4, 'Prepaid', 'BS01', 'BSNL', 0, 'range', 1, 100000, NULL, NULL),
(5, 'Prepaid', 'gp01', 'Google Play', 0, 'range', 1, 100000, NULL, 1);

-- --------------------------------------------------------
-- Table structure for table `commission_slabs`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `commission_slabs`;
CREATE TABLE `commission_slabs` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `operator_type` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `operator_name` varchar(255) NOT NULL,
  `commission` decimal(7,2) NOT NULL DEFAULT 0.00,
  `surcharge` decimal(7,2) NOT NULL DEFAULT 0.00,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `slab_master_id` int(10) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `commission_slabs_operator_id_foreign` (`operator_id`),
  KEY `commission_slabs_slab_master_id_foreign` (`slab_master_id`),
  CONSTRAINT `commission_slabs_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`) ON DELETE CASCADE,
  CONSTRAINT `commission_slabs_slab_master_id_foreign` FOREIGN KEY (`slab_master_id`) REFERENCES `slab_masters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `commission_slabs` (`id`, `operator_id`, `operator_type`, `operator_code`, `operator_name`, `commission`, `surcharge`, `created_at`, `updated_at`, `slab_master_id`) VALUES
(1, 1, 'Prepaid', 'RJ01', 'Reliance JIO', 0.00, 0.00, '2024-07-30 12:14:37', '0000-00-00 00:00:00', 1),
(2, 2, 'Prepaid', 'AT 01', 'Airtel', 0.00, 0.00, '2024-08-22 06:47:46', '0000-00-00 00:00:00', 1),
(3, 3, 'Prepaid', 'VI01', 'VI', 0.00, 0.00, '2024-08-22 06:48:09', '0000-00-00 00:00:00', 1),
(4, 4, 'Prepaid', 'BS01', 'BSNL', 0.00, 0.00, '2024-08-22 06:48:30', '0000-00-00 00:00:00', 1),
(5, 4, 'Prepaid', 'BS01', 'BSNL', 6.00, 0.50, '2024-08-22 06:49:26', '0000-00-00 00:00:00', 2),
(6, 2, 'Prepaid', 'AT 01', 'Airtel', 3.00, 0.00, '2024-08-22 06:49:12', '0000-00-00 00:00:00', 2),
(7, 3, 'Prepaid', 'VI01', 'VI', 4.20, 0.00, '2024-08-22 06:49:47', '0000-00-00 00:00:00', 2),
(8, 1, 'Prepaid', 'RJ01', 'Reliance JIO', 4.00, 0.00, '2024-08-22 06:49:35', '0000-00-00 00:00:00', 2),
(9, 5, 'Prepaid', 'gp01', 'Google Play', 0.00, 0.00, '2025-06-28 19:22:50', '0000-00-00 00:00:00', 2),
(10, 5, 'Prepaid', 'gp01', 'Google Play', 0.00, 0.00, '2025-06-28 19:22:50', '0000-00-00 00:00:00', 1);

-- --------------------------------------------------------
-- Table structure for table `fund_requests`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `fund_requests`;
CREATE TABLE `fund_requests` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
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
  `requested_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `admin_response_at` timestamp NULL DEFAULT NULL,
  `amount_to_transfer` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fund_requests_user_id_foreign` (`user_id`),
  KEY `fund_requests_bank_id_foreign` (`bank_id`),
  CONSTRAINT `fund_requests_bank_id_foreign` FOREIGN KEY (`bank_id`) REFERENCES `bank_masters` (`id`),
  CONSTRAINT `fund_requests_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `kycs`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `kycs`;
CREATE TABLE `kycs` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `aadhar_verified` tinyint(1) DEFAULT 0,
  `pan_verified` tinyint(1) DEFAULT 0,
  `gst_verified` tinyint(1) DEFAULT 0,
  `kyc_status` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `aadhar` mediumblob DEFAULT NULL,
  `pan` mediumblob DEFAULT NULL,
  `gst` mediumblob DEFAULT NULL,
  `aadhar_type` varchar(255) DEFAULT NULL,
  `pan_type` varchar(255) DEFAULT NULL,
  `gst_type` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `kycs_user_id_foreign` (`user_id`),
  CONSTRAINT `kycs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `kycs` (`id`, `aadhar_verified`, `pan_verified`, `gst_verified`, `kyc_status`, `created_at`, `updated_at`, `user_id`, `aadhar`, `pan`, `gst`, `aadhar_type`, `pan_type`, `gst_type`) VALUES
(1, 0, 0, 0, NULL, '2024-07-30 12:15:10', '2024-07-31 01:29:51', 1, NULL, NULL, NULL, NULL, NULL, NULL),
(2, 0, 0, 0, NULL, '2024-08-22 07:19:20', '2024-08-22 07:19:20', 2, NULL, NULL, NULL, NULL, NULL, NULL),
(3, 0, 0, 0, NULL, '2025-07-03 20:37:00', '2025-07-03 20:37:00', 3, NULL, NULL, NULL, NULL, NULL, NULL),
(4, 0, 0, 0, NULL, '2025-07-03 20:40:11', '2025-07-03 20:40:11', 4, NULL, NULL, NULL, NULL, NULL, NULL);

-- --------------------------------------------------------
-- Table structure for table `locks`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `locks`;
CREATE TABLE `locks` (
  `key` varchar(255) NOT NULL,
  `owner` varchar(255) NOT NULL,
  `expiration` bigint(20) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `rate_limits`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `rate_limits`;
CREATE TABLE `rate_limits` (
  `key` varchar(255) NOT NULL,
  `points` int(9) NOT NULL DEFAULT 0,
  `expire` bigint(20) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `wallets`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `wallets`;
CREATE TABLE `wallets` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `balance` decimal(12,2) NOT NULL DEFAULT 0.00,
  `capping` decimal(12,2) NOT NULL DEFAULT 0.00,
  `last_transcation` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `wallets_user_id_foreign` (`user_id`),
  CONSTRAINT `wallets_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `wallets` (`id`, `balance`, `capping`, `last_transcation`, `user_id`) VALUES
(1, 0.00, 0.00, '2024-07-31 01:29:50', 1),
(2, 0.00, 0.00, '2024-08-22 07:19:20', 2),
(3, 100000.00, 0.00, '2025-07-04 03:41:03', 3),
(4, 0.00, 0.00, '2025-07-03 20:40:11', 4);

-- --------------------------------------------------------
-- Table structure for table `recharges`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `recharges`;
CREATE TABLE `recharges` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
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
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `amount` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `recharges_response_id_unique` (`response_id`),
  KEY `recharges_user_id_foreign` (`user_id`),
  KEY `recharges_operator_id_foreign` (`operator_id`),
  KEY `recharges_response_id_index` (`response_id`),
  KEY `recharges_api_id_foreign` (`api_id`),
  CONSTRAINT `recharges_api_id_foreign` FOREIGN KEY (`api_id`) REFERENCES `recharge_apis` (`id`),
  CONSTRAINT `recharges_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`),
  CONSTRAINT `recharges_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `recharges` (`id`, `user_id`, `outlet_name`, `mobile_number`, `operator_id`, `operator_name`, `request_id`, `live_id`, `vendor_id`, `response_id`, `status`, `opening_bal`, `debited_amount`, `commission`, `closing_bal`, `responses`, `api_id`, `request_mode`, `response_time`, `message`, `api_request_number`, `created_at`, `updated_at`, `amount`) VALUES
(1, 3, 'nothing', '7030999991', 5, 'Google Play', 'P686735545562F', NULL, NULL, 'RecBy5254782$01tro1sx', 'Failed', 100000.00, 0.00, 0.00, 100000.00, '{\n                url: https://www.rechargequeen.in/apiservice.asmx/Recharge?apiToken=5b7437a2f6ad4a0ba400473aba5fefac&mn=7030999991&op=&amt=10&reqid=1&field1=&field2=,\n                response: \"<?xml version=\\\"1.0\\\" encoding=\\\"utf-8\\\"?>\\r\\n<Result xmlns:xsd=\\\"http://www.w3.org/2001/XMLSchema\\\" xmlns:xsi=\\\"http://www.w3.org/2001/XMLSchema-instance\\\" xmlns=\\\"http://tempuri.org/\\\">\\r\\n  <reqid>1</reqid>\\r\\n  <status>FAILED</status>\\r\\n  <remark>Invalid opcode!</remark>\\r\\n  <mn>7030999991</mn>\\r\\n  <field1 />\\r\\n  <ec>1008</ec>\\r\\n  <apirefid />\\r\\n  <amt>10</amt>\\r\\n  <wallettype>main</wallettype>\\r\\n</Result>\",\n                time: 1.0052912849783897 seconds,\n                msg: Recharge Accepted\n            }', 1, 'api', '1.1531964630484581 seconds', 'Recharge Accepted', 1, '2025-07-04 01:58:45', '2025-07-04 01:58:45', 10),
(2, 3, 'nothing', '7030999991', 5, 'Google Play', 'P6867358FAAD78', NULL, NULL, 'RecBy5254783$tydlgasx', 'Failed', 100000.00, 0.00, 0.00, 100000.00, '{\n                url: https://www.rechargequeen.in/apiservice.asmx/Recharge?apiToken=5b7437a2f6ad4a0ba400473aba5fefac&mn=7030999991&op=PLAY&amt=10&reqid=2&field1=&field2=,\n                response: \"<?xml version=\\\"1.0\\\" encoding=\\\"utf-8\\\"?>\\r\\n<Result xmlns:xsd=\\\"http://www.w3.org/2001/XMLSchema\\\" xmlns:xsi=\\\"http://www.w3.org/2001/XMLSchema-instance\\\" xmlns=\\\"http://tempuri.org/\\\">\\r\\n  <reqid>2</reqid>\\r\\n  <status>FAILED</status>\\r\\n  <remark>Please update your KYC.</remark>\\r\\n  <balance>100.0000</balance>\\r\\n  <mn>7030999991</mn>\\r\\n  <field1 />\\r\\n  <ec>1011</ec>\\r\\n  <apirefid />\\r\\n  <amt>10</amt>\\r\\n  <wallettype>main</wallettype>\\r\\n</Result>\",\n                time: 0.486753839969635 seconds,\n                msg: Recharge Accepted\n            }', 1, 'api', '0.5253226029872894 seconds', 'Recharge Accepted', 1, '2025-07-04 01:59:44', '2025-07-04 01:59:44', 10),
(3, 3, 'nothing', '7030999991', 5, 'Google Play', 'P68674D4A2FA6D', NULL, NULL, 'RecBy5254801$pi8205sx', 'Failed', 100000.00, 0.00, 0.00, 100000.00, '{\n                url: https://www.rechargequeen.in/apiservice.asmx/Recharge?apiToken=5b7437a2f6ad4a0ba400473aba5fefac&mn=7030999991&op=PLAY&amt=10&reqid=3&field1=&field2=,\n                response: \"<?xml version=\\\"1.0\\\" encoding=\\\"utf-8\\\"?>\\r\\n<Result xmlns:xsd=\\\"http://www.w3.org/2001/XMLSchema\\\" xmlns:xsi=\\\"http://www.w3.org/2001/XMLSchema-instance\\\" xmlns=\\\"http://tempuri.org/\\\">\\r\\n  <reqid>3</reqid>\\r\\n  <status>SUCCESS</status>\\r\\n  <remark>Recharge Success.</remark>\\r\\n  <balance>90.2500</balance>\\r\\n  <mn>7030999991</mn>\\r\\n  <field1>75V0WNFSXC40B9WG</field1>\\r\\n  <ec>1000</ec>\\r\\n  <apirefid>4662971539172849278</apirefid>\\r\\n  <amt>10</amt>\\r\\n  <field2 />\\r\\n  <field3 />\\r\\n  <field4 />\\r\\n  <wallettype>main</wallettype>\\r\\n</Result>\",\n                time: 4.851926593005657 seconds,\n                msg: Recharge Accepted\n            }', 1, 'api', '4.913675029039383 seconds', 'Recharge Accepted', 1, '2025-07-04 03:41:03', '2025-07-04 03:41:03', 10);

-- --------------------------------------------------------
-- Table structure for table `recharge_api_operators`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `recharge_api_operators`;
CREATE TABLE `recharge_api_operators` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `operator_name` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `transcation_rules` varchar(255) DEFAULT 'range',
  `min_range` bigint(20) DEFAULT 1,
  `max_range` bigint(20) DEFAULT 100000,
  `amount_accepted` varchar(255) DEFAULT NULL,
  `recharge_api` bigint(20) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `recharge_api_operators_operator_id_foreign` (`operator_id`),
  KEY `recharge_api_operators_recharge_api_foreign` (`recharge_api`),
  CONSTRAINT `recharge_api_operators_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`),
  CONSTRAINT `recharge_api_operators_recharge_api_foreign` FOREIGN KEY (`recharge_api`) REFERENCES `recharge_apis` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `recharge_api_operators` (`id`, `operator_id`, `operator_name`, `operator_code`, `transcation_rules`, `min_range`, `max_range`, `amount_accepted`, `recharge_api`) VALUES
(1, 4, 'BSNL', '', 'range', 1, 100000, NULL, 1),
(2, 5, 'Google Play', 'PLAY', 'range', 1, 100000, NULL, 1),
(3, 3, 'VI', '', 'range', 1, 100000, NULL, 1),
(4, 2, 'Airtel', '', 'range', 1, 100000, NULL, 1),
(5, 1, 'Reliance JIO', '', 'range', 1, 100000, NULL, 1);

-- --------------------------------------------------------
-- Table structure for table `sms_apis`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `sms_apis`;
CREATE TABLE `sms_apis` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `api_url` text NOT NULL,
  `transcation_types` varchar(255) NOT NULL,
  `api_method` varchar(255) NOT NULL,
  `response_key` varchar(255) NOT NULL,
  `success_codes` varchar(255) NOT NULL,
  `failed_codes` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `sms_logs`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `sms_logs`;
CREATE TABLE `sms_logs` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `transcation_types` varchar(255) NOT NULL,
  `sms_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `msg_status` varchar(255) NOT NULL,
  `res_id` varchar(255) NOT NULL,
  `sms` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `sms_logs_sms_api_id_foreign` (`sms_api_id`),
  CONSTRAINT `sms_logs_sms_api_id_foreign` FOREIGN KEY (`sms_api_id`) REFERENCES `sms_apis` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `sms_logs` (`id`, `transcation_types`, `sms_api_id`, `msg_status`, `res_id`, `sms`, `created_at`) VALUES
(1, 'General', NULL, 'Failed', '1h587q', 'Dear Admin, Welcome in recharge byte. Your number is 8303565574, password is 7ZWXEUp9 and pin is 988656. You can login in -- https://rechargebyte.in/', '2024-07-31 01:29:55'),
(2, 'General', NULL, 'Failed', '0ae8ka', 'Dear demo user 1, Welcome in recharge byte. Your number is 1111111112, password is WMwjhkQc and pin is 102629. You can login in -- https://rechargebyte.in/', '2024-08-22 07:19:20'),
(3, 'General', NULL, 'Failed', 'qb4x6q', 'Dear BPFM 1, Welcome in recharge byte. Your number is 1122334455, password is VGeJavHK and pin is 538902. You can login in -- https://rechargebyte.in/', '2025-07-03 20:37:00'),
(4, 'General', NULL, 'Failed', 'ovbt79', 'Dear User BPFM 1, your current wallet balance is 100000', '2025-07-03 20:38:34'),
(5, 'General', NULL, 'Failed', 'vs1t8l', 'Dear BPFM 2, Welcome in recharge byte. Your number is 3545798756, password is 3FgBduUJ and pin is 653583. You can login in -- https://rechargebyte.in/', '2025-07-03 20:40:11');

-- --------------------------------------------------------
-- Table structure for table `user_api_switches`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `user_api_switches`;
CREATE TABLE `user_api_switches` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `transcation_rules` varchar(255) DEFAULT 'range',
  `user_api_switch_choices` varchar(255) DEFAULT 'unassign',
  `min_range` bigint(20) DEFAULT 1,
  `max_range` bigint(20) DEFAULT 100000,
  `amount_accepted` varchar(255) DEFAULT NULL,
  `recharge_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `user_api_switches_recharge_api_id_foreign` (`recharge_api_id`),
  KEY `user_api_switches_user_id_foreign` (`user_id`),
  CONSTRAINT `user_api_switches_recharge_api_id_foreign` FOREIGN KEY (`recharge_api_id`) REFERENCES `recharge_apis` (`id`) ON DELETE SET NULL,
  CONSTRAINT `user_api_switches_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `user_api_switches` (`id`, `transcation_rules`, `user_api_switch_choices`, `min_range`, `max_range`, `amount_accepted`, `recharge_api_id`, `user_id`) VALUES
(1, 'range', 'unassign', 1, 100000, NULL, NULL, 1),
(2, 'range', 'unassign', 1, 100000, NULL, NULL, 2),
(3, 'range', 'unassign', 1, 100000, NULL, NULL, 3),
(4, 'range', 'unassign', 1, 100000, NULL, NULL, 4);

-- --------------------------------------------------------
-- Table structure for table `user_api_switch_groups`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `user_api_switch_groups`;
CREATE TABLE `user_api_switch_groups` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_api_switch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `recharge_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `operator_blocked` tinyint(1) DEFAULT 0,
  `priority_number` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `user_api_switch_groups_user_api_switch_id_foreign` (`user_api_switch_id`),
  KEY `user_api_switch_groups_operator_id_foreign` (`operator_id`),
  KEY `user_api_switch_groups_recharge_api_id_foreign` (`recharge_api_id`),
  CONSTRAINT `user_api_switch_groups_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_api_switch_groups_recharge_api_id_foreign` FOREIGN KEY (`recharge_api_id`) REFERENCES `recharge_apis` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_api_switch_groups_user_api_switch_id_foreign` FOREIGN KEY (`user_api_switch_id`) REFERENCES `user_api_switches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `user_banks`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `user_banks`;
CREATE TABLE `user_banks` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `bank_id` int(10) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_banks_user_id_bank_id_unique` (`user_id`,`bank_id`),
  KEY `user_banks_bank_id_foreign` (`bank_id`),
  CONSTRAINT `user_banks_bank_id_foreign` FOREIGN KEY (`bank_id`) REFERENCES `bank_masters` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_banks_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `wallet_transfers`
-- --------------------------------------------------------

DROP TABLE IF EXISTS `wallet_transfers`;
CREATE TABLE `wallet_transfers` (
  `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `wallet_id` bigint(20) UNSIGNED DEFAULT NULL,
  `amount` varchar(50) NOT NULL,
  `closing_amount` varchar(50) NOT NULL,
  `transcation_type` varchar(50) NOT NULL,
  `transcation_status` varchar(50) DEFAULT NULL,
  `transcation_initiator` varchar(50) NOT NULL,
  `utr` varchar(100) DEFAULT NULL,
  `remark` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  PRIMARY KEY (`id`),
  KEY `wallet_transfers_wallet_id_index` (`wallet_id`),
  CONSTRAINT `wallet_transfers_wallet_id_foreign` FOREIGN KEY (`wallet_id`) REFERENCES `wallets` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `wallet_transfers` (`id`, `wallet_id`, `amount`, `closing_amount`, `transcation_type`, `transcation_status`, `transcation_initiator`, `utr`, `remark`, `created_at`, `updated_at`) VALUES
(1, 3, '100000', '100000', 'add', 'Success', 'Direct transfer', NULL, NULL, '2025-07-03 20:38:34', '2025-07-03 20:38:34');

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;