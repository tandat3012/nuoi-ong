import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { REPORT_METRICS } from './report-filters';

export class PreviousReportFiltersDto {
  @IsIn([...REPORT_METRICS])
  metric!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  warehouse?: string | null;

  @IsOptional()
  @IsBoolean()
  allWarehouses?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  item?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(['INBOUND', 'OUTBOUND', 'CLOSING'])
  direction?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(['VALUE', 'QUANTITY'])
  rankBy?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number | null;

  @IsOptional()
  @IsBoolean()
  comparePrevious?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(20)
  dateFrom?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(20)
  dateTo?: string | null;
}

export class ReportQuestionDto {
  @ApiProperty({
    example: 'Từ đầu tháng đến nay kho Cà Phê nhập và xuất bao nhiêu mật ong?',
    maxLength: 300,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  question!: string;

  @ApiPropertyOptional({
    description:
      'Bộ lọc JSON của câu hỏi trước (chỉ bộ lọc, không chứa dữ liệu trang trại) để hiểu câu hỏi nối tiếp.',
    type: PreviousReportFiltersDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PreviousReportFiltersDto)
  previousFilters?: PreviousReportFiltersDto;
}
