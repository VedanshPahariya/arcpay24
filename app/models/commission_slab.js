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
import SlabMaster from './slab_master.js';
export default class CommissionSlab extends BaseModel {
}
__decorate([
    column({ isPrimary: true }),
    __metadata("design:type", Number)
], CommissionSlab.prototype, "id", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], CommissionSlab.prototype, "operator_id", void 0);
__decorate([
    belongsTo(() => Operator, {
        foreignKey: 'operator_id'
    }),
    __metadata("design:type", Object)
], CommissionSlab.prototype, "operator", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], CommissionSlab.prototype, "slab_master_id", void 0);
__decorate([
    belongsTo(() => SlabMaster, {
        foreignKey: 'slab_master_id'
    }),
    __metadata("design:type", Object)
], CommissionSlab.prototype, "slabMaster", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], CommissionSlab.prototype, "operator_type", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], CommissionSlab.prototype, "operator_code", void 0);
__decorate([
    column(),
    __metadata("design:type", String)
], CommissionSlab.prototype, "operator_name", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], CommissionSlab.prototype, "commission", void 0);
__decorate([
    column(),
    __metadata("design:type", Number)
], CommissionSlab.prototype, "surcharge", void 0);
//# sourceMappingURL=commission_slab.js.map