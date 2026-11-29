import { BadRequestException, HttpException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AccountProvisioningService } from './account-provisioning.service';
import type { DatabaseService } from '../../db/database.service';
import type { PersonnelService } from './personnel.service';
import type { AuthService } from '../auth/accounts/auth.service';
import type { ClerkClient } from '@clerk/backend';

describe('account creation correction safety', () => {
  const input = {
    requestId: 'request',
    email: 'test@example.com',
    fullName: 'Test',
    initialPassword: 'not-a-real-password',
    roleCodes: ['EMPLOYEE'],
    warehouseIds: [],
  };
  const payload = {
    fullName: input.fullName,
    email: input.email,
    roleCodes: input.roleCodes,
    warehouseIds: [],
    employeeCode: null,
    jobTitle: null,
    phone: null,
    note: null,
  };

  function setup(existing: boolean) {
    const provision = {
      id: input.requestId,
      actorUserId: 'actor',
      farmId: 'farm',
      payloadHash: createHash('sha256')
        .update(JSON.stringify(payload))
        .digest('hex'),
      status: 'PENDING',
      clerkUserId: null,
    };
    const tx = {
      execute: jest.fn().mockResolvedValue({ rows: [{ locked: true }] }),
      select: () => ({
        from: () => ({
          where: () => ({ for: () => Promise.resolve([provision]) }),
        }),
      }),
    };
    const db = {
      select: () => ({
        from: () => ({
          where: () => Promise.resolve(existing ? [provision] : []),
        }),
      }),
      transaction: (action: (value: typeof tx) => unknown) => action(tx),
      update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
    };
    const personnel = {
      assertManager: jest.fn().mockResolvedValue({ userId: 'actor' }),
      validateCreation: jest.fn().mockResolvedValue(undefined),
    };
    const users = {
      getUserList: jest.fn().mockResolvedValue({ data: [] }),
      createUser: jest.fn(),
    };
    const service = new AccountProvisioningService(
      { db } as unknown as DatabaseService,
      personnel as unknown as PersonnelService,
      {
        limitCredentialAction: jest.fn().mockResolvedValue(undefined),
      } as unknown as AuthService,
      { users } as unknown as ClerkClient,
    );
    return { service, personnel, users };
  }

  it('allows correcting rejected profile data before identity creation', async () => {
    const { service, personnel, users } = setup(false);
    personnel.validateCreation.mockRejectedValue(
      new BadRequestException({ code: 'INVALID_WORKPLACE' }),
    );
    await expect(service.create('farm', 'actor', input)).rejects.toMatchObject({
      response: { editable: true, code: 'INVALID_WORKPLACE' },
    });
    expect(users.createUser).not.toHaveBeenCalled();
  });

  it('allows correction after Clerk definitively rejects account creation', async () => {
    const { service, users } = setup(true);
    users.createUser.mockRejectedValue({
      status: 422,
      errors: [{ code: 'form_password_pwned' }],
    });
    await expect(service.create('farm', 'actor', input)).rejects.toMatchObject({
      response: { editable: true, reason: 'form_password_pwned' },
    });
  });

  it.each(['lookup', 'create'])(
    'keeps uncertain %s results locked for recovery',
    async (stage) => {
      const { service, users } = setup(true);
      const failure =
        stage === 'lookup'
          ? { status: 422, errors: [{ code: 'form_param_value_invalid' }] }
          : { status: 503 };
      (stage === 'lookup'
        ? users.getUserList
        : users.createUser
      ).mockRejectedValue(failure);
      try {
        await service.create('farm', 'actor', input);
        throw new Error('Expected failure');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getResponse()).not.toMatchObject({
          editable: true,
        });
      }
    },
  );
});
