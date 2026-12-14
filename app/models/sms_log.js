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
import SmsApi from './sms_api.js';
import { DateTime } from 'luxon';
export default class SmsLog extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], SmsLog.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], SmsLog.prototype, "transcation_types", void 0);
__decorate([
    column(),
    __metadata("design:type", Object)
], SmsLog.prototype, "sms_api_id", void 0);
__decorate([
    belongsTo(() => SmsApi, { foreignKey: 'sms_api_id' }),
    __metadata("design:type", Object)
], SmsLog.prototype, "sms_api", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], SmsLog.prototype, "msg_status", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], SmsLog.prototype, "res_id", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], SmsLog.prototype, "sms", void 0);
__decorate([
    column.dateTime({ autoCreate: true }),
    __metadata("design:type", DateTime)
], SmsLog.prototype, "createdAt", void 0);
//# sourceMappingURL=sms_log.js.map