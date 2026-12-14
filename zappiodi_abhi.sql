-- phpMyAdmin SQL Dump
-- version 5.2.2
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: May 24, 2026 at 02:52 AM
-- Server version: 11.4.10-MariaDB-cll-lve-log
-- PHP Version: 8.4.21

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `zappiodi_abhi`
--

-- --------------------------------------------------------

--
-- Table structure for table `admins`
--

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

--
-- Dumping data for table `admins`
--

INSERT INTO `admins` (`id`, `phone`, `customer_care_number`, `gst`, `address`, `email`, `company_name`, `pincode`) VALUES
(1, NULL, NULL, NULL, NULL, NULL, 'Zappio Digital Pvt. Ltd.', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `adonis_schema`
--

CREATE TABLE `adonis_schema` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL,
  `migration_time` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `adonis_schema`
--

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

--
-- Table structure for table `adonis_schema_versions`
--

CREATE TABLE `adonis_schema_versions` (
  `version` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `adonis_schema_versions`
--

INSERT INTO `adonis_schema_versions` (`version`) VALUES
(2);

-- --------------------------------------------------------

--
-- Table structure for table `auth_access_tokens`
--

CREATE TABLE `auth_access_tokens` (
  `id` int(10) UNSIGNED NOT NULL,
  `tokenable_id` bigint(20) UNSIGNED NOT NULL,
  `type` varchar(255) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `hash` varchar(255) NOT NULL,
  `abilities` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `auth_access_tokens`
--

-- --------------------------------------------------------

--
-- Table structure for table `bank_masters`
--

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
  `imps` tinyint(1) DEFAULT 1,
  `neft` tinyint(1) DEFAULT 0,
  `rtgs` tinyint(1) DEFAULT 0,
  `cdm` tinyint(1) DEFAULT 0,
  `third_party_transfer` tinyint(1) DEFAULT 0,
  `cash_deposit` tinyint(1) DEFAULT 0,
  `remark` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `commission_slabs`
--

CREATE TABLE `commission_slabs` (
  `id` int(10) UNSIGNED NOT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `operator_type` varchar(255) NOT NULL,
  `operator_code` varchar(255) NOT NULL,
  `operator_name` varchar(255) NOT NULL,
  `commission` decimal(7,2) NOT NULL DEFAULT 0.00,
  `surcharge` decimal(7,2) NOT NULL DEFAULT 0.00,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `slab_master_id` int(10) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `commission_slabs`
--

INSERT INTO `commission_slabs` (`id`, `operator_id`, `operator_type`, `operator_code`, `operator_name`, `commission`, `surcharge`, `created_at`, `updated_at`, `slab_master_id`) VALUES
(1, 1, 'Prepaid', 'RJ01', 'Reliance JIO', 0.00, 0.00, '2024-07-30 12:14:37', '0000-00-00 00:00:00', 1),
(2, 2, 'Prepaid', 'AT01', 'Airtel', 3.00, 0.00, '2026-04-17 15:11:21', '0000-00-00 00:00:00', 1),
(3, 3, 'Prepaid', 'VI01', 'VI', 0.00, 0.00, '2024-08-22 06:48:09', '0000-00-00 00:00:00', 1),
(4, 4, 'Prepaid', 'BS01', 'BSNL', 0.00, 0.00, '2024-08-22 06:48:30', '0000-00-00 00:00:00', 1),
(5, 4, 'Prepaid', 'BS01', 'BSNL', 6.00, 0.50, '2024-08-22 06:49:26', '0000-00-00 00:00:00', 2),
(6, 2, 'Prepaid', 'AT01', 'Airtel', 2.00, 0.00, '2026-04-17 15:18:24', '0000-00-00 00:00:00', 2),
(7, 3, 'Prepaid', 'VI01', 'VI', 4.20, 0.00, '2024-08-22 06:49:47', '0000-00-00 00:00:00', 2),
(8, 1, 'Prepaid', 'RJ01', 'Reliance JIO', 4.00, 0.00, '2024-08-22 06:49:35', '0000-00-00 00:00:00', 2),
(9, 5, 'Prepaid', 'gp01', 'Google Play', 0.00, 0.00, '2025-06-28 19:22:50', '0000-00-00 00:00:00', 2),
(10, 5, 'Prepaid', 'gp01', 'Google Play', 0.00, 0.00, '2025-06-28 19:22:50', '0000-00-00 00:00:00', 1);

-- --------------------------------------------------------

--
-- Table structure for table `fund_requests`
--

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
  `requested_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `admin_response_at` timestamp NULL DEFAULT NULL,
  `amount_to_transfer` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `kycs`
--

CREATE TABLE `kycs` (
  `id` bigint(20) UNSIGNED NOT NULL,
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
  `gst_type` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `kycs`
--

-- --------------------------------------------------------

--
-- Table structure for table `locks`
--

CREATE TABLE `locks` (
  `key` varchar(255) NOT NULL,
  `owner` varchar(255) NOT NULL,
  `expiration` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `operators`
--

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

--
-- Dumping data for table `operators`
--

INSERT INTO `operators` (`id`, `operator_type`, `operator_code`, `operator_name`, `operator_down`, `transcation_rules`, `min_range`, `max_range`, `amount_accepted`, `recharge_api`) VALUES
(1, 'Prepaid', 'RJ01', 'Reliance JIO', 0, 'range', 1, 100000, NULL, NULL),
(2, 'Prepaid', 'AT01', 'Airtel', 0, 'range', 1, 100000, NULL, NULL),
(3, 'Prepaid', 'VI01', 'VI', 0, 'range', 1, 100000, NULL, NULL),
(4, 'Prepaid', 'BS01', 'BSNL', 0, 'range', 1, 100000, NULL, NULL),
(5, 'Prepaid', 'gp01', 'Google Play', 0, 'range', 1, 100000, NULL, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `rate_limits`
--

CREATE TABLE `rate_limits` (
  `key` varchar(255) NOT NULL,
  `points` int(9) NOT NULL DEFAULT 0,
  `expire` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `recharges`
--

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
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `amount` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `recharges`
--

-- --------------------------------------------------------

--
-- Table structure for table `recharge_apis`
--

CREATE TABLE `recharge_apis` (
  `id` bigint(20) UNSIGNED NOT NULL,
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
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `recharge_api_operators`
--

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

-- --------------------------------------------------------

--
-- Table structure for table `slab_masters`
--

CREATE TABLE `slab_masters` (
  `id` int(10) UNSIGNED NOT NULL,
  `package_name` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `slab_masters`
--

INSERT INTO `slab_masters` (`id`, `package_name`, `created_at`, `updated_at`) VALUES
(1, 'package 01', '2024-07-31 01:29:18', '2024-07-31 01:29:18'),
(2, 'demo package', '2024-08-22 06:48:58', '2024-08-22 06:48:58');

-- --------------------------------------------------------

--
-- Table structure for table `sms_apis`
--

CREATE TABLE `sms_apis` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `api_url` text NOT NULL,
  `transcation_types` varchar(255) NOT NULL,
  `api_method` varchar(255) NOT NULL,
  `response_key` varchar(255) NOT NULL,
  `success_codes` varchar(255) NOT NULL,
  `failed_codes` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sms_logs`
--

CREATE TABLE `sms_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `transcation_types` varchar(255) NOT NULL,
  `sms_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `msg_status` varchar(255) NOT NULL,
  `res_id` varchar(255) NOT NULL,
  `sms` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `sms_logs`
--



-- --------------------------------------------------------

--
-- Table structure for table `users`
--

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
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00',
  `slab_id` int(10) UNSIGNED DEFAULT NULL,
  `callback_url` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `name`, `phone`, `email`, `pincode`, `outlet`, `gstnumber`, `role`, `kyc_status`, `password`, `pin`, `ip`, `api_token`, `is_Active`, `created_at`, `updated_at`, `slab_id`, `callback_url`) VALUES
(1, 'Admin', '7030999991', 'admin@topza.in', '208021', 'admin outlet', NULL, 'Admin', 'not verified', 'Ag$708060', '000000', '103.149.68.79', NULL, 1, '2025-06-28 19:19:37', '2024-07-31 01:29:49', 1, NULL);


-- --------------------------------------------------------

--
-- Table structure for table `user_api_switches`
--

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

--
-- Dumping data for table `user_api_switches`
--

-- --------------------------------------------------------

--
-- Table structure for table `user_api_switch_groups`
--

CREATE TABLE `user_api_switch_groups` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_api_switch_id` bigint(20) UNSIGNED DEFAULT NULL,
  `operator_id` int(10) UNSIGNED DEFAULT NULL,
  `recharge_api_id` bigint(20) UNSIGNED DEFAULT NULL,
  `operator_blocked` tinyint(1) DEFAULT 0,
  `priority_number` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_banks`
--

CREATE TABLE `user_banks` (
  `id` int(10) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `bank_id` int(10) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `wallets`
--

CREATE TABLE `wallets` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `balance` decimal(12,2) NOT NULL DEFAULT 0.00,
  `capping` decimal(12,2) NOT NULL DEFAULT 0.00,
  `last_transcation` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `user_id` bigint(20) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `wallets`
--

INSERT INTO `wallets` (`id`, `balance`, `capping`, `last_transcation`, `user_id`) VALUES
(1, 0.00, 0.00, '2024-07-31 01:29:50', 1);

-- --------------------------------------------------------

--
-- Table structure for table `wallet_transfers`
--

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
  `updated_at` timestamp NOT NULL DEFAULT '0000-00-00 00:00:00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `wallet_transfers`
--

--
-- Indexes for dumped tables
--

--
-- Indexes for table `admins`
--
ALTER TABLE `admins`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `adonis_schema`
--
ALTER TABLE `adonis_schema`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `adonis_schema_versions`
--
ALTER TABLE `adonis_schema_versions`
  ADD PRIMARY KEY (`version`);

--
-- Indexes for table `auth_access_tokens`
--
ALTER TABLE `auth_access_tokens`
  ADD PRIMARY KEY (`id`),
  ADD KEY `auth_access_tokens_tokenable_id_foreign` (`tokenable_id`);

--
-- Indexes for table `bank_masters`
--
ALTER TABLE `bank_masters`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `bank_masters_account_number_unique` (`account_number`);

--
-- Indexes for table `commission_slabs`
--
ALTER TABLE `commission_slabs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `commission_slabs_operator_id_foreign` (`operator_id`),
  ADD KEY `commission_slabs_slab_master_id_foreign` (`slab_master_id`);

--
-- Indexes for table `fund_requests`
--
ALTER TABLE `fund_requests`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fund_requests_user_id_foreign` (`user_id`),
  ADD KEY `fund_requests_bank_id_foreign` (`bank_id`);

--
-- Indexes for table `kycs`
--
ALTER TABLE `kycs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `kycs_user_id_foreign` (`user_id`);

--
-- Indexes for table `locks`
--
ALTER TABLE `locks`
  ADD PRIMARY KEY (`key`);

--
-- Indexes for table `operators`
--
ALTER TABLE `operators`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `operators_operator_code_unique` (`operator_code`),
  ADD UNIQUE KEY `operators_operator_name_unique` (`operator_name`),
  ADD KEY `operators_recharge_api_foreign` (`recharge_api`);

--
-- Indexes for table `rate_limits`
--
ALTER TABLE `rate_limits`
  ADD PRIMARY KEY (`key`);

--
-- Indexes for table `recharges`
--
ALTER TABLE `recharges`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `recharges_response_id_unique` (`response_id`),
  ADD KEY `recharges_user_id_foreign` (`user_id`),
  ADD KEY `recharges_operator_id_foreign` (`operator_id`),
  ADD KEY `recharges_response_id_index` (`response_id`),
  ADD KEY `recharges_api_id_foreign` (`api_id`);

--
-- Indexes for table `recharge_apis`
--
ALTER TABLE `recharge_apis`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `recharge_api_operators`
--
ALTER TABLE `recharge_api_operators`
  ADD PRIMARY KEY (`id`),
  ADD KEY `recharge_api_operators_operator_id_foreign` (`operator_id`),
  ADD KEY `recharge_api_operators_recharge_api_foreign` (`recharge_api`);

--
-- Indexes for table `slab_masters`
--
ALTER TABLE `slab_masters`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `sms_apis`
--
ALTER TABLE `sms_apis`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `sms_logs`
--
ALTER TABLE `sms_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `sms_logs_sms_api_id_foreign` (`sms_api_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `users_phone_unique` (`phone`),
  ADD UNIQUE KEY `users_email_unique` (`email`),
  ADD UNIQUE KEY `users_gstnumber_unique` (`gstnumber`),
  ADD KEY `users_phone_index` (`phone`),
  ADD KEY `users_slab_id_foreign` (`slab_id`);

--
-- Indexes for table `user_api_switches`
--
ALTER TABLE `user_api_switches`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_api_switches_recharge_api_id_foreign` (`recharge_api_id`),
  ADD KEY `user_api_switches_user_id_foreign` (`user_id`);

--
-- Indexes for table `user_api_switch_groups`
--
ALTER TABLE `user_api_switch_groups`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_api_switch_groups_user_api_switch_id_foreign` (`user_api_switch_id`),
  ADD KEY `user_api_switch_groups_operator_id_foreign` (`operator_id`),
  ADD KEY `user_api_switch_groups_recharge_api_id_foreign` (`recharge_api_id`);

--
-- Indexes for table `user_banks`
--
ALTER TABLE `user_banks`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_banks_user_id_bank_id_unique` (`user_id`,`bank_id`),
  ADD KEY `user_banks_bank_id_foreign` (`bank_id`);

--
-- Indexes for table `wallets`
--
ALTER TABLE `wallets`
  ADD PRIMARY KEY (`id`),
  ADD KEY `wallets_user_id_foreign` (`user_id`);

--
-- Indexes for table `wallet_transfers`
--
ALTER TABLE `wallet_transfers`
  ADD PRIMARY KEY (`id`),
  ADD KEY `wallet_transfers_wallet_id_index` (`wallet_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `admins`
--
ALTER TABLE `admins`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `adonis_schema`
--
ALTER TABLE `adonis_schema`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=33;

--
-- AUTO_INCREMENT for table `auth_access_tokens`
--
ALTER TABLE `auth_access_tokens`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `bank_masters`
--
ALTER TABLE `bank_masters`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `commission_slabs`
--
ALTER TABLE `commission_slabs`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `fund_requests`
--
ALTER TABLE `fund_requests`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `kycs`
--
ALTER TABLE `kycs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `operators`
--
ALTER TABLE `operators`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `recharges`
--
ALTER TABLE `recharges`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=118;

--
-- AUTO_INCREMENT for table `recharge_apis`
--
ALTER TABLE `recharge_apis`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `recharge_api_operators`
--
ALTER TABLE `recharge_api_operators`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `slab_masters`
--
ALTER TABLE `slab_masters`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `sms_apis`
--
ALTER TABLE `sms_apis`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sms_logs`
--
ALTER TABLE `sms_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=17;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `user_api_switches`
--
ALTER TABLE `user_api_switches`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `user_api_switch_groups`
--
ALTER TABLE `user_api_switch_groups`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_banks`
--
ALTER TABLE `user_banks`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `wallets`
--
ALTER TABLE `wallets`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `wallet_transfers`
--
ALTER TABLE `wallet_transfers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `auth_access_tokens`
--
ALTER TABLE `auth_access_tokens`
  ADD CONSTRAINT `auth_access_tokens_tokenable_id_foreign` FOREIGN KEY (`tokenable_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `commission_slabs`
--
ALTER TABLE `commission_slabs`
  ADD CONSTRAINT `commission_slabs_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `commission_slabs_slab_master_id_foreign` FOREIGN KEY (`slab_master_id`) REFERENCES `slab_masters` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `fund_requests`
--
ALTER TABLE `fund_requests`
  ADD CONSTRAINT `fund_requests_bank_id_foreign` FOREIGN KEY (`bank_id`) REFERENCES `bank_masters` (`id`),
  ADD CONSTRAINT `fund_requests_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `kycs`
--
ALTER TABLE `kycs`
  ADD CONSTRAINT `kycs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `operators`
--
ALTER TABLE `operators`
  ADD CONSTRAINT `operators_recharge_api_foreign` FOREIGN KEY (`recharge_api`) REFERENCES `recharge_apis` (`id`);

--
-- Constraints for table `recharges`
--
ALTER TABLE `recharges`
  ADD CONSTRAINT `recharges_api_id_foreign` FOREIGN KEY (`api_id`) REFERENCES `recharge_apis` (`id`),
  ADD CONSTRAINT `recharges_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`),
  ADD CONSTRAINT `recharges_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `recharge_api_operators`
--
ALTER TABLE `recharge_api_operators`
  ADD CONSTRAINT `recharge_api_operators_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`),
  ADD CONSTRAINT `recharge_api_operators_recharge_api_foreign` FOREIGN KEY (`recharge_api`) REFERENCES `recharge_apis` (`id`);

--
-- Constraints for table `sms_logs`
--
ALTER TABLE `sms_logs`
  ADD CONSTRAINT `sms_logs_sms_api_id_foreign` FOREIGN KEY (`sms_api_id`) REFERENCES `sms_apis` (`id`);

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `users_slab_id_foreign` FOREIGN KEY (`slab_id`) REFERENCES `slab_masters` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `user_api_switches`
--
ALTER TABLE `user_api_switches`
  ADD CONSTRAINT `user_api_switches_recharge_api_id_foreign` FOREIGN KEY (`recharge_api_id`) REFERENCES `recharge_apis` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `user_api_switches_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `user_api_switch_groups`
--
ALTER TABLE `user_api_switch_groups`
  ADD CONSTRAINT `user_api_switch_groups_operator_id_foreign` FOREIGN KEY (`operator_id`) REFERENCES `operators` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_api_switch_groups_recharge_api_id_foreign` FOREIGN KEY (`recharge_api_id`) REFERENCES `recharge_apis` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_api_switch_groups_user_api_switch_id_foreign` FOREIGN KEY (`user_api_switch_id`) REFERENCES `user_api_switches` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `user_banks`
--
ALTER TABLE `user_banks`
  ADD CONSTRAINT `user_banks_bank_id_foreign` FOREIGN KEY (`bank_id`) REFERENCES `bank_masters` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `user_banks_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `wallets`
--
ALTER TABLE `wallets`
  ADD CONSTRAINT `wallets_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `wallet_transfers`
--
ALTER TABLE `wallet_transfers`
  ADD CONSTRAINT `wallet_transfers_wallet_id_foreign` FOREIGN KEY (`wallet_id`) REFERENCES `wallets` (`id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
