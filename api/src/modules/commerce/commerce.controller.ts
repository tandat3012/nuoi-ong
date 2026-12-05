import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { parsePagination } from '../../common/query-params';
import { ApiPageQueries } from '../../common/swagger-docs';
import { Public } from '../auth/clerk/public.decorator';
import { storeBankAccount } from '../payments/bank-account';
import { storeRegion } from '../../db/schema';
import { CartAvailabilityDto } from './dto/cart-availability.dto';
import { CommerceService, StoreRegion } from './commerce.service';

const REGION_QUERY = {
  name: 'region',
  required: false,
  enum: storeRegion.enumValues,
  description:
    'Miền giao hàng. Không có thì availability là REGION_REQUIRED hoặc OUT_OF_STOCK.',
};

function parseRegion(value: unknown): StoreRegion | undefined {
  if (value === undefined) return undefined;
  if (!storeRegion.enumValues.includes(value as StoreRegion))
    throw new BadRequestException(
      `region must be one of: ${storeRegion.enumValues.join(', ')}`,
    );
  return value as StoreRegion;
}

function parsePrice(value: string | undefined, field: string) {
  if (value === undefined) return undefined;

  const price = Number(value);
  if (
    typeof value !== 'string' ||
    !/^[0-9]+$/.test(value) ||
    !Number.isSafeInteger(price)
  ) {
    throw new BadRequestException(
      `${field} must be a non-negative safe integer in VND`,
    );
  }
  return price;
}

@Controller('store')
@ApiTags('Cửa hàng')
export class CommerceController {
  constructor(private readonly commerceService: CommerceService) {}

  @Get('products')
  @Public()
  @ApiOperation({ summary: 'Danh sách sản phẩm cửa hàng' })
  @ApiPageQueries()
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    description: 'Lọc theo slug danh mục cửa hàng.',
  })
  @ApiQuery({
    name: 'kind',
    required: false,
    enum: ['asset', 'stock'],
    description:
      'Lọc theo cách quản lý hàng bán được: asset gồm trackingMode ASSET; stock gồm QUANTITY hoặc LOT.',
  })
  @ApiQuery({
    name: 'q',
    required: false,
    type: String,
    description:
      'Tìm chuỗi con trong tên, không phân biệt hoa/thường, có phân biệt dấu. Trim, tối đa 100 ký tự; rỗng là không lọc.',
  })
  @ApiQuery({
    name: 'minPrice',
    required: false,
    type: String,
    description:
      'Giá bán tối thiểu (bao gồm), số nguyên VNĐ từ 0 đến 9007199254740991, chỉ gồm chữ số.',
  })
  @ApiQuery({
    name: 'maxPrice',
    required: false,
    type: String,
    description:
      'Giá bán tối đa (bao gồm), cùng định dạng minPrice và không nhỏ hơn minPrice.',
  })
  @ApiQuery({
    name: 'sort',
    required: false,
    enum: ['price_asc', 'price_desc'],
    description: 'Sắp xếp giá; giá bằng nhau theo id tăng dần.',
  })
  @ApiQuery({
    name: 'inStock',
    required: false,
    enum: ['true', 'false'],
    description:
      'Chỉ lấy sản phẩm đang còn hàng (theo miền nếu có chọn region).',
  })
  @ApiQuery(REGION_QUERY)
  @ApiOkResponse({
    description:
      'Sản phẩm công khai, bọc trong data và page. availability là nhãn theo miền, không lộ số tồn.',
  })
  @ApiBadRequestResponse({
    description: 'Tham số phân trang hoặc lọc không hợp lệ.',
  })
  listProducts(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('category') category?: string,
    @Query('kind') kind?: string,
    @Query('q') q?: unknown,
    @Query('minPrice') minPriceValue?: string,
    @Query('maxPrice') maxPriceValue?: string,
    @Query('sort') sort?: string,
    @Query('inStock') inStockValue?: unknown,
    @Query('region') region?: unknown,
  ) {
    if (
      category !== undefined &&
      (typeof category !== 'string' ||
        category.length > 100 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category))
    ) {
      throw new BadRequestException('category must be a valid slug');
    }
    if (kind !== undefined && kind !== 'asset' && kind !== 'stock') {
      throw new BadRequestException('kind must be one of: asset, stock');
    }

    if (q !== undefined && (typeof q !== 'string' || q.trim().length > 100)) {
      throw new BadRequestException(
        'q must be a string of at most 100 characters',
      );
    }
    if (sort !== undefined && sort !== 'price_asc' && sort !== 'price_desc') {
      throw new BadRequestException(
        'sort must be one of: price_asc, price_desc',
      );
    }
    if (
      inStockValue !== undefined &&
      inStockValue !== 'true' &&
      inStockValue !== 'false'
    ) {
      throw new BadRequestException('inStock must be true or false');
    }

    const minPrice = parsePrice(minPriceValue, 'minPrice');
    const maxPrice = parsePrice(maxPriceValue, 'maxPrice');
    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException('minPrice must not exceed maxPrice');
    }

    return this.commerceService.listProducts(parsePagination(page, pageSize), {
      region: parseRegion(region),
      category,
      kind: kind as 'asset' | 'stock' | undefined,
      q: q?.trim(),
      minPrice,
      maxPrice,
      sort,
      ...(inStockValue === 'true' ? { inStock: true } : {}),
    });
  }

  @Get('products/:slug')
  @Public()
  @ApiOperation({ summary: 'Chi tiết sản phẩm cửa hàng' })
  @ApiParam({ name: 'slug', description: 'Slug sản phẩm.', type: String })
  @ApiQuery(REGION_QUERY)
  @ApiQuery({
    name: 'quantity',
    required: false,
    type: Number,
    description:
      'Số bước bán khách định mua (1–10000, mặc định 1); quyết định AVAILABLE hay INSUFFICIENT_IN_REGION.',
  })
  @ApiOkResponse({
    description:
      'Sản phẩm công khai và các quy cách bán (id, name, price, inStock, availability), bọc trong data. Giá sản phẩm là giá thấp nhất, không thay thế giá quy cách.',
  })
  @ApiNotFoundResponse({ description: 'Không tìm thấy sản phẩm.' })
  async getProduct(
    @Param('slug') slug: string,
    @Query('region') region?: unknown,
    @Query('quantity') quantityValue?: unknown,
  ) {
    const quantity = quantityValue === undefined ? 1 : Number(quantityValue);
    if (
      typeof quantityValue === 'object' ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 10000
    )
      throw new BadRequestException(
        'quantity must be an integer from 1 to 10000',
      );
    return {
      data: await this.commerceService.getProduct(
        slug,
        parseRegion(region),
        quantity,
      ),
    };
  }

  @Post('cart/availability')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Kiểm tra giỏ hàng theo miền' })
  @ApiOkResponse({
    description:
      'canOrder khi một kho bán của miền đủ cả giỏ; lines là nhãn từng dòng; groups gợi ý tách đơn (variantId theo nhóm) khi canOrder=false.',
  })
  @ApiBadRequestResponse({ description: 'Giỏ hàng không hợp lệ.' })
  async cartAvailability(@Body() input: CartAvailabilityDto) {
    return {
      data: await this.commerceService.cartAvailability(
        input.region,
        input.items,
      ),
    };
  }

  @Get('categories')
  @Public()
  @ApiOperation({ summary: 'Danh sách danh mục cửa hàng' })
  @ApiPageQueries()
  @ApiOkResponse({ description: 'Danh mục cửa hàng, bọc trong data và page.' })
  @ApiBadRequestResponse({ description: 'Tham số phân trang không hợp lệ.' })
  listCategories(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.commerceService.listCategories(parsePagination(page, pageSize));
  }

  @Get('shipping-fees')
  @Public()
  @ApiOperation({ summary: 'Phí giao hàng theo miền' })
  @ApiOkResponse({
    description:
      'data là { NORTH, CENTRAL, SOUTH } dạng chuỗi VNĐ; server cộng đúng phí này vào đơn.',
  })
  async shippingFees() {
    return { data: await this.commerceService.shippingFees() };
  }

  @Get('payment-methods')
  @Public()
  @ApiOperation({ summary: 'Phương thức thanh toán đang mở' })
  @ApiOkResponse({
    description:
      'bankTransfer là null khi cửa hàng chưa cấu hình tài khoản nhận tiền.',
  })
  paymentMethods() {
    const account = storeBankAccount();
    return {
      data: {
        bankTransfer: account && {
          bankName: account.bankName,
          accountNumber: account.accountNumber,
          accountName: account.accountName,
        },
      },
    };
  }
}
