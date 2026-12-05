import {
  BadRequestException,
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
  normalizeSearch,
  parseOptionalEnum,
  parsePagination,
  requireUuid,
} from '../../common/query-params';
import { ApiFarmIdQuery } from '../../common/swagger-docs';
import { storeOrderStatus, storePaymentStatus } from '../../db/schema';
import { CurrentAuth } from '../auth/clerk/current-auth.decorator';
import { FarmRoles } from '../auth/farm-access/farm-access.decorator';
import { FarmAccessGuard } from '../auth/farm-access/farm-access.guard';
import {
  AssignDeliveryDto,
  HandoverDeliveryDto,
  MarkStoreOrderPaidDto,
  RefundStoreOrderDto,
  StaffCancelStoreOrderDto,
  ReturnStoreOrderDeliveryDto,
} from './dto/store-order.dto';
import { orderDateRange } from './store-order.query';
import { StoreOrdersService } from './store-orders.service';
import {
  STORE_DELIVERY_ROLES,
  STORE_MANAGE_ROLES,
} from '../auth/farm-access/farm-role-groups';

@Controller('store-orders')
@UseGuards(FarmAccessGuard)
@FarmRoles(...STORE_MANAGE_ROLES)
@ApiTags('Quản lý đơn hàng')
@ApiBearerAuth('clerk-jwt')
@ApiFarmIdQuery()
export class StoreOrdersController {
  constructor(private readonly orders: StoreOrdersService) {}

  @Get()
  list(
    @Query('farmId') farmId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('customerId') customerId?: string,
    @Query('codPending') codPending?: string,
  ) {
    if (q !== undefined && typeof q !== 'string')
      throw new BadRequestException('q must be a string');
    return this.orders.staffList(requireUuid(farmId, 'farmId'), {
      ...parsePagination(page, pageSize),
      ...orderDateRange(from, to),
      status: parseOptionalEnum(status, storeOrderStatus.enumValues, 'status'),
      paymentStatus: parseOptionalEnum(
        paymentStatus,
        storePaymentStatus.enumValues,
        'paymentStatus',
      ),
      q: normalizeSearch(q),
      customerId: customerId
        ? requireUuid(customerId, 'customerId')
        : undefined,
      codPending: codPending === 'true',
    });
  }

  @Get('stats')
  async stats(
    @Query('farmId') farmId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return {
      data: await this.orders.stats(
        requireUuid(farmId, 'farmId'),
        orderDateRange(from, to),
      ),
    };
  }

  @Get('customers/:userId')
  async customer(
    @Query('farmId') farmId: string,
    @Param('userId') userId: string,
  ) {
    return {
      data: await this.orders.customerProfile(
        requireUuid(farmId, 'farmId'),
        requireUuid(userId, 'userId'),
      ),
    };
  }

  @Get('deliveries')
  @FarmRoles(...STORE_DELIVERY_ROLES)
  @ApiOperation({
    summary: 'Đơn chờ giao (available) hoặc đơn mình đang giao (mine)',
  })
  async deliveries(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Query('scope') scope?: string,
  ) {
    return {
      data: await this.orders.deliveries(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        parseOptionalEnum(scope, ['available', 'mine'] as const, 'scope') ??
          'available',
      ),
    };
  }

  @Get('delivery-staff')
  async deliveryStaff(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
  ) {
    return {
      data: await this.orders.deliveryStaff(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
      ),
    };
  }

  @Post(':id/assign-delivery')
  async assignDelivery(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: AssignDeliveryDto,
  ) {
    if (input.memberId === undefined)
      throw new BadRequestException('memberId is required');
    return {
      data: await this.orders.assignDelivery(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input.memberId,
      ),
    };
  }

  @Post(':id/handover-delivery')
  @ApiOperation({
    summary:
      'Bàn giao khẩn cấp đơn đang giao sang nhân viên khác hoặc thu hồi về chờ giao (bắt buộc lý do)',
  })
  async handoverDelivery(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: HandoverDeliveryDto,
  ) {
    if (input.memberId === undefined)
      throw new BadRequestException('memberId is required');
    return {
      data: await this.orders.handoverDelivery(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input.memberId,
        input.reason,
      ),
    };
  }

  @Get(':id')
  async get(@Query('farmId') farmId: string, @Param('id') id: string) {
    return {
      data: await this.orders.staffGet(
        requireUuid(farmId, 'farmId'),
        requireUuid(id, 'id'),
      ),
    };
  }

  @Post(':id/confirm')
  async confirm(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.orders.confirm(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }

  @Post(':id/ship')
  @FarmRoles(...STORE_DELIVERY_ROLES)
  @ApiOperation({ summary: 'Nhận giao đơn; người bấm thành người giao' })
  async ship(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.orders.ship(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }

  @Post(':id/complete')
  @FarmRoles(...STORE_DELIVERY_ROLES)
  @ApiOperation({
    summary: 'Đã giao xong (người giao hoặc quản lý cửa hàng)',
  })
  async complete(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.orders.complete(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }

  @Post(':id/return-delivery')
  @FarmRoles(...STORE_DELIVERY_ROLES)
  @ApiOperation({
    summary: 'Trả đơn đang giao về chờ giao, kèm lý do',
  })
  async returnDelivery(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: ReturnStoreOrderDeliveryDto,
  ) {
    return {
      data: await this.orders.returnDelivery(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input.reason,
      ),
    };
  }

  @Post(':id/return-to-warehouse')
  @FarmRoles(...STORE_DELIVERY_ROLES)
  @ApiOperation({
    summary:
      'Không giao được: trả hàng về kho bán; kho kiểm nhận phiếu nhập mới tăng tồn',
  })
  async returnToWarehouse(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: ReturnStoreOrderDeliveryDto,
  ) {
    return {
      data: await this.orders.returnToWarehouse(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input.reason,
      ),
    };
  }

  @Post(':id/refund')
  @ApiOperation({ summary: 'Ghi hoàn tiền thủ công cho đơn đã trả về kho' })
  async refund(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: RefundStoreOrderDto,
  ) {
    return {
      data: await this.orders.refundReturned(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        { amount: input.refundAmount, reference: input.refundReference },
      ),
    };
  }

  @Post(':id/cancel')
  async cancel(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: StaffCancelStoreOrderDto,
  ) {
    const { refundAmount, refundReference } = input;
    if ((refundAmount === undefined) !== (refundReference === undefined))
      throw new BadRequestException(
        'refundAmount and refundReference go together',
      );
    return {
      data: await this.orders.staffCancel(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input.reason,
        refundAmount === undefined
          ? undefined
          : { amount: refundAmount, reference: refundReference! },
      ),
    };
  }

  @Post(':id/mark-paid')
  @ApiOperation({
    summary: 'Đối soát tay một chuyển khoản đã nhận (mã giao dịch ngân hàng)',
  })
  async markPaid(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
    @Body() input: MarkStoreOrderPaidDto,
  ) {
    return {
      data: await this.orders.markPaid(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
        input,
      ),
    };
  }

  @Post(':id/cod-remit')
  @ApiOperation({ summary: 'Quản lý xác nhận đã nhận tiền COD từ người giao' })
  async remitCod(
    @CurrentAuth() auth: { clerkUserId: string },
    @Query('farmId') farmId: string,
    @Param('id') id: string,
  ) {
    return {
      data: await this.orders.remitCod(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        requireUuid(id, 'id'),
      ),
    };
  }
}
