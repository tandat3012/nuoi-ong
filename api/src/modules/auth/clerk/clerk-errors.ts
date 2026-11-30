import {
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';

// Clerk exceptions may contain credential requests; expose only our fixed messages/codes.
export function throwClerkError(error: unknown): never {
  const failure = error as { status?: number; errors?: { code?: string }[] };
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
      message:
        'Email này đã có tài khoản. Hãy sử dụng tài khoản hiện có.',
    });
  if (failure?.status === 400 || failure?.status === 422)
    throw new BadRequestException({
      code: 'INVALID_CREDENTIALS',
      message:
        'Hãy kiểm tra email và mật khẩu. Mật khẩu cần đáp ứng yêu cầu bảo mật khi đăng nhập.',
    });
  throw new ServiceUnavailableException({
    code: 'IDENTITY_UNAVAILABLE',
    message: 'Dịch vụ xác thực hiện chưa khả dụng. Vui lòng thử lại cùng yêu cầu này.',
  });
}
