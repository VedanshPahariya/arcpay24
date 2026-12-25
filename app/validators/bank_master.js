import vine from '@vinejs/vine';
import { UPI_ID_PATTERN } from '../helper/upiHelper.js';
// The controller cleans the values first (bank_masters_controller.js → cleanBankInput).
const fields = {
    bank_name: vine.string().minLength(2).maxLength(255),
    branch_name: vine.string().minLength(2).maxLength(255),
    account_holder_name: vine.string().minLength(2).maxLength(255),
    account_number: vine.string().regex(/^[A-Za-z0-9-]{2,40}$/),
    ifsc_code: vine.string().regex(/^[A-Za-z0-9]{2,20}$/),
    cdm_charge: vine.number().min(0).max(100000).withoutDecimals(),
    third_party_transfer_charge: vine.number().min(0).max(100000).withoutDecimals(),
    cash_deposite_charge: vine.number().min(0).max(100000).withoutDecimals(),
    upi: vine.boolean(),
    upi_id: vine.string().regex(UPI_ID_PATTERN).nullable(),
    imps: vine.boolean(),
    neft: vine.boolean(),
    rtgs: vine.boolean(),
    cdm: vine.boolean(),
    third_party_transfer: vine.boolean(),
    cash_deposit: vine.boolean(),
    remark: vine.string().maxLength(255).nullable(),
};
export const bankValidator = vine.compile(vine.object(fields));
