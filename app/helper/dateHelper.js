// The app works in Indian time (IST). bin/server.js sets the same zone for the app and
// config/database.js for every database connection.
export const IST_OFFSET = '+05:30';

const istDate = (date, time) => {
    const result = new Date(`${date}T${time}${IST_OFFSET}`);
    if (Number.isNaN(result.getTime())) throw new Error(`Wrong date: ${date}`);
    return result;
};

// "2026-12-20" → first and last moment of that day in IST, for whereBetween().
export const dayStart = (date) => istDate(date, '00:00:00.000');
export const dayEnd = (date) => istDate(date, '23:59:59.999');
