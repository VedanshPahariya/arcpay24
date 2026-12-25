import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import axios from 'axios';
import env from '#start/env';

// Requests to addresses that a CLIENT typed in (their callback URL).
// Without these checks a client could point the URL at this server's own network
// (127.0.0.1, 10.x, the cloud metadata address …) and make ArcPay24 call it.
// The address is checked when the connection is made, so changing DNS afterwards doesn't help.
const blocked4 = new net.BlockList();
for (const [address, bits] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked4.addSubnet(address, bits, 'ipv4');
const blocked6 = new net.BlockList();
// Only 2000::/3 is public IPv6. 2002::/16 and 2001::/32 can wrap a private IPv4 address.
for (const [address, bits] of [['::', 3], ['4000::', 2], ['8000::', 1], ['2002::', 16], ['2001::', 32]]) blocked6.addSubnet(address, bits, 'ipv6');

export const isPrivateAddress = (ip) => {
    const type = net.isIP(ip);
    if (type === 4) return blocked4.check(ip, 'ipv4');
    if (type === 6) return blocked6.check(ip, 'ipv6');
    return true;
};

// Only for local testing: CALLBACK_ALLOW_PRIVATE=true in .env. Ignored in production.
const allowPrivate = () => env.get('CALLBACK_ALLOW_PRIVATE') === true && env.get('NODE_ENV') !== 'production';

const blockedError = () => Object.assign(new Error('This address is not allowed. Use a public address.'), { code: 'BLOCKED_ADDRESS' });

const lookup = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error);
        if (!allowPrivate() && addresses.some(({ address }) => isPrivateAddress(address))) return callback(blockedError());
        if (options.all) return callback(null, addresses);
        return callback(null, addresses[0].address, addresses[0].family);
    });
};

// Returns { status, text }. Any HTTP status is returned, not thrown. Redirects are not followed.
export const callClientUrl = async ({ url, method, body, headers = {}, timeoutMs = 10000 }) => {
    const target = new URL(url);
    if (!['http:', 'https:'].includes(target.protocol)) throw blockedError();
    const host = target.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && !allowPrivate() && isPrivateAddress(host)) throw blockedError();
    const res = await axios.request({
        url: target.href,
        method,
        data: body,
        headers: { 'User-Agent': 'ArcPay24-Callback/1.0', ...headers },
        timeout: timeoutMs,
        signal: AbortSignal.timeout(timeoutMs + 2000),
        maxRedirects: 0,
        maxContentLength: 200000,
        responseType: 'text',
        transformResponse: (text) => text,
        validateStatus: () => true,
        proxy: false,
        httpAgent: new http.Agent({ lookup }),
        httpsAgent: new https.Agent({ lookup }),
    });
    return { status: res.status, text: String(res.data ?? '').slice(0, 300) };
};
