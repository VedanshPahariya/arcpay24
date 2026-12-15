import SmsApi from '#models/sms_api';
import SmsLog from '#models/sms_log';
import axios from 'axios';
import { recharge_status, sms_types } from '../enums/enums.js';
import { generateUniqueTID } from './handlePassword.js';
const sendMSG = async (sms, TID, TO, message) => {
    const api = sms;
    const url = sms.api_url
        .replace('{TID}', TID)
        .replace('{TO}', TO)
        .replace('{MESSAGE}', message);
    let data;
    // [SMS-FIX] never wait forever on an SMS provider
    if (api.api_method === 'POST') {
        data = await axios.post(url, undefined, { timeout: 30000 });
    }
    else {
        data = await axios.get(url, { timeout: 30000 });
    }
    const res = typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
    const statusKey = res[api.response_key];
    let status = "Failed";
    if (api.success_codes.includes(statusKey) || statusKey === "Success" || statusKey === "success") {
        status = recharge_status[1];
    }
    else if (api.failed_codes.includes(statusKey) || statusKey === "Failed" || statusKey === "failed" || statusKey === "fail" || statusKey === "Fail") {
        status = recharge_status[2];
    }
    else {
        status = recharge_status[0];
    }
    const smsLgs = await SmsLog.create({
        transcation_types: sms_types[1],
        sms_api_id: sms.id,
        msg_status: status,
        res_id: TID,
        sms: message
    });
    await smsLgs.save();
    return status;
};
export const handleMSG = async (TO, MESSAGE) => {
    if (!TO || !MESSAGE) {
        return;
    }
    const TID = await generateUniqueTID();
    const smsApis = await SmsApi.query();
    const l = smsApis.length;
    if (l > 0) {
        for (let i = 0; i < l; i++) {
            // [SMS-FIX] one provider failing (down, 404, bad reply) no longer throws — try the next one
            let status = "Failed";
            try {
                status = await sendMSG(smsApis[i], TID, TO.toString(), MESSAGE);
            }
            catch (error) {
                console.error(`[sms] provider #${smsApis[i].id} failed:`, error.message);
                await SmsLog.create({
                    transcation_types: sms_types[1],
                    sms_api_id: smsApis[i].id,
                    msg_status: "Failed",
                    res_id: TID,
                    sms: MESSAGE
                }).catch(() => { });
            }
            if (status === "Success")
                break;
        }
        return;
    }
    else {
        const smsLgs = await SmsLog.create({
            transcation_types: sms_types[1],
            sms_api_id: null,
            msg_status: "Failed",
            res_id: TID,
            sms: MESSAGE
        });
        await smsLgs.save();
        return;
    }
};
// [SMS-FIX] SMS is sent in the background. An error there used to be uncaught, which
// CRASHED the whole app (e.g. SMS provider down while an admin created a user).
// Errors are now caught and logged; the app keeps running.
export const sendSingleMsg = async (TO, MESSAGE) => {
    setImmediate(() => {
        handleMSG(TO, MESSAGE).catch((error) => console.error('[sms] send failed:', error.message));
    });
    return;
};
export const sendManyMsgs = async (TO, MESSAGE) => {
    setImmediate(async () => {
        const l = TO.length;
        for (let i = 0; i < l; i++) {
            const y = TO[i].toString();
            if (y.length === 10) {
                // [SMS-FIX] one failed number must not stop the rest or crash the app
                await handleMSG(y, MESSAGE).catch((error) => console.error('[sms] send failed:', error.message));
            }
        }
    });
    return;
};
//# sourceMappingURL=handleSMS.js.map