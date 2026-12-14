var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { DateTime } from 'luxon';
import { BaseModel, belongsTo, column, hasOne } from '@adonisjs/lucid/orm';
import BankMaster from './bank_master.js';
import User from './user.js';
export default class FundRequest extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], FundRequest.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], FundRequest.prototype, "user_id", void 0);
__decorate([
    belongsTo(() => User, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], FundRequest.prototype, "user", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], FundRequest.prototype, "bank_id", void 0);
__decorate([
    hasOne(() => BankMaster, { foreignKey: 'id' }),
    __metadata("design:type", Object)
], FundRequest.prototype, "bank", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "outlet_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "bank_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "payment_method", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "utr", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "requested_amount", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "amount_to_transfer", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "mobile_number_in_bank", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "name_in_account", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], FundRequest.prototype, "status", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], FundRequest.prototype, "remark", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], FundRequest.prototype, "requested_at", void 0);
__decorate([
    // Set explicitly when the admin approves/rejects (BankMastersController.actionOnFundRequest).
    // Was autoUpdate, which Lucid also fills on INSERT, so new requests looked "responded".
    column.dateTime(),
    __metadata("design:type", Object)
], FundRequest.prototype, "admin_response_at", void 0);
//# sourceMappingURL=fund_request.js.map