import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { locationType, recordStatus } from '../../../db/schema';

function normalizeCode({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim().toUpperCase() : value;
}

// Blank optional text is stored as NULL rather than an empty string.
function trimText({ value }: { value: unknown }) {
  if (typeof value !== 'string') return value;
  return value.trim() || null;
}

type RecordStatus = (typeof recordStatus.enumValues)[number];

export class CreateCategoryDto {
  @Transform(normalizeCode) @IsString() @Length(1, 50) code!: string;
  @Transform(trimText) @IsString() @Length(1, 255) name!: string;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {
  @IsOptional() @IsIn(recordStatus.enumValues) status?: RecordStatus;
}

export class CreateUnitDto {
  @Transform(normalizeCode) @IsString() @Length(1, 30) code!: string;
  @Transform(trimText) @IsString() @Length(1, 100) name!: string;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  symbol?: string | null;
}

export class UpdateUnitDto extends PartialType(CreateUnitDto) {
  @IsOptional() @IsIn(recordStatus.enumValues) status?: RecordStatus;
}

export class CreateSupplierDto {
  @Transform(normalizeCode) @IsString() @Length(1, 50) code!: string;
  @Transform(trimText) @IsString() @Length(1, 255) name!: string;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @Matches(/^0[35789][0-9]{8}$/, {
    message: 'phone phải gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.',
  })
  phone?: string | null;
  @Transform(trimText)
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string | null;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  address?: string | null;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string | null;
}

export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {
  @IsOptional() @IsIn(recordStatus.enumValues) status?: RecordStatus;
}

export class CreateLocationDto {
  @Transform(normalizeCode) @IsString() @Length(1, 50) code!: string;
  @Transform(trimText) @IsString() @Length(1, 255) name!: string;
  @IsIn(locationType.enumValues)
  type!: (typeof locationType.enumValues)[number];
  @IsOptional() @IsUUID() warehouseId?: string | null;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;
}

export class UpdateLocationDto extends PartialType(CreateLocationDto) {
  @IsOptional() @IsIn(recordStatus.enumValues) status?: RecordStatus;
}

// Equipment/tool templates; materials have their own module (`/materials`).
export const equipmentItemTypes = ['EQUIPMENT', 'TOOL'] as const;
// Matches ck_item_type_tracking_mode for EQUIPMENT/TOOL.
export const equipmentTrackingModes = ['ASSET', 'QUANTITY'] as const;

export class CreateEquipmentItemDto {
  @IsUUID() categoryId!: string;
  @IsUUID() unitId!: string;
  @Transform(normalizeCode) @IsString() @Length(1, 50) code!: string;
  @Transform(trimText) @IsString() @Length(1, 255) name!: string;
  @Transform(trimText)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;
  @IsIn(equipmentItemTypes) itemType!: (typeof equipmentItemTypes)[number];
  @IsIn(equipmentTrackingModes)
  trackingMode!: (typeof equipmentTrackingModes)[number];
  @ApiPropertyOptional({ example: '2.000' })
  @IsOptional()
  @IsString()
  @Matches(/^(0|[1-9]\d{0,14})(\.\d{1,3})?$/)
  minStockLevel?: string;
  @ApiPropertyOptional({ type: 'integer', example: 90, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  maintenanceIntervalDays?: number | null;
  @ApiPropertyOptional({
    type: 'integer',
    example: 12,
    nullable: true,
    description:
      'Bảo hành cho khách tính từ ngày giao thành công; chụp vào dòng đơn khi đặt hàng.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  warrantyMonths?: number | null;
}

export class UpdateEquipmentItemDto extends PartialType(
  CreateEquipmentItemDto,
) {
  @IsOptional() @IsIn(recordStatus.enumValues) status?: RecordStatus;
}
