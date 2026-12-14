import vine from '@vinejs/vine';
export const createUserValidator = vine.compile(vine.object({
    name: vine.string().minLength(3),
    phone: vine.number().withoutDecimals().positive().min(1000000000).max(9999999999),
    email: vine.string().trim().email(),
    pincode: vine.number().withoutDecimals().positive().min(100000).max(999999),
    outlet: vine.string().minLength(3),
    gstnumber: vine.string().trim().minLength(15).maxLength(15).optional(),
    role: vine.string().trim(),
    slab: vine.number().positive().withoutDecimals().min(1),
}));

export const EditSelfValidator = vine.compile(vine.object({
    current_password: vine.string(),
    current_pin: vine.string().minLength(6).maxLength(6),
    name: vine.string().minLength(3).optional(),
    pincode: vine.string().trim().minLength(6).maxLength(6).optional(),
    outlet: vine.string().minLength(3).optional(),
    gstnumber: vine.string().trim().minLength(15).maxLength(15).optional(),
    password: vine.string().minLength(6).optional(),
    pin: vine.string().minLength(6).maxLength(6).optional(),
}));

//# sourceMappingURL=user.js.map