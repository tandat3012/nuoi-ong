import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  normalizeSearch,
  parseOptionalEnum,
  parsePagination,
  requireUuid,
} from '../../common/query-params';
import {
  ApiEnumQuery,
  ApiFarmIdQuery,
  ApiPageQueries,
  ApiSearchQuery,
  ApiUuidParam,
  ApiUuidQuery,
} from '../../common/swagger-docs';
import { storeProductStatus } from '../../db/schema';
import { CurrentAuth } from '../auth/clerk/current-auth.decorator';
import { FarmRoles } from '../auth/farm-access/farm-access.decorator';
import { FarmAccessGuard } from '../auth/farm-access/farm-access.guard';
import {
  CreateStoreCategoryDto,
  UpdateStoreCategoryDto,
} from './dto/store-category.dto';
import {
  ReorderStoreImagesDto,
  UpdateStoreImageDto,
} from './dto/store-image.dto';
import {
  CreateStoreProductDto,
  UpdateStoreProductDto,
  UpdateStoreProductStatusDto,
} from './dto/store-product.dto';
import {
  CreateStoreVariantDto,
  UpdateStoreVariantDto,
  UpdateStoreVariantPriceDto,
} from './dto/store-variant.dto';
import {
  STORE_IMAGE_MAX_BYTES,
  StoreAdminService,
} from './store-admin.service';
import {
  FARM_ADMIN_ROLES,
  STORE_MANAGE_ROLES,
} from '../auth/farm-access/farm-role-groups';
import {
  SetStoreVariantItemDto,
  UpdateStoreSettingsDto,
  UpdateStoreShippingFeesDto,
} from './dto/store-settings.dto';

// Catalog details and delivery fees are shared by every farm; price has its own role scope.
const CATALOG_ROLE = 'ADMIN';

/** NV10-F01: the farm the admin acts from and who they are, for the audit row. */
const actorOf = (farmId: string, auth: { clerkUserId: string }) => ({
  farmId: requireUuid(farmId, 'farmId'),
  clerkUserId: auth.clerkUserId,
});

@Controller('store-admin')
@UseGuards(FarmAccessGuard)
@FarmRoles(...STORE_MANAGE_ROLES)
@ApiTags('Quản trị cửa hàng')
@ApiBearerAuth('clerk-jwt')
@ApiFarmIdQuery()
@ApiForbiddenResponse({
  description:
    'Xem catalog: quản trị viên, chủ trại, quản lý cửa hàng. Tạo mới, đổi trạng thái, thêm biến thể, danh mục và phí giao hàng chung: chỉ ADMIN. Sửa thông tin sản phẩm, biến thể, giá và ảnh: ADMIN, chủ trại hoặc quản lý cửa hàng. Cấu hình bán của trại: ADMIN hoặc chủ trại.',
})
export class StoreAdminController {
  constructor(private readonly storeAdminService: StoreAdminService) {}

  @Get('products')
  @ApiOperation({ summary: 'Danh sách sản phẩm cửa hàng (mọi trạng thái)' })
  @ApiPageQueries()
  @ApiSearchQuery()
  @ApiEnumQuery('status', storeProductStatus.enumValues, 'Trạng thái.')
  @ApiUuidQuery('categoryId', 'Lọc theo danh mục cửa hàng.')
  listProducts(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
  ) {
    return this.storeAdminService.listProducts({
      ...parsePagination(page, pageSize),
      search: normalizeSearch(search),
      status: parseOptionalEnum(
        status,
        storeProductStatus.enumValues,
        'status',
      ),
      categoryId: categoryId
        ? requireUuid(categoryId, 'categoryId')
        : undefined,
    });
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Chi tiết sản phẩm kèm biến thể và ảnh' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  async getProduct(@Query('farmId') farmId: string, @Param('id') id: string) {
    return {
      data: await this.storeAdminService.getProduct(
        requireUuid(farmId, 'farmId'),
        requireUuid(id, 'id'),
      ),
    };
  }

  @FarmRoles(CATALOG_ROLE)
  @Post('products')
  @ApiOperation({ summary: 'Tạo sản phẩm (mặc định DRAFT)' })
  @ApiConflictResponse({ description: 'Slug đã tồn tại.' })
  async createProduct(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Body() input: CreateStoreProductDto,
  ) {
    return {
      data: await this.storeAdminService.createProduct(
        requireUuid(farmId, 'farmId'),
        input,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Patch('products/:id')
  @ApiOperation({ summary: 'Sửa thông tin sản phẩm' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiConflictResponse({ description: 'Slug đã tồn tại.' })
  async updateProduct(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Body() input: UpdateStoreProductDto,
  ) {
    return {
      data: await this.storeAdminService.updateProduct(
        requireUuid(farmId, 'farmId'),
        requireUuid(id, 'id'),
        input,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(CATALOG_ROLE)
  @Patch('products/:id/status')
  @ApiOperation({
    summary: 'Đổi trạng thái sản phẩm',
    description:
      'PUBLISHED cần ít nhất một biến thể active gắn item và đơn vị đang hoạt động. Dùng ARCHIVED thay cho xóa.',
  })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiBadRequestResponse({
    description: 'Chưa có biến thể hợp lệ để xuất bản.',
  })
  async updateProductStatus(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Body() input: UpdateStoreProductStatusDto,
  ) {
    return {
      data: await this.storeAdminService.updateProductStatus(
        requireUuid(farmId, 'farmId'),
        requireUuid(id, 'id'),
        input.status,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(CATALOG_ROLE)
  @Post('products/:id/variants')
  @ApiOperation({ summary: 'Thêm biến thể (quy cách bán)' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiConflictResponse({ description: 'Item đã thuộc biến thể khác.' })
  async createVariant(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Body() input: CreateStoreVariantDto,
  ) {
    return {
      data: await this.storeAdminService.createVariant(
        requireUuid(farmId, 'farmId'),
        requireUuid(id, 'id'),
        input,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Patch('products/:id/variants/:variantId')
  @ApiOperation({ summary: 'Sửa biến thể; tắt bằng active=false' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiUuidParam('variantId', 'ID biến thể.')
  async updateVariant(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @Body() input: UpdateStoreVariantDto,
  ) {
    return {
      data: await this.storeAdminService.updateVariant(
        requireUuid(id, 'id'),
        requireUuid(variantId, 'variantId'),
        input,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Patch('products/:id/variants/:variantId/price')
  @ApiOperation({ summary: 'Cập nhật giá bán chung của biến thể' })
  async updateVariantPrice(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @Body() input: UpdateStoreVariantPriceDto,
  ) {
    return {
      data: await this.storeAdminService.updateVariant(
        requireUuid(id, 'id'),
        requireUuid(variantId, 'variantId'),
        { price: input.price },
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Post('products/:id/images')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: STORE_IMAGE_MAX_BYTES } }),
  )
  @ApiOperation({
    summary: 'Tải ảnh sản phẩm lên Cloudinary',
    description:
      'JPEG, PNG hoặc WebP, tối đa 10MB. Ảnh được thu về tối đa 2000px và lưu dạng WebP. Ảnh mới xếp cuối gallery.',
  })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        alt: { type: 'string', maxLength: 500 },
      },
    },
  })
  async addImage(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('alt') alt?: string,
  ) {
    return {
      data: await this.storeAdminService.addImage(
        requireUuid(id, 'id'),
        file,
        typeof alt === 'string' ? alt : '',
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Put('products/:id/images/order')
  @ApiOperation({ summary: 'Sắp xếp lại ảnh; ảnh đầu là ảnh đại diện' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  async reorderImages(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Body() input: ReorderStoreImagesDto,
  ) {
    return {
      data: await this.storeAdminService.reorderImages(
        requireUuid(id, 'id'),
        input.imageIds,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Patch('products/:id/images/:imageId')
  @ApiOperation({ summary: 'Sửa mô tả (alt) ảnh' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiUuidParam('imageId', 'ID ảnh.')
  async updateImage(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Param('imageId') imageId: string,
    @Body() input: UpdateStoreImageDto,
  ) {
    return {
      data: await this.storeAdminService.updateImage(
        requireUuid(id, 'id'),
        requireUuid(imageId, 'imageId'),
        input.alt,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(...STORE_MANAGE_ROLES)
  @Delete('products/:id/images/:imageId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xóa ảnh khỏi sản phẩm và Cloudinary' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiUuidParam('imageId', 'ID ảnh.')
  @ApiNoContentResponse({ description: 'Đã xóa.' })
  async deleteImage(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Param('imageId') imageId: string,
  ) {
    await this.storeAdminService.deleteImage(
      requireUuid(id, 'id'),
      requireUuid(imageId, 'imageId'),
      actorOf(farmId, auth),
    );
  }

  @Get('settings')
  @FarmRoles(...FARM_ADMIN_ROLES)
  @ApiOperation({
    summary: 'Cấu hình bán online của trại: kho bán, miền phục vụ',
  })
  async getSettings(@Query('farmId') farmId: string) {
    return {
      data: await this.storeAdminService.getSettings(
        requireUuid(farmId, 'farmId'),
      ),
    };
  }

  @Put('shipping-fees')
  @FarmRoles(CATALOG_ROLE)
  @ApiOperation({
    summary: 'Sửa phí giao hàng theo miền (dùng chung mọi trại)',
    description:
      'Chỉ ADMIN. Áp dụng cho đơn đặt sau khi lưu; đơn đã đặt giữ phí cũ. Mỗi lần lưu ghi một dòng lịch sử (SHIPPING_FEES_UPDATED) vào trại đang thao tác. Đọc phí hiện tại qua GET /store/shipping-fees.',
  })
  async updateShippingFees(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Body() input: UpdateStoreShippingFeesDto,
  ) {
    return {
      data: await this.storeAdminService.updateShippingFees(
        requireUuid(farmId, 'farmId'),
        auth.clerkUserId,
        input,
      ),
    };
  }

  @Get('sales-stock')
  @ApiOperation({
    summary:
      'Tồn bán hàng: tồn vật lý, đang giữ và khả dụng tại kho bán của trại',
  })
  async salesStock(@Query('farmId') farmId: string) {
    return {
      data: await this.storeAdminService.salesStock(
        requireUuid(farmId, 'farmId'),
      ),
    };
  }

  @Put('settings')
  @FarmRoles(...FARM_ADMIN_ROLES)
  @ApiOperation({
    summary: 'Lưu cấu hình bán online của trại',
    description:
      'Mỗi trại có đúng một kho bán. Bật bán cần kho bán và ít nhất một miền. Không đổi kho khi kho cũ còn đơn chưa hoàn tất.',
  })
  @ApiConflictResponse({ description: 'Kho bán cũ còn đơn chưa hoàn tất.' })
  async updateSettings(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Body() input: UpdateStoreSettingsDto,
  ) {
    return {
      data: await this.storeAdminService.updateSettings(
        requireUuid(farmId, 'farmId'),
        input,
        actorOf(farmId, auth),
      ),
    };
  }

  @Put('products/:id/variants/:variantId/item')
  @FarmRoles(...FARM_ADMIN_ROLES)
  @ApiOperation({
    summary: 'Chọn vật tư của trại cung cấp quy cách bán',
    description: 'Vật tư phải đang hoạt động và cùng đơn vị với quy cách.',
  })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiUuidParam('variantId', 'ID biến thể.')
  @ApiConflictResponse({ description: 'Vật tư đã gắn với quy cách khác.' })
  async setVariantItem(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @Body() input: SetStoreVariantItemDto,
  ) {
    return {
      data: await this.storeAdminService.setVariantItem(
        requireUuid(farmId, 'farmId'),
        requireUuid(id, 'id'),
        requireUuid(variantId, 'variantId'),
        input.itemId,
        actorOf(farmId, auth),
      ),
    };
  }

  @Delete('products/:id/variants/:variantId/item')
  @HttpCode(204)
  @FarmRoles(...FARM_ADMIN_ROLES)
  @ApiOperation({ summary: 'Ngừng cung cấp quy cách bán từ trại này' })
  @ApiUuidParam('id', 'ID sản phẩm.')
  @ApiUuidParam('variantId', 'ID biến thể.')
  @ApiNoContentResponse({ description: 'Đã gỡ.' })
  async removeVariantItem(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Param('variantId') variantId: string,
  ) {
    await this.storeAdminService.removeVariantItem(
      requireUuid(farmId, 'farmId'),
      requireUuid(id, 'id'),
      requireUuid(variantId, 'variantId'),
      actorOf(farmId, auth),
    );
  }

  @Get('items')
  @ApiOperation({
    summary: 'Tra cứu vật tư để gắn quy cách bán (chỉ mã, tên, đơn vị)',
  })
  @ApiPageQueries()
  @ApiSearchQuery()
  @ApiUuidQuery('unitId', 'Chỉ lấy vật tư cùng đơn vị với quy cách.')
  @ApiUuidQuery(
    'variantId',
    'Giữ lại vật tư đang gắn của quy cách này khi bật excludeMapped.',
  )
  lookupItems(
    @Query('farmId') farmId: string,
    @Query('search') search?: string,
    @Query('unitId') unitId?: string,
    @Query('variantId') variantId?: string,
    @Query('excludeMapped') excludeMapped?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.storeAdminService.lookupItems(requireUuid(farmId, 'farmId'), {
      search: normalizeSearch(search),
      unitId: unitId ? requireUuid(unitId, 'unitId') : undefined,
      variantId: variantId ? requireUuid(variantId, 'variantId') : undefined,
      excludeMapped: excludeMapped === 'true',
      ...parsePagination(page, pageSize),
    });
  }

  @Get('categories')
  @ApiOperation({ summary: 'Tất cả danh mục cửa hàng' })
  listCategories() {
    return this.storeAdminService.listCategories();
  }

  @FarmRoles(CATALOG_ROLE)
  @Post('categories')
  @ApiOperation({ summary: 'Tạo danh mục cửa hàng' })
  @ApiConflictResponse({ description: 'Slug đã tồn tại.' })
  async createCategory(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Body() input: CreateStoreCategoryDto,
  ) {
    return {
      data: await this.storeAdminService.createCategory(
        input,
        actorOf(farmId, auth),
      ),
    };
  }

  @FarmRoles(CATALOG_ROLE)
  @Patch('categories/:id')
  @ApiOperation({ summary: 'Sửa danh mục cửa hàng' })
  @ApiUuidParam('id', 'ID danh mục.')
  @ApiConflictResponse({ description: 'Slug đã tồn tại.' })
  async updateCategory(
    @Query('farmId') farmId: string,
    @CurrentAuth() auth: { clerkUserId: string },
    @Param('id') id: string,
    @Body() input: UpdateStoreCategoryDto,
  ) {
    return {
      data: await this.storeAdminService.updateCategory(
        requireUuid(id, 'id'),
        input,
        actorOf(farmId, auth),
      ),
    };
  }
}
