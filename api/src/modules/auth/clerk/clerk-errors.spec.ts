import { HttpException } from '@nestjs/common';
import { throwClerkError } from './clerk-errors';

function response(status: number, codes: string[]) {
  try {
    throwClerkError({
      status,
      errors: codes.map((code) => ({
        code,
        message: 'private password',
        longMessage: 'private password',
        meta: { password: 'private password' },
      })),
    });
  } catch (error) {
    expect(error).toBeInstanceOf(HttpException);
    const failure = error as HttpException;
    expect(JSON.stringify(failure.getResponse())).not.toContain(
      'private password',
    );
    return { status: failure.getStatus(), body: failure.getResponse() };
  }
}

describe('throwClerkError', () => {
  it('marks only an explicitly rejected create as editable and exposes a safe field', () => {
    try {
      throwClerkError(
        {
          status: 422,
          errors: [
            {
              code: 'form_param_format_invalid',
              meta: { paramName: 'email_address' },
              message: 'private password',
            },
          ],
        },
        true,
      );
    } catch (error) {
      expect((error as HttpException).getResponse()).toMatchObject({
        editable: true,
        field: 'email',
        reason: 'form_param_format_invalid',
      });
      expect(
        JSON.stringify((error as HttpException).getResponse()),
      ).not.toContain('private password');
    }
    expect(response(422, ['form_password_pwned'])?.body).toMatchObject({
      editable: false,
    });
  });
  it.each([400, 422])(
    'preserves only a recognized credential reason for HTTP %i',
    (status) => {
      expect(
        response(status, ['unknown', 'form_password_pwned']),
      ).toMatchObject({
        status: 400,
        body: { code: 'INVALID_CREDENTIALS', reason: 'form_password_pwned' },
      });
      const fallback = response(status, ['private password']);
      expect(fallback?.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
      expect(fallback?.body).not.toHaveProperty('reason', 'private password');
    },
  );

  it('keeps duplicate-account and rate-limit handling ahead of credential errors', () => {
    expect(
      response(422, ['form_password_pwned', 'form_identifier_exists']),
    ).toMatchObject({
      status: 409,
      body: { code: 'ACCOUNT_ALREADY_EXISTS' },
    });
    expect(response(429, ['form_password_pwned'])).toMatchObject({
      status: 429,
      body: { code: 'RATE_LIMITED' },
    });
    expect(response(503, ['form_password_pwned'])).toMatchObject({
      status: 503,
      body: { code: 'IDENTITY_UNAVAILABLE' },
    });
  });
});
