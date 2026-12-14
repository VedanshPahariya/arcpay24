import { DateTime } from 'luxon';

/**
 * Single source of truth for report / dashboard date windows.
 *
 * All windows are in Indian Standard Time (Asia/Kolkata) and are HALF-OPEN:
 *     column >= start  AND  column < end
 * so nothing is lost between 23:59:59 and midnight, and no row is counted
 * in two days.
 *
 * start/end are returned as 'yyyy-MM-dd HH:mm:ss' IST wall-clock strings.
 * The DB session is forced to '+05:30' (config/database.js), so MariaDB
 * reads these strings as IST.
 */
export const REPORT_ZONE = 'Asia/Kolkata';
const SQL_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Parse a strict 'yyyy-MM-dd' string as an IST calendar day, or null. */
const parseDay = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
        return null;
    }
    const day = DateTime.fromISO(value.trim(), { zone: REPORT_ZONE });
    return day.isValid ? day.startOf('day') : null;
};

const toWindow = (startDay, endDayInclusive) => ({
    start: startDay.toFormat(SQL_FORMAT),
    end: endDayInclusive.plus({ days: 1 }).startOf('day').toFormat(SQL_FORMAT),
});

/**
 * IST window covering the calendar days `from` .. `to` (both inclusive).
 * Returns null when a date is malformed or `to` is before `from`.
 */
export const istDayRange = (from, to = from) => {
    const startDay = parseDay(from);
    const endDay = parseDay(to);
    if (!startDay || !endDay || endDay < startDay) {
        return null;
    }
    return toWindow(startDay, endDay);
};

/** IST window for today (00:00 today → 00:00 tomorrow). */
export const istToday = () => {
    const today = DateTime.now().setZone(REPORT_ZONE).startOf('day');
    return toWindow(today, today);
};

/** IST window for the last `days` days INCLUDING today (default 7). */
export const istLastDays = (days = 7) => {
    const today = DateTime.now().setZone(REPORT_ZONE).startOf('day');
    return toWindow(today.minus({ days: days - 1 }), today);
};

/** Apply a window from the helpers above to a (Lucid / knex) query. */
export const whereInWindow = (query, column, window) => query
    .where(column, '>=', window.start)
    .where(column, '<', window.end);
