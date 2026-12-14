import vine from '@vinejs/vine';
import { transcation_rule_choices } from '../enums/enums.js';
export const modifyRechargeApiOperator = vine.compile(vine.object({
    index: vine.number().min(1).positive(),
    rechargeApiOperator: vine.string().minLength(1).trim(),
    transcation_rules: vine.string().in(transcation_rule_choices),
    min: vine.string().trim().minLength(1).maxLength(6),
    max: vine.string().trim().minLength(1).maxLength(6),
}));
//# sourceMappingURL=recharge_api_operator.js.map