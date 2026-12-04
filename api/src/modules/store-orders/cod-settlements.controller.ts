import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  parseOptionalEnum,
  parsePagination,
  requireUuid,
} from '../../common/query-params';
import { ApiFarmIdQuery } from '../../common/swagger-docs';
import { codSettlementStatus } from '../../db/schema';
import { CurrentAuth } from '../auth/clerk/current-auth.decorator';
import { FarmRoles } from '../auth/farm-access/farm-access.decorator';
import { FarmAccessGuard } from '../auth/farm-access/farm-access.guard';
import {
  COD_SETTLEMENT_ACCESS_ROLES,
  COD_SETTLEMENT_APPROVE_ROLES,
} from '../auth/farm-access/farm-role-groups';
import { CodSettlementsService } from './cod-settlements.service';
import {
  CreateCodSettlementDto,
  RejectCodSettlementDto,
} from './dto/cod-settlement.dto';
import { orderDateRange } from './store-order.query';

@Controller('cod-settlements')
@UseGuards(FarmAccessGuard)
@FarmRoles(...COD_SETTLEMENT_ACCESS_ROLES)
@ApiTags('Kết toán COD')
@ApiBearerAuth('clerk-jwt')
@ApiFarmIdQuery()
export class CodSettlementsController {
  constructor(private readonly settlements: CodSettlementsService) {}

  @Get('eligible-orders')
  @ApiOperation({
    summary: 'Danh sách đơn COD đã giao xong chưa kết toán của người giao',
  })
  async eligibleOrders(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
  ) {
    return {
      data: await this.settlements.eligibleOrders(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
      ),
    };
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách phiếu kết toán COD' })
  list(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('shipperMemberId') shipperMemberId?: string,
    @Query('scope') scope?: string,
  ) {
    return this.settlements.list(
      requireUuid(farmId, 'farmId'),
      auth.clerkUserId,
      {
        ...parsePagination(page, pageSize),
        ...orderDateRange(from, to),
        status: parseOptionalEnum(
          status,
          codSettlementStatus.enumValues,
          'status',
        ),
        shipperMemberId: shipperMemberId
          ? requireUuid(shipperMemberId, 'shipperMemberId')
          : undefined,
        scope: parseOptionalEnum(scope, ['all', 'mine'] as const, 'scope'),
      },
    );
  }

  @Post()
  @ApiOperation({ summary: 'Nhân viên giao hàng gửi phiếu kết toán COD' })
  async create(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Body() input: CreateCodSettlementDto,
  ) {
    return {
      data: await this.settlements.create(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        input,
      ),
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết phiếu kết toán COD' })
  async get(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.settlements.get(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }

  @Post(':id/confirm')
  @FarmRoles(...COD_SETTLEMENT_APPROVE_ROLES)
  @ApiOperation({
    summary:
      'Quản lý kho/cửa hàng xác nhận đã nhận đủ tiền COD và chuyển các đơn sang đã nộp',
  })
  async confirm(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.settlements.confirm(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }

  @Post(':id/reject')
  @FarmRoles(...COD_SETTLEMENT_APPROVE_ROLES)
  @ApiOperation({
    summary: 'Từ chối phiếu kết toán COD và trả các đơn về hàng chờ kết toán',
  })
  async reject(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: RejectCodSettlementDto,
  ) {
    return {
      data: await this.settlements.reject(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input.reason,
      ),
    };
  }

  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Nhân viên giao hàng hủy phiếu kết toán COD đang chờ xác nhận',
  })
  async cancel(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.settlements.cancel(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }
}
