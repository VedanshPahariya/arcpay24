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
    if (api.api_method === 'POST') {
        data = await axios.post(url);
    }
    else {
        data = await axios.get(url);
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
            const status = await sendMSG(smsApis[i], TID, TO.toString(), MESSAGE);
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
export const sendSingleMsg = async (TO, MESSAGE) => {
    setImmediate(async () => {
        await handleMSG(TO, MESSAGE);
    });
    return;
};
export const sendManyMsgs = async (TO, MESSAGE) => {
    setImmediate(async () => {
        const l = TO.length;
        for (let i = 0; i < l; i++) {
            const y = TO[i].toString();
            if (y.length === 10) {
                await handleMSG(y, MESSAGE);
            }
        }
    });
    return;
};
//# sourceMappingURL=handleSMS.js.map