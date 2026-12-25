-- Keep the original date of a recharge
--
-- recharges.created_at was defined with ON UPDATE current_timestamp(), so MySQL changed it to
-- "now" on every update (vendor reply, refund, admin change). Day books and reports use this
-- date, so a recharge could move to another day.
--
-- Run this ONCE. It changes only the column rule, not any saved date. Safe to run again.

ALTER TABLE `recharges`
  MODIFY `created_at` timestamp NOT NULL DEFAULT current_timestamp();

-- OPTIONAL: put back dates that already moved. recharge_request_ids has the time each request
-- arrived. Older recharges, from before that table existed, have no record and stay as they are.
-- Run the ALTER above first, then look at the list, then run the UPDATE if the list is right.
--
-- SELECT r.id, r.created_at AS date_now, x.created_at AS original_date
-- FROM recharges r JOIN recharge_request_ids x ON x.recharge_id = r.id
-- WHERE ABS(TIMESTAMPDIFF(SECOND, r.created_at, x.created_at)) > 5;
--
-- UPDATE recharges r JOIN recharge_request_ids x ON x.recharge_id = r.id
-- SET r.created_at = x.created_at
-- WHERE ABS(TIMESTAMPDIFF(SECOND, r.created_at, x.created_at)) > 5;
