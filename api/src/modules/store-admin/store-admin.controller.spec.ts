import { ValidationPipe } from '@nestjs/common';
import {
  UpdateStoreVariantDto,
  UpdateStoreVariantPriceDto,
} from './dto/store-variant.dto';
import { FARM_ROLES_KEY } from '../auth/farm-access/farm-access.decorator';
import { StoreAdminController } from './store-admin.controller';

describe('StoreAdminController roles', () => {
  const roles = (handler: keyof StoreAdminController) =>
    Reflect.getMetadata(
      FARM_ROLES_KEY,
      Object.getOwnPropertyDescriptor(StoreAdminController.prototype, handler)!
        .value as object,
    ) as string[];

  // AC29 / D09: the delivery fee table is shared by every farm.
  it('lets only ADMIN change the shared delivery fees', () => {
    expect(roles('updateShippingFees')).toEqual(['ADMIN']);
  });

  it('still lets FARM_OWNER configure the sales of their own farm', () => {
    expect(roles('updateSettings')).toEqual(['ADMIN', 'FARM_OWNER']);
  });

  it('lets ADMIN, FARM_OWNER and STORE_MANAGER edit product info, variants, prices and images', () => {
    const storeManageRoles = ['ADMIN', 'FARM_OWNER', 'STORE_MANAGER'];
    expect(roles('updateProduct')).toEqual(storeManageRoles);
    expect(roles('updateVariant')).toEqual(storeManageRoles);
    expect(roles('updateVariantPrice')).toEqual(storeManageRoles);
    expect(roles('addImage')).toEqual(storeManageRoles);
    expect(roles('reorderImages')).toEqual(storeManageRoles);
    expect(roles('updateImage')).toEqual(storeManageRoles);
    expect(roles('deleteImage')).toEqual(storeManageRoles);
  });

  it('validates variant price updates', async () => {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const metadata = {
      type: 'body' as const,
      metatype: UpdateStoreVariantPriceDto,
    };
    await expect(
      pipe.transform({ price: '150000' }, metadata),
    ).resolves.toMatchObject({ price: '150000' });
    for (const price of ['-1', '1.5', '9007199254740992', 'x'])
      await expect(pipe.transform({ price }, metadata)).rejects.toThrow();
    await expect(
      pipe.transform({ price: '100', name: 'unauthorized' }, metadata),
    ).rejects.toThrow();
    await expect(pipe.transform({}, metadata)).rejects.toThrow();
  });

  it('validates UpdateStoreVariantDto including optional nullable imageId', async () => {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const metadata = {
      type: 'body' as const,
      metatype: UpdateStoreVariantDto,
    };
    const uuid = '11111111-1111-4111-8111-111111111111';
    await expect(
      pipe.transform({ name: 'Chai 500ml' }, metadata),
    ).resolves.toMatchObject({ name: 'Chai 500ml' });
    await expect(
      pipe.transform({ imageId: null }, metadata),
    ).resolves.toMatchObject({ imageId: null });
    await expect(
      pipe.transform({ imageId: uuid }, metadata),
    ).resolves.toMatchObject({ imageId: uuid });
    await expect(
      pipe.transform({ imageId: 'not-a-uuid' }, metadata),
    ).rejects.toThrow();
    await expect(pipe.transform({ imageId: '' }, metadata)).rejects.toThrow();
  });
});
