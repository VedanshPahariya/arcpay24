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
import { BaseModel, beforeCreate, belongsTo, column, hasMany, hasOne, manyToMany } from '@adonisjs/lucid/orm';
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens';
import KYC from './kyc.js';
import Wallet from './wallet.js';
import { KYC_options, roles } from '../enums/enums.js';
import SlabMaster from './slab_master.js';
import BankMaster from './bank_master.js';
import Recharge from './recharge.js';
import UserApiSwitch from './user_api_switch.js';
export default class User extends BaseModel {
    static accessTokens = DbAccessTokensProvider.forModel(User, {
        table: 'auth_access_tokens',
        type: 'auth_token',
        tokenSecretLength: 20,
    });
    static role(user) {
        if (!user.role) {
            user.role = roles[0];
            return;
        }
        else {
            if (!roles.includes(user.role)) {
                throw new Error('Invalid role');
            }
        }
    }
    static kyc_status_checker(user) {
        if (!user.kyc) {
            return user.kyc_status = KYC_options[0];
        }
        else {
            if (user.role === roles[1]) {
                return user.kyc_status = KYC_options[1];
            }
            else {
                return user.kyc_status = user.kyc.kyc_status;
            }
        }
    }
    static active(user) {
        if (!user.is_Active) {
            return user.is_Active = true;
        }
    }
    static validIP(user) {
        if (user.role === roles[1]) {
            if (process.env.MY_IP) {
                user.ip = process.env.MY_IP;
            }
        }
    }
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], User.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "name", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "phone", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], User.prototype, "email", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "pincode", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "outlet", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], User.prototype, "gstnumber", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "role", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "kyc_status", void 0);
__decorate([
    hasOne(() => KYC, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], User.prototype, "kyc", void 0);
__decorate([
    hasOne(() => Wallet, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], User.prototype, "wallet", void 0);
__decorate([
    hasOne(() => UserApiSwitch, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], User.prototype, "user_api_switch", void 0);
__decorate([
    hasMany(() => Recharge, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], User.prototype, "recharges", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], User.prototype, "slab_id", void 0);
__decorate([
    belongsTo(() => SlabMaster, { foreignKey: 'slab_id' }),
    __metadata("design:type", Object)
], User.prototype, "slab", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "password", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "pin", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], User.prototype, "ip", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], User.prototype, "callback_url", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], User.prototype, "callback_method", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], User.prototype, "callback_secret", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], User.prototype, "api_token", void 0);
__decorate([
    manyToMany(() => BankMaster, {
        pivotTable: 'user_banks',
        localKey: 'id',
        pivotForeignKey: 'user_id',
        relatedKey: 'id',
        pivotRelatedForeignKey: 'bank_id',
    }),
    __metadata("design:type", Object)
], User.prototype, "bank_lists", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], User.prototype, "is_Active", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], User.prototype, "createdAt", void 0);
__decorate([
    column.dateTime({ autoCreate: true, autoUpdate: true }),
    __metadata("design:type", Object)
], User.prototype, "updatedAt", void 0);
__decorate([
    beforeCreate(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [User]),
    __metadata("design:returntype", void 0)
], User, "role", null);
__decorate([
    beforeCreate(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [User]),
    __metadata("design:returntype", void 0)
], User, "kyc_status_checker", null);
__decorate([
    beforeCreate(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [User]),
    __metadata("design:returntype", void 0)
], User, "active", null);
__decorate([
    beforeCreate(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [User]),
    __metadata("design:returntype", void 0)
], User, "validIP", null);
//# sourceMappingURL=user.js.map