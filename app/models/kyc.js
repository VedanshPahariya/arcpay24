var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BaseModel, belongsTo, column } from "@adonisjs/lucid/orm";
import { DateTime } from "luxon";
import User from "./user.js";
export default class KYC extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], KYC.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], KYC.prototype, "aadhar", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], KYC.prototype, "aadhar_type", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], KYC.prototype, "aadhar_verified", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], KYC.prototype, "pan", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], KYC.prototype, "pan_type", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], KYC.prototype, "pan_verified", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], KYC.prototype, "gst", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], KYC.prototype, "gst_type", void 0);
__decorate([
    column(),
    __metadata("design:type", Boolean)
], KYC.prototype, "gst_verified", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], KYC.prototype, "kyc_status", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], KYC.prototype, "user_id", void 0);
__decorate([
    belongsTo(() => User, { foreignKey: 'user_id' }),
    __metadata("design:type", Object)
], KYC.prototype, "user", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], KYC.prototype, "createdAt", void 0);
__decorate([
    column.dateTime({ autoCreate: true, autoUpdate: true }),
    __metadata("design:type", Object)
], KYC.prototype, "updatedAt", void 0);
//# sourceMappingURL=kyc.js.map