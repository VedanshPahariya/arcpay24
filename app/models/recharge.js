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
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm';
import Operator from './operator.js';
import RechargeApi from './recharge_api.js';
import User from './user.js';
export default class Recharge extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], Recharge.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Recharge.prototype, "user_id", void 0);
__decorate([
    belongsTo(() => User, {
        foreignKey: 'user_id'
    }),
    __metadata("design:type", Object)
], Recharge.prototype, "user", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "outlet_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "mobile_number", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], Recharge.prototype, "operator_id", void 0);
__decorate([
    belongsTo(() => Operator, {
        foreignKey: 'operator_id'
    }),
    __metadata("design:type", Object)
], Recharge.prototype, "operator", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "operator_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "request_id", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], Recharge.prototype, "live_id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "response_id", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], Recharge.prototype, "vendor_id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "status", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "message", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Recharge.prototype, "api_request_number", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Recharge.prototype, "opening_bal", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "debited_amount", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Recharge.prototype, "amount", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "commission", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "closing_bal", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], Recharge.prototype, "responses", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Recharge.prototype, "api_id", void 0);
__decorate([
    belongsTo(() => RechargeApi, {
        foreignKey: 'api_id'
    }),
    __metadata("design:type", Object)
], Recharge.prototype, "recharge_api", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "request_mode", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], Recharge.prototype, "response_time", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], Recharge.prototype, "createdAt", void 0);
__decorate([
    column.dateTime({ autoCreate: true, autoUpdate: true }),
    __metadata("design:type", Object)
], Recharge.prototype, "updatedAt", void 0);
//# sourceMappingURL=recharge.js.map