import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { trimText } from '../../materials/dto/material-validation';

export class CreateCodSettlementDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: 200,
    description: 'Danh sách ID đơn COD đã giao xong cần kết toán.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  orderIds!: string[];

  @ApiPropertyOptional({
    example: '2026-12-04',
    description:
      'Ngày kết toán (YYYY-MM-DD, mặc định hôm nay theo giờ Việt Nam).',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'settlementDate must be a valid YYYY-MM-DD date',
  })
  settlementDate?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @Length(0, 1000)
  note?: string;
}

export class RejectCodSettlementDto {
  @ApiProperty({
    maxLength: 1000,
    description: 'Lý do từ chối phiếu kết toán COD.',
  })
  @Transform(trimText)
  @IsString()
  @Length(1, 1000)
  reason!: string;
}
