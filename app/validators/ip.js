import vine from '@vinejs/vine';
export const UserIpValidator = vine.compile(vine.object({
    ip: vine.string().ipAddress(4),
    pin: vine.string().minLength(6).maxLength(6),
    password: vine.string()
}));
//# sourceMappingURL=ip.js.map