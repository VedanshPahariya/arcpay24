var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BaseModel, beforeCreate, beforeSave, belongsTo, column, hasOne } from "@adonisjs/lucid/orm";
import User from "./user.js";
import WalletTransfer from "./wallet_transfer.js";
export default class Wallet extends BaseModel {
    static balanceCheck(wallet) {
        if (!wallet.balance) {
            return wallet.balance = 0;
        }
    }
    static cappingCheck(wallet) {
        if (!wallet.capping) {
            return wallet.capping = 0;
        }
    }
    static saveBalance(wallet) {
        if (wallet.balance < 0) {
            return wallet.balance = 0;
        }
    }
    static saveCapping(wallet) {
        if (wallet.capping < 0) {
            return wallet.capping = 0;
        }
    }
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], Wallet.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Wallet.prototype, "user_id", void 0);
__decorate([
    belongsTo(() => User, {
        foreignKey: 'user_id'
    }),
    __metadata("design:type", Object)
], Wallet.prototype, "user", void 0);
__decorate([
    hasOne(() => WalletTransfer, { foreignKey: 'wallet_id' }),
    __metadata("design:type", Object)
], Wallet.prototype, "wallet_transfer", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Wallet.prototype, "balance", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], Wallet.prototype, "capping", void 0);
__decorate([
    column.dateTime({ autoCreate: true, autoUpdate: true }),
    __metadata("design:type", Object)
], Wallet.prototype, "last_transcation", void 0);
__decorate([
    beforeCreate(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Wallet]),
    __metadata("design:returntype", void 0)
], Wallet, "balanceCheck", null);
__decorate([
    beforeCreate(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Wallet]),
    __metadata("design:returntype", void 0)
], Wallet, "cappingCheck", null);
__decorate([
    beforeSave(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Wallet]),
    __metadata("design:returntype", void 0)
], Wallet, "saveBalance", null);
__decorate([
    beforeSave(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Wallet]),
    __metadata("design:returntype", void 0)
], Wallet, "saveCapping", null);
//# sourceMappingURL=wallet.js.map