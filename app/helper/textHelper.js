import crypto from 'node:crypto';

// A URL never contains real spaces, tabs or line breaks. They only come from copy-paste, so they
// are all removed ("https://x.com/a? b=1\n" → "https://x.com/a?b=1"). Empty → null.
export const cleanUrl = (value) => String(value ?? '').replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, '') || null;

// Normal text: trim the ends and turn repeated spaces into one. Empty → null.
export const cleanText = (value) => String(value ?? '').replace(/\s+/g, ' ').trim() || null;

// Read a value by key from a vendor's reply. A dot goes one level down: "data.status".
export const readPath = (data, key) => {
    if (!key || data === null || typeof data !== 'object') return undefined;
    if (Object.hasOwn(data, key)) return data[key];
    return String(key).split('.').reduce(
        (value, part) => (value !== null && typeof value === 'object' && Object.hasOwn(value, part) ? value[part] : undefined),
        data,
    );
};

export const randomKey = (bytes = 24) => crypto.randomBytes(bytes).toString('hex');

export const hmacSha256 = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');

// Compare two secrets without leaking, through timing, how much of them matched.
export const sameSecret = (a, b) => {
    const left = Buffer.from(String(a ?? ''));
    const right = Buffer.from(String(b ?? ''));
    return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
};
