import vine from '@vinejs/vine';
import { Api_method, sms_types } from '../enums/enums.js';
export const addSmsApiValidator = vine.compile(vine.object({
    api_url: vine.string().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }),
    transcation_types: vine.string().in(sms_types),
    api_method: vine.string().in(Api_method),
    response_key: vine.string().minLength(1),
    success_codes: vine.array(vine.string().minLength(1)),
    failed_codes: vine.array(vine.string().minLength(1)),
}));
export const editSmsApiValidator = vine.compile(vine.object({
    id: vine.number(),
    api_url: vine.string().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }),
    transcation_types: vine.string().in(sms_types),
    api_method: vine.string().in(Api_method),
    response_key: vine.string().minLength(1),
    success_codes: vine.array(vine.string()),
    failed_codes: vine.array(vine.string()),
}));
//# sourceMappingURL=sms_api.js.map