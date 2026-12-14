/**
 * Force Indian Standard Time (IST, UTC+05:30) for the whole Node process.
 *
 * This file must be the FIRST import in bin/server.js and bin/console.js so
 * it runs before anything else reads the clock.
 *
 * Effects:
 *  - `new Date().toLocaleString()` etc. (used in the Edge templates) render IST.
 *  - Luxon `DateTime.now()` / `DateTime.local()` (used by Lucid autoCreate /
 *    autoUpdate timestamps) are created in IST.
 *
 * The database session is forced to the same offset in config/database.js,
 * so Node and MariaDB always agree on what a stored timestamp means.
 */
import { Settings } from 'luxon';

export const APP_TIMEZONE = 'Asia/Kolkata';
export const APP_TIMEZONE_OFFSET = '+05:30';

process.env.TZ = APP_TIMEZONE;
Settings.defaultZone = APP_TIMEZONE;
