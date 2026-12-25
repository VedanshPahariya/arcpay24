import vine from '@vinejs/vine';
import { Api_method } from '../enums/enums.js';
// The controller cleans the values first (recharge_apis_controller.js → cleanApiInput), so an
// empty box arrives here as null.
const urlRule = { require_protocol: true, protocols: ['http', 'https'], require_tld: false };
const key = () => vine.string().maxLength(100).nullable();
const rechargeApiFields = {
    name: vine.string().minLength(2).maxLength(255),
    api_method: vine.string().in(Api_method),
    recharge_request_url: vine.string().url(urlRule),
    balance_check_url: vine.string().url(urlRule).nullable(),
    status_check_url: vine.string().url(urlRule).nullable(),
    dispute_request_url: vine.string().url(urlRule).nullable(),
    status_key: vine.string().minLength(1).maxLength(255),
    liveid_key: vine.string().minLength(1).maxLength(255),
    response_id_key: vine.string().minLength(1).maxLength(255),
    message_key: vine.string().minLength(1).maxLength(255),
    success_codes: vine.string().minLength(1).maxLength(255),
    failed_codes: vine.string().minLength(1).maxLength(255),
    balance_key: vine.string().maxLength(255).nullable(),
    // Vendor callback (all optional)
    callback_enabled: vine.boolean(),
    callback_ref_key: key(),
    callback_vendor_id_key: key(),
    callback_status_key: key(),
    callback_liveid_key: key(),
    callback_success_codes: vine.string().maxLength(255).nullable(),
    callback_failed_codes: vine.string().maxLength(255).nullable(),
    callback_secret: vine.string().maxLength(255).nullable(),
    callback_signature_header: vine.string().regex(/^[A-Za-z0-9-]+$/).maxLength(100).nullable(),
    callback_ips: vine.string().regex(/^[0-9a-fA-F.:, ]+$/).maxLength(255).nullable(),
};
export const createRechargeApiValidator = vine.compile(vine.object(rechargeApiFields));
export const editRechargeApiValidator = vine.compile(vine.object({ id: vine.number().positive(), ...rechargeApiFields }));
export const CallbackURLValidator = vine.compile(vine.object({
    pin: vine.string().minLength(4).maxLength(6),
    // Empty = turn callbacks off
    callback: vine.string().maxLength(2000).url({ require_protocol: true, protocols: ['http', 'https'], require_tld: false }).nullable(),
    method: vine.string().in(['POST', 'GET']),
}));
//# sourceMappingURL=recharge_api.js.map
