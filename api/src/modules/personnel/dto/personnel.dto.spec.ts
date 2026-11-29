import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  AddExistingAccountDto,
  CreatePersonnelAccountDto,
  WorkProfileDto,
} from './personnel.dto';

describe.each([
  WorkProfileDto,
  AddExistingAccountDto,
  CreatePersonnelAccountDto,
])('%s phone validation', (Dto) => {
  it.each([
    undefined,
    null,
    '',
    '   ',
    '0312345678',
    '0512345678',
    '0712345678',
    '0812345678',
    '0912345678',
    ' 0912345678 ',
  ])('accepts an optional or valid Vietnamese mobile number: %s', (phone) => {
    const errors = validateSync(plainToInstance(Dto, { phone }));
    expect(errors.filter((error) => error.property === 'phone')).toEqual([]);
  });

  it.each([
    '091234567',
    '09123456789',
    '+84912345678',
    '09123abc78',
    '091 234 5678',
    '0212345678',
    '1112345678',
    912345678,
  ])('rejects invalid phone input: %s', (phone) => {
    const errors = validateSync(plainToInstance(Dto, { phone }));
    expect(errors.some((error) => error.property === 'phone')).toBe(true);
  });
});
