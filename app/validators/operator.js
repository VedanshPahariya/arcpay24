import vine from '@vinejs/vine';
import { Operator_Type } from '../enums/enums.js';
export const addOperatorController = vine.compile(vine.object({
    operator_type: vine.string().in(Operator_Type),
    operator_code: vine.string().minLength(2),
    operator_name: vine.string().minLength(2),
}));
export const modifyOperatorController = vine.compile(vine.object({
    id: vine.string().minLength(1),
    operator_type: vine.string().in(Operator_Type),
    operator_code: vine.string().minLength(2),
    operator_name: vine.string().minLength(2),
}));
//# sourceMappingURL=operator.js.map