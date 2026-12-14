var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm';
import Operator from './operator.js';
import RechargeApi from './recharge_api.js';
import UserApiSwitch from './user_api_switch.js';
export default class UserApiSwitchGroup extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], UserApiSwitchGroup.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitchGroup.prototype, "user_api_switch_id", void 0);
__decorate([
    belongsTo(() => UserApiSwitch, { foreignKey: 'user_api_switch_id' }),
    __metadata("design:type", Object)
], UserApiSwitchGroup.prototype, "user_api_switch", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitchGroup.prototype, "operator_id", void 0);
__decorate([
    belongsTo(() => Operator, { foreignKey: 'operator_id' }),
    __metadata("design:type", Object)
], UserApiSwitchGroup.prototype, "operator", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitchGroup.prototype, "recharge_api_id", void 0);
__decorate([
    belongsTo(() => RechargeApi, { foreignKey: 'recharge_api_id' }),
    __metadata("design:type", Object)
], UserApiSwitchGroup.prototype, "recharge_api", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], UserApiSwitchGroup.prototype, "operator_blocked", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitchGroup.prototype, "priority_number", void 0);
//# sourceMappingURL=user_api_switch_group.js.map