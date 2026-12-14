var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BaseModel, belongsTo, column, hasOne } from '@adonisjs/lucid/orm';
import Operator from './operator.js';
import RechargeApi from './recharge_api.js';
export default class RechargeApiOperator extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], RechargeApiOperator.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], RechargeApiOperator.prototype, "operator_id", void 0);
__decorate([
    hasOne(() => Operator, { foreignKey: 'operator_id' }),
    __metadata("design:type", Object)
], RechargeApiOperator.prototype, "operator", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApiOperator.prototype, "operator_name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApiOperator.prototype, "operator_code", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], RechargeApiOperator.prototype, "transcation_rules", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], RechargeApiOperator.prototype, "min_range", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], RechargeApiOperator.prototype, "max_range", void 0);
__decorate([
    column(),
    __metadata("design:type", Array)
], RechargeApiOperator.prototype, "amount_accepted", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], RechargeApiOperator.prototype, "recharge_api", void 0);
__decorate([
    belongsTo(() => RechargeApi, { foreignKey: 'recharge_api' }),
    __metadata("design:type", Object)
], RechargeApiOperator.prototype, "recharge_api_conn", void 0);
//# sourceMappingURL=recharge_api_operator.js.map