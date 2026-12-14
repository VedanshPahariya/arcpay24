var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BaseModel, belongsTo, column, hasMany } from '@adonisjs/lucid/orm';
import RechargeApi from './recharge_api.js';
import User from './user.js';
import UserApiSwitchGroup from './user_api_switch_group.js';
export default class UserApiSwitch extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], UserApiSwitch.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], UserApiSwitch.prototype, "user_api_switch_choices", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], UserApiSwitch.prototype, "transcation_rules", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitch.prototype, "min_range", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitch.prototype, "max_range", void 0);
__decorate([
    column(),
    __metadata("design:type", Array)
], UserApiSwitch.prototype, "amount_accepted", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], UserApiSwitch.prototype, "recharge_api_id", void 0);
__decorate([
    belongsTo(() => RechargeApi, { foreignKey: 'recharge_api_id' }),
    __metadata("design:type", Object)
], UserApiSwitch.prototype, "recharge_api", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], UserApiSwitch.prototype, "user_id", void 0);
__decorate([
    belongsTo(() => User, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], UserApiSwitch.prototype, "user", void 0);
__decorate([
    hasMany(() => UserApiSwitchGroup, { foreignKey: 'user_api_switch_id' }),
    __metadata("design:type", Object)
], UserApiSwitch.prototype, "user_api_switch_group", void 0);
//# sourceMappingURL=user_api_switch.js.map