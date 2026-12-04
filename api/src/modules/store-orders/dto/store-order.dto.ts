import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsVndAmount } from '../../../common/money';
import { storeRegion } from '../../../db/schema';
import { trimText } from '../../materials/dto/material-validation';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StoreOrderLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  variantId!: string;

  @ApiProperty({
    minimum: 1,
    maximum: 10000,
    description: 'Số bước bán, không phải lượng xuất kho.',
  })
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity!: number;

  @ApiPropertyOptional({
    example: '185000',
    description: 'Giá khách đã xem; giá thay đổi trả 409 để xác nhận lại.',
  })
  @IsOptional()
  @IsVndAmount()
  expectedUnitPrice?: string;
}

export class CreateStoreOrderDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Giữ nguyên khi thử lại cùng một lần đặt hàng.',
  })
  @IsUUID()
  idempotencyKey!: string;

  @ApiProperty({ maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @Length(1, 255)
  recipientName!: string;

  @ApiProperty({
    enum: storeRegion.enumValues,
    description: 'Miền giao hàng; chỉ kho bán phục vụ miền này được chọn.',
  })
  @IsIn(storeRegion.enumValues)
  region!: (typeof storeRegion.enumValues)[number];

  @Transform(trimText)
  @IsString()
  @ApiProperty({ example: '0901234567' })
  @Matches(/^0[35789][0-9]{8}$/, {
    message: 'phone phải gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.',
  })
  phone!: string;

  @Transform(trimText)
  @IsString()
  @Length(5, 2000)
  @ApiProperty({ maxLength: 2000 })
  address!: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @Length(0, 2000)
  @ApiPropertyOptional({ maxLength: 2000 })
  note?: string;

  @ApiProperty({ enum: ['COD', 'BANK_TRANSFER'] })
  @IsIn(['COD', 'BANK_TRANSFER'])
  paymentMethod!: 'COD' | 'BANK_TRANSFER';

  @ApiPropertyOptional({
    example: '30000',
    description:
      'Phí giao hàng khách đã xem; phí của miền đã đổi trả 409 SHIPPING_FEE_CHANGED.',
  })
  @IsOptional()
  @IsVndAmount()
  expectedShippingFee?: string;

  @ApiProperty({ type: [StoreOrderLineDto], minItems: 1, maxItems: 100 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((line: StoreOrderLineDto) =>
    typeof line?.variantId === 'string'
      ? line.variantId.toLowerCase()
      : line?.variantId,
  )
  @ValidateNested({ each: true })
  @Type(() => StoreOrderLineDto)
  items!: StoreOrderLineDto[];
}

export class CancelStoreOrderDto {
  @ApiProperty({ maxLength: 1000 })
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  reason!: string;
}

export class ReturnStoreOrderDeliveryDto {
  @ApiProperty({
    maxLength: 1000,
    description: 'Lý do không giao được hoặc nhận nhầm.',
  })
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  reason!: string;
}

export class StaffCancelStoreOrderDto extends CancelStoreOrderDto {
  @ApiPropertyOptional({
    example: '585000',
    description: 'Bắt buộc khi đơn đã thanh toán: số tiền đã hoàn thủ công.',
  })
  @IsOptional()
  @IsVndAmount()
  refundAmount?: string;

  @ApiPropertyOptional({
    maxLength: 1000,
    description: 'Mã giao dịch hoàn tiền hoặc chứng cứ khác.',
  })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  refundReference?: string;
}

export class MarkStoreOrderPaidDto {
  @ApiProperty({
    maxLength: 100,
    description: 'Mã giao dịch ngân hàng đã đối chiếu với sao kê.',
  })
  @Transform(trimText)
  @IsString()
  @Length(1, 100)
  reference!: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @Length(0, 1000)
  note?: string;
}

export class RefundStoreOrderDto {
  @ApiProperty({ example: '585000', description: 'Số tiền đã hoàn thủ công.' })
  @IsVndAmount()
  refundAmount!: string;

  @ApiProperty({
    maxLength: 1000,
    description: 'Mã giao dịch hoàn tiền hoặc chứng cứ khác.',
  })
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  refundReference!: string;
}

export class AssignDeliveryDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  memberId!: string | null;
}

export class HandoverDeliveryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description:
      'ID nhân viên giao hàng mới, hoặc null để thu hồi đơn về trạng thái chờ giao.',
  })
  @IsOptional()
  @IsUUID()
  memberId!: string | null;

  @ApiProperty({
    maxLength: 1000,
    description: 'Lý do bàn giao khẩn cấp bắt buộc để ghi lịch sử kiểm soát.',
  })
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  reason!: string;
}
