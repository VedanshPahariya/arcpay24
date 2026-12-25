var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BaseModel, beforeSave, column, manyToMany } from '@adonisjs/lucid/orm';
import { BankList } from '../enums/enums.js';
import User from './user.js';
export default class BankMaster extends BaseModel {
    static bankList(bank) {
        if (!BankList.includes(bank.bank_name)) {
            throw new Error('Wrong bank name');
        }
    }
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], BankMaster.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], BankMaster.prototype, "bank_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], BankMaster.prototype, "branch_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], BankMaster.prototype, "account_holder_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], BankMaster.prototype, "account_number", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], BankMaster.prototype, "ifsc_code", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], BankMaster.prototype, "cdm_charge", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], BankMaster.prototype, "third_party_transfer_charge", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], BankMaster.prototype, "cash_deposite_charge", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "upi", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], BankMaster.prototype, "upi_id", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "imps", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "neft", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "rtgs", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "cdm", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "third_party_transfer", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], BankMaster.prototype, "cash_deposit", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], BankMaster.prototype, "remark", void 0);
__decorate([
    manyToMany(() => User, {
        pivotTable: 'user_banks',
        localKey: 'id',
        pivotForeignKey: 'bank_id',
        relatedKey: 'id',
        pivotRelatedForeignKey: 'user_id',
    }),
    __metadata("design:type", Object)
], BankMaster.prototype, "user_lists", void 0);
__decorate([
    beforeSave(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [BankMaster]),
    __metadata("design:returntype", void 0)
], BankMaster, "bankList", null);
//# sourceMappingURL=bank_master.js.map