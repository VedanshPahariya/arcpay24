import vine from '@vinejs/vine';
import { BankList } from '../enums/enums.js';
export const addNewBank = vine.compile(vine.object({
    name: vine.string().in(BankList),
    branch: vine.string().trim().minLength(2),
    account_holder: vine.string().trim().minLength(2),
    account_number: vine.string().trim().minLength(2),
    ifsc_code: vine.string().trim().minLength(2),
    cdm_charge: vine.number().min(0),
    third_party_transfer_charge: vine.number().min(0),
    cash_deposite_charge: vine.number().min(0),
    upi: vine.boolean(),
    imps: vine.boolean(),
    neft: vine.boolean(),
    rtgs: vine.boolean(),
    cdm: vine.boolean(),
    third_party_transfer: vine.boolean(),
    cash_deposite: vine.boolean(),
    remark: vine.string().trim().minLength(2).nullable()
}));
export const modifyBank = vine.compile(vine.object({
    id: vine.string().minLength(1),
    name: vine.string().in(BankList),
    branch: vine.string().trim().minLength(2),
    account_holder: vine.string().trim().minLength(2),
    account_number: vine.string().trim().minLength(2),
    ifsc_code: vine.string().trim().minLength(2),
    cdm_charge: vine.number().min(0),
    third_party_transfer_charge: vine.number().min(0),
    cash_deposite_charge: vine.number().min(0),
    upi: vine.boolean(),
    imps: vine.boolean(),
    neft: vine.boolean(),
    rtgs: vine.boolean(),
    cdm: vine.boolean(),
    third_party_transfer: vine.boolean(),
    cash_deposite: vine.boolean(),
    remark: vine.string().trim().minLength(2).nullable()
}));
//# sourceMappingURL=bank_master.js.map