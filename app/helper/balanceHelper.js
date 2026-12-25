import { cleanText, readPath } from './textHelper.js';

// "₹ 1,250.50" / "INR 1250.5" / 1250.5 → 1250.5. Not a number → null.
const toNumber = (value) => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    const text = value.replace(/₹|rs\.?|inr|[,\s]/gi, '');
    return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
};

// Find the balance in a vendor's reply. balanceKey may go into the reply: "data.balance".
export const readBalance = (reply, balanceKey) => {
    let data = reply;
    if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch { /* plain text */ }
    }
    if (data === null || typeof data !== 'object') {
        const plain = toNumber(data);
        return plain === null
            ? { state: 'error', message: 'The reply is not JSON' }
            : { state: 'ok', balance: plain };
    }
    if (!balanceKey) return { state: 'error', message: 'Balance key is not set' };
    const value = readPath(data, balanceKey);
    const balance = toNumber(value);
    if (balance !== null) return { state: 'ok', balance };
    if (value !== undefined) return { state: 'error', message: `"${balanceKey}" is not a number in the reply` };
    const names = Object.keys(data).slice(0, 8).join(', ');
    return { state: 'error', message: `No "${balanceKey}" in the reply${names ? ` (it has: ${cleanText(names)})` : ''}`.slice(0, 200) };
};

// Short reason for the admin when the vendor could not be reached.
export const balanceError = (error) => {
    if (error.response) return `Vendor answered HTTP ${error.response.status}`;
    if (['ECONNABORTED', 'ETIMEDOUT', 'ERR_CANCELED'].includes(error.code)) return 'No answer within 15 seconds';
    if (error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN') return 'Address not found';
    if (error.code === 'ECONNREFUSED') return 'Vendor server is down';
    if (/^ERR_INVALID_URL/.test(error.code ?? '')) return 'The balance URL is not valid';
    return 'Could not connect to the vendor';
};
