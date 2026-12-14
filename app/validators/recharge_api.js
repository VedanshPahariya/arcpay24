import vine from '@vinejs/vine';
import { Api_method } from '../enums/enums.js';
export const createRechargeApiValidator = vine.compile(vine.object({
    name: vine.string().minLength(2),
    api_method: vine.string().in(Api_method),
    recharge_request_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }),
    balance_check_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }).optional(),
    status_check_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }).optional(),
    dispute_request_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }).optional(),
    status_key: vine.string().minLength(1),
    liveid_key: vine.string().minLength(1),
    response_id_key: vine.string().minLength(1),
    message_key: vine.string().minLength(1),
    success_codes: vine.array(vine.string().minLength(1)),
    failed_codes: vine.array(vine.string().minLength(1)),
    balance_key: vine.string().minLength(1).nullable(),
}));
export const editRechargeApiValidator = vine.compile(vine.object({
    id: vine.string().minLength(1).trim(),
    name: vine.string().minLength(2),
    api_method: vine.string().trim().in(Api_method),
    recharge_request_url: vine.string().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }),
    balance_check_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }).optional(),
    status_check_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }).optional(),
    dispute_request_url: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    }).optional(),
    status_key: vine.string().minLength(1),
    liveid_key: vine.string().minLength(1),
    response_id_key: vine.string().minLength(1),
    message_key: vine.string().minLength(1),
    success_codes: vine.array(vine.string().minLength(1)),
    failed_codes: vine.array(vine.string().minLength(1)),
    balance_key: vine.string().minLength(1).nullable(),
}));
export const CallbackURLValidator = vine.compile(vine.object({
    pin: vine.string().minLength(6).maxLength(6),
    callback: vine.string().trim().url({
        require_protocol: true,
        protocols: ['http', 'https']
    })
}));
//# sourceMappingURL=recharge_api.js.map