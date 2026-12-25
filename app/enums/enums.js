export const roles = ['Api', 'Admin',];
export const user_api_switch_choices = [
    'unassign',
    'block',
    'user_wise',
    'operator_wise',
    'group_wise'
];
export const transcation_rule_choices = [
    'range',
    'choices'
];
export const KYC_options = ['not verified', 'verified', 'pending', 'rejected'];
export const Operator_Type = [
    'Prepaid',
    'Postpaid',
    'DTH'
];
export const sms_types = [
    'All',
    'General',
    'OTP'
];
export const toast_types = [
    'default',
    'with description',
    'success',
    'info',
    'warning',
    'danger',
];
export const sms_status = [
    "Success",
    "Failed"
];
export const recharge_status = [
    "Pending",
    "Success",
    "Failed",
    "Disputed",
    "Refunded"
];
export const Api_method = [
    'GET',
    'POST'
];
export const Recharge_API_Method = [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE'
];
export const Fund_request_options = [
    "Pending",
    "Approved",
    "Rejected"
];
// Ways to pay money into a bank account: the column in bank_masters, its name on the pages, and the
// column with its charge (if it has one).
export const Payment_methods = {
    upi: { name: 'UPI' },
    imps: { name: 'IMPS' },
    neft: { name: 'NEFT' },
    rtgs: { name: 'RTGS' },
    cdm: { name: 'Cash machine (CDM)', charge: 'cdm_charge' },
    cash_deposit: { name: 'Cash at the branch', charge: 'cash_deposite_charge' },
    third_party_transfer: { name: 'Third party transfer', charge: 'third_party_transfer_charge' },
};
export const BankList = [
    "ALLAHABAD BANK",
    "ANDHRA BANK",
    "AXIS BANK",
    "BANDHAN BANK LIMITED",
    "BANK OF BARODA",
    "BANK OF INDIA",
    "BANK OF MAHARASHTRA",
    "CANARA BANK",
    "CENTRAL BANK OF INDIA",
    "CORPORATION BANK",
    "DENA BANK",
    "DCB BANK LTD.",
    "DHANALAXMI BANK",
    "FEDERAL BANK",
    "HDFC BANK LTD.",
    "ICICI BANK LTD.",
    "IDBI BANK",
    "INDIAN BANK",
    "INDIAN OVERSEAS BANK",
    "INDUSIND BANK",
    "JAMMU AND KASHMIR BANK",
    "KARNATAKA BANK LTD.",
    "KARUR VYSYA BANK",
    "KOTAK MAHINDRA BANK LTD",
    "ORIENTAL BANK OF COMMERCE",
    "PUNJAB AND SIND BANK",
    "PUNJAB NATIONAL BANK",
    "SOUTH INDIAN BANK",
    "STATE BANK OF INDIA",
    "SYNDICATE BANK",
    "RATNAKAR BANK",
    "UCO BANK",
    "UNION BANK OF INDIA",
    "UNITED BANK OF INDIA",
    "VIJAYA BANK",
    "YES BANK",
    "THE CATHOLIC SYRIAN BANK",
    "CITY UNION BANK LIMITED",
    "TAMILNAD MERCANTILE BANK LTD.",
    "LAKSHMI VILAS BANK LTD.",
    "THE NAINITAL BANK LIMITED",
    "IDFC FIRST BANK",
    "AIRTEL PAYMENTS BANK LIMITED",
    "INDIA POST PAYMENTS BANK",
    "PAYTM PAYMENTS BANK LTD",
    "FINO PAYMENTS BANK",
    "DCB BANK LTD.",
    "GENERAL POST OFFICE"
];
//# sourceMappingURL=enums.js.map