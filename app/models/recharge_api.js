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
import { BaseModel, column, hasMany } from '@adonisjs/lucid/orm';
import RechargeApiOperator from './recharge_api_operator.js';
export default class RechargeApi extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], RechargeApi.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "name", void 0);
__decorate([
    hasMany(() => RechargeApiOperator, { foreignKey: 'recharge_api' }),
    __metadata("design:type", Object)
], RechargeApi.prototype, "operators", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "api_method", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "recharge_request_url", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "balance_check_url", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "status_check_url", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "dispute_request_url", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_url", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], RechargeApi.prototype, "callback_enabled", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_key", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_ref_key", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_vendor_id_key", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_status_key", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_liveid_key", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_success_codes", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_failed_codes", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_secret", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_signature_header", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "callback_ips", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "status_key", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "liveid_key", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "response_id_key", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApi.prototype, "message_key", void 0);
__decorate([
    column(),
    __metadata("design:type", Array)
], RechargeApi.prototype, "success_codes", void 0);
__decorate([
    column(),
    __metadata("design:type", Array)
], RechargeApi.prototype, "failed_codes", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], RechargeApi.prototype, "balance_key", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], RechargeApi.prototype, "createdAt", void 0);
__decorate([
    column.dateTime({ autoCreate: true, autoUpdate: true }),
    __metadata("design:type", Object)
], RechargeApi.prototype, "updatedAt", void 0);
//# sourceMappingURL=recharge_api.js.map