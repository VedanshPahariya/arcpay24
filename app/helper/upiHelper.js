import { encode } from 'uqr';

// A UPI ID looks like name@bank, e.g. arcpay24@okhdfcbank
export const UPI_ID_PATTERN = /^[A-Za-z0-9._-]{2,200}@[A-Za-z][A-Za-z0-9]{1,50}$/;

// "250" → 250. Empty, zero, letters or more than 2 decimals → null.
export const readAmount = (value) => {
    const text = String(value ?? '').trim();
    return /^\d{1,9}(\.\d{1,2})?$/.test(text) && Number(text) > 0 ? Number(text) : null;
};

// The link every UPI app understands (GPay, PhonePe, Paytm, BHIM …). With an amount, the app
// fills it in.
export const upiLink = ({ upiId, name, amount = null }) => {
    const parts = [`pa=${encodeURIComponent(upiId).replace('%40', '@')}`, `pn=${encodeURIComponent(name)}`];
    if (amount) parts.push(`am=${amount.toFixed(2)}`);
    parts.push('cu=INR');
    return `upi://pay?${parts.join('&')}`;
};

// QR code as an SVG picture. Made on our own server: no UPI ID is sent to another website.
export const qrSvg = (text) => {
    const { data, size } = encode(text, { ecc: 'M', border: 4 });
    let path = '';
    data.forEach((row, y) => {
        for (let x = 0; x < size; x++) {
            if (!row[x]) continue;
            let end = x;
            while (end < size && row[end]) end++;
            path += `M${x} ${y}h${end - x}v1h-${end - x}z`; // one piece per run of dark squares
            x = end;
        }
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path fill="#04261a" d="${path}"/></svg>`;
};

export const sendQr = (response, details) => response
    .header('Content-Type', 'image/svg+xml')
    .header('Cache-Control', 'private, no-store')
    .send(qrSvg(upiLink(details)));
