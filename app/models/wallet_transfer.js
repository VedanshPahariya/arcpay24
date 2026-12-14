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
import Wallet from './wallet.js';
export default class WalletTransfer extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], WalletTransfer.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], WalletTransfer.prototype, "wallet_id", void 0);
__decorate([
    belongsTo(() => Wallet, { foreignKey: 'wallet_id' }),
    __metadata("design:type", Object)
], WalletTransfer.prototype, "wallet", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], WalletTransfer.prototype, "amount", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], WalletTransfer.prototype, "closing_amount", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], WalletTransfer.prototype, "transcation_type", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], WalletTransfer.prototype, "transcation_status", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], WalletTransfer.prototype, "transcation_initiator", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], WalletTransfer.prototype, "utr", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], WalletTransfer.prototype, "remark", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], WalletTransfer.prototype, "createdAt", void 0);
__decorate([
    column.dateTime({ autoCreate: true, autoUpdate: true }),
    __metadata("design:type", DateTime)
], WalletTransfer.prototype, "updatedAt", void 0);
//# sourceMappingURL=wallet_transfer.js.map