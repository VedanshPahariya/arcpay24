/**
 * Show a notification on the page that is being rendered RIGHT NOW.
 *
 * session.flash() is meant for redirects: the message is stored in the
 * session and only shown on the NEXT request. Report pages render directly
 * (no redirect), so their "Wrong date input" message used to appear one
 * page load late.
 *
 * Usage:
 *     return view.render('page', { ...data, ...flashNow(session, notice) });
 *
 * When `notice` is null it returns {} and the page behaves exactly as before.
 * Otherwise it overrides `flashMessages` for this render only, keeping any
 * messages that arrived from the previous request.
 */
const getPath = (obj, key) => (typeof key === 'string' ? key.split('.') : key)
    .reduce((acc, part) => (acc === undefined || acc === null ? undefined : acc[part]), obj);

export const flashNow = (session, notice) => {
    if (!notice) {
        return {};
    }
    const messages = { ...session.flashMessages.all(), notification: notice };
    return {
        flashMessages: {
            all: () => messages,
            has: (key) => getPath(messages, key) !== undefined,
            get: (key, defaultValue) => {
                const value = getPath(messages, key);
                return value === undefined ? defaultValue : value;
            },
        },
    };
};
