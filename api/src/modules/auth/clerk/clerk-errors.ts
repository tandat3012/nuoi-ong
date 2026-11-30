import {
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';

const credentialReasons = new Set([
  'form_password_length_too_short',
  'form_password_length_too_long',
  'form_password_size_in_bytes_exceeded',
  'form_password_no_lowercase',
  'form_password_no_uppercase',
  'form_password_no_number',
  'form_password_no_special_char',
  'form_password_not_strong_enough',
  'form_password_pwned',
  'form_password_compromised',
  'form_password_matches_identifier',
  'form_password_incorrect',
  'form_password_or_identifier_incorrect',
  'form_password_validation_failed',
  'form_new_password_matches_current',
  'form_param_format_invalid',
  'form_param_value_invalid',
  'form_param_nil',
  'form_email_address_blocked',
  'form_identifier_not_found',
  'not_allowed_access',
]);

// Clerk exceptions may contain credential requests; expose only our fixed messages/codes.
export function throwClerkError(error: unknown, editable = false): never {
  const failure = error as {
    status?: number;
    errors?: {
      code?: string;
      meta?: { paramName?: string; param_name?: string };
    }[];
  };
  const codes = Array.isArray(failure?.errors)
    ? failure.errors.map((item) => item?.code ?? '')
    : [];
  if (failure?.status === 429)
    throw new HttpException(
      { code: 'RATE_LIMITED', message: 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.' },
      429,
    );
  if (
    codes.some((code) =>
      [
        'form_identifier_exists',
        'form_param_unique',
        'identifier_already_exists',
      ].includes(code),
    )
  )
    throw new ConflictException({
      code: 'ACCOUNT_ALREADY_EXISTS',
      editable,
      field: 'email',
      message:
        'Email này đã có tài khoản. Hãy sử dụng tài khoản hiện có.',
    });
  if (failure?.status === 400 || failure?.status === 422) {
    const reason = codes.find((code) => credentialReasons.has(code));
    const detail = failure.errors?.find((item) => item.code === reason);
    const parameter = detail?.meta?.paramName ?? detail?.meta?.param_name;
    const field =
      parameter === 'email_address' ||
      parameter === 'email_address[0]' ||
      parameter === 'emailAddress'
        ? 'email'
        : parameter === 'password'
          ? 'initialPassword'
          : parameter === 'first_name'
            ? 'fullName'
            : undefined;
    throw new BadRequestException({
      code: 'INVALID_CREDENTIALS',
      reason,
      field,
      editable,
      message:
        'Hãy kiểm tra email và mật khẩu. Mật khẩu cần đáp ứng yêu cầu bảo mật khi đăng nhập.',
    });
  }
  throw new ServiceUnavailableException({
    code: 'IDENTITY_UNAVAILABLE',
    message: 'Dịch vụ xác thực hiện chưa khả dụng. Vui lòng thử lại cùng yêu cầu này.',
  });
}
