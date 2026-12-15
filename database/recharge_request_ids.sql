-- [FIX #4] Duplicate reqId protection for GET /recharge-request
--
-- Run this ONCE on the database BEFORE deploying the new api_recharges_controller.js.
-- Without this table every /recharge-request call will fail with "Something went wrong 5".
--
-- One row per (user, reqId). The UNIQUE key is what stops the same reqId from being
-- charged twice, even when two identical requests arrive at the same moment.
-- Existing recharges are NOT touched, and nothing is added to the recharges table.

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
