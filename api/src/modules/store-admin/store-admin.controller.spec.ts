import { ValidationPipe } from '@nestjs/common';
import { UpdateStoreVariantPriceDto } from './dto/store-variant.dto';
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

  it('allows sales managers to change only the shared variant price', async () => {
    expect(roles('updateVariantPrice')).toEqual([
      'ADMIN',
      'FARM_OWNER',
      'STORE_MANAGER',
    ]);
    expect(roles('updateVariant')).toEqual(['ADMIN']);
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
});
