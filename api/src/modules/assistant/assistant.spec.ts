import {
  HttpException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { FARM_ROLES_KEY } from '../auth/farm-access/farm-access.decorator';
import { FarmAccessGuard } from '../auth/farm-access/farm-access.guard';
import {
  STORE_MANAGE_ROLES,
  WAREHOUSE_MANAGE_ROLES,
} from '../auth/farm-access/farm-role-groups';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import {
  parseReportFilters,
  REPORT_METRICS,
  reportFilterInstruction,
  sanitizePreviousFilters,
} from './report-filters';
import { ReportQuestionDto } from './report-question.dto';
import { QUESTIONS_PER_MINUTE, QuestionLimiter } from './question-limiter';

const answer = (filters: object) =>
  new Response(
    JSON.stringify({
      steps: [
        { type: 'thought' },
        {
          type: 'model_output',
          content: [{ type: 'text', text: JSON.stringify(filters) }],
        },
      ],
    }),
    { status: 200 },
  );

const filters = {
  metric: 'STOCK_MOVEMENT',
  warehouse: 'Cà Phê',
  allWarehouses: false,
  item: 'mật ong hoa cà phê',
  direction: null,
  rankBy: null,
  limit: null,
  comparePrevious: false,
  dateFrom: '2026-11-01',
  dateTo: '2026-11-27',
};

describe('parseReportFilters', () => {
  it('keeps a valid answer for every supported metric and comparePrevious flag', () => {
    for (const metric of REPORT_METRICS) {
      expect(
        parseReportFilters(
          JSON.stringify({
            ...filters,
            metric,
            direction: 'NONE',
            rankBy: 'NONE',
            comparePrevious: true,
          }),
        ),
      ).toEqual({
        ...filters,
        metric,
        comparePrevious: true,
      });
    }
  });

  it('clears warehouse when allWarehouses is true', () => {
    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          warehouse: 'Tất cả kho',
          allWarehouses: true,
        }),
      ),
    ).toMatchObject({ allWarehouses: true, warehouse: null });
  });

  it('normalizes direction, rankBy and clamps limit to 1..10', () => {
    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          metric: 'TOP_MOVERS',
          direction: 'OUTBOUND',
          rankBy: 'VALUE',
          limit: 15,
        }),
      ),
    ).toMatchObject({ direction: 'OUTBOUND', rankBy: 'VALUE', limit: 10 });

    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          metric: 'TOP_MOVERS',
          direction: 'UNKNOWN',
          rankBy: 'NONE',
          limit: 0,
        }),
      ),
    ).toMatchObject({ direction: null, rankBy: null, limit: null });

    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          metric: 'STOCK_FORECAST',
          limit: 3.5,
        }),
      ),
    ).toMatchObject({ limit: null });

    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          metric: 'LOT_EXPIRY_LIST',
          limit: 5,
        }),
      ),
    ).toMatchObject({ limit: 5 });
  });

  it('drops a period with a day that does not exist', () => {
    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          dateFrom: '2026-02-01',
          dateTo: '2026-02-30',
        }),
      ),
    ).toMatchObject({ dateFrom: null, dateTo: null, item: filters.item });
  });

  it('drops a reversed, half-open or longer than 366 days period', () => {
    for (const [dateFrom, dateTo] of [
      ['2026-11-27', '2026-11-01'],
      ['2026-11-01', null],
      ['2025-01-01', '2026-11-27'],
    ])
      expect(
        parseReportFilters(JSON.stringify({ ...filters, dateFrom, dateTo })),
      ).toMatchObject({ dateFrom: null, dateTo: null });
    expect(
      parseReportFilters(
        JSON.stringify({
          ...filters,
          dateFrom: '2025-11-27',
          dateTo: '2026-11-27',
        }),
      ),
    ).toMatchObject({ dateFrom: '2025-11-27' });
  });

  it('turns blank names into null and rejects other shapes', () => {
    expect(
      parseReportFilters(JSON.stringify({ ...filters, warehouse: '  ' })),
    ).toMatchObject({ warehouse: null });
    expect(parseReportFilters('not json')).toBeNull();
    expect(parseReportFilters('[]')).toBeNull();
    expect(
      parseReportFilters(JSON.stringify({ ...filters, metric: 'DROP' })),
    ).toBeNull();
  });

  it('tells the model today in Vietnam and describes all metrics', () => {
    const instruction = reportFilterInstruction('2026-11-27');
    expect(instruction).toContain('Hôm nay là 2026-11-27');
    for (const metric of REPORT_METRICS) {
      expect(instruction).toContain(metric);
    }
  });
});

describe('sanitizePreviousFilters', () => {
  it('keeps valid prior context and rejects UNSUPPORTED or invalid shapes', () => {
    expect(sanitizePreviousFilters(filters)).toEqual(filters);
    expect(
      sanitizePreviousFilters({ ...filters, metric: 'UNSUPPORTED' }),
    ).toBeNull();
    expect(sanitizePreviousFilters({ metric: 'BAD' })).toBeNull();
    expect(sanitizePreviousFilters(null)).toBeNull();
    expect(sanitizePreviousFilters('raw')).toBeNull();
  });
});

describe('ReportQuestionDto validation', () => {
  it('accepts valid previousFilters and rejects invalid metric or oversized strings', async () => {
    const valid = plainToInstance(ReportQuestionDto, {
      question: 'Còn tháng trước thì sao?',
      previousFilters: filters,
    });
    expect(await validate(valid)).toHaveLength(0);

    const invalidMetric = plainToInstance(ReportQuestionDto, {
      question: 'Còn tháng trước?',
      previousFilters: { ...filters, metric: 'UNKNOWN_METRIC' },
    });
    expect(await validate(invalidMetric)).not.toHaveLength(0);

    const oversizedWarehouse = plainToInstance(ReportQuestionDto, {
      question: 'Còn tháng trước?',
      previousFilters: { ...filters, warehouse: 'x'.repeat(121) },
    });
    expect(await validate(oversizedWarehouse)).not.toHaveLength(0);
  });
});

describe('AssistantService.reportFilters', () => {
  const service = new AssistantService();
  let fetchMock: jest.SpyInstance<
    ReturnType<typeof fetch>,
    Parameters<typeof fetch>
  >;
  let warnMock: jest.SpyInstance;
  const env = { ...process.env };
  beforeEach(() => {
    process.env.AI_API_KEY = 'test_key';
    delete process.env.AI_MODEL;
    fetchMock = jest.spyOn(globalThis, 'fetch');
    warnMock = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('sends the question with the Vietnam date and reads the model output', async () => {
    fetchMock.mockResolvedValueOnce(answer(filters));
    // 18:00 UTC on 26/11 is already 27/11 in Vietnam.
    await expect(
      service.reportFilters('hỏi', new Date('2026-11-26T18:00:00Z')),
    ).resolves.toEqual(filters);
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init!.body as string) as Record<string, unknown>;
    expect(body.model).toBe('gemini-3.5-flash-lite');
    expect(body.input).toBe('hỏi');
    expect(body.system_instruction).toContain('2026-11-27');
    expect((init!.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'test_key',
    );
  });

  it('includes sanitized previousFilters in input and ignores UNSUPPORTED context', async () => {
    fetchMock.mockResolvedValueOnce(answer(filters));
    await service.reportFilters(
      'Còn tháng trước?',
      new Date('2026-11-27T04:00:00Z'),
      filters,
    );
    const bodyWithCtx = JSON.parse(
      fetchMock.mock.calls[0][1]!.body as string,
    ) as { input: string };
    expect(bodyWithCtx.input).toContain('Ngữ cảnh câu hỏi trước');
    expect(bodyWithCtx.input).toContain('"metric":"STOCK_MOVEMENT"');
    expect(bodyWithCtx.input).toContain('Câu hỏi mới: Còn tháng trước?');

    fetchMock.mockResolvedValueOnce(answer(filters));
    await service.reportFilters('hỏi mới', new Date('2026-11-27T04:00:00Z'), {
      ...filters,
      metric: 'UNSUPPORTED',
    });
    const bodyNoCtx = JSON.parse(
      fetchMock.mock.calls[1][1]!.body as string,
    ) as { input: string };
    expect(bodyNoCtx.input).toBe('hỏi mới');
  });

  it('also reads the outputs response shape as fallback', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          outputs: [{ type: 'text', text: JSON.stringify(filters) }],
        }),
        { status: 200 },
      ),
    );
    await expect(service.reportFilters('hỏi')).resolves.toEqual(filters);
  });

  it('uses AI_MODEL when set', async () => {
    process.env.AI_MODEL = 'gemini-3.6-flash';
    fetchMock.mockResolvedValueOnce(answer(filters));
    await service.reportFilters('hỏi');
    expect(
      (
        JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as {
          model: string;
        }
      ).model,
    ).toBe('gemini-3.6-flash');
  });

  it('retries once on 503, not on 429', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(answer(filters));
    await expect(service.reportFilters('hỏi')).resolves.toEqual(filters);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    await expect(service.reportFilters('hỏi')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: Gemini HTTP 429, model=gemini-3.5-flash-lite',
    );
  });

  it('logs the provider error message without echoing the key or follow-up context', async () => {
    const question = 'Còn tháng trước?';
    const input = `Ngữ cảnh câu hỏi trước (chỉ kế thừa nếu câu mới là câu hỏi nối tiếp; bỏ qua nếu đổi chủ đề):\n${JSON.stringify(filters)}\n\nCâu hỏi mới: ${question}`;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            message: `User location is not supported. ${process.env.AI_API_KEY} ${input} ${question}`,
          },
        }),
        { status: 400 },
      ),
    );
    await expect(
      service.reportFilters(question, new Date(), filters),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: Gemini HTTP 400, model=gemini-3.5-flash-lite, detail="User location is not supported. [REDACTED] [REDACTED] [REDACTED]"',
    );
    const logs = JSON.stringify(warnMock.mock.calls);
    expect(logs).not.toContain(process.env.AI_API_KEY);
    expect(logs).not.toContain(question);
    expect(logs).not.toContain(filters.warehouse);
  });

  it.each(['not json', 'null', '{"error":{"message":42}}', '{}'])(
    'preserves the HTTP diagnosis when the error body is %s',
    async (body) => {
      fetchMock.mockResolvedValueOnce(new Response(body, { status: 400 }));
      await expect(service.reportFilters('hỏi')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(warnMock).toHaveBeenLastCalledWith(
        'AI_UNAVAILABLE: Gemini HTTP 400, model=gemini-3.5-flash-lite',
      );
    },
  );

  it('bounds and escapes provider messages so they cannot forge log lines', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            message: `Invalid request\n${'x'.repeat(600)} ${process.env.AI_API_KEY}`,
          },
        }),
        { status: 400 },
      ),
    );
    await expect(service.reportFilters('hỏi')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    const logged = (warnMock.mock.calls as [string][])[0][0];
    expect(logged).toContain('Invalid request\\n');
    expect(logged).not.toContain('\n');
    expect(logged).not.toContain(process.env.AI_API_KEY);
    expect(logged.length).toBeLessThan(600);
  });

  it('answers 503 AI_UNAVAILABLE without a key, on network errors and on bad output', async () => {
    const code = async () => {
      try {
        await service.reportFilters('hỏi');
      } catch (error) {
        return (
          (error as ServiceUnavailableException).getResponse() as {
            code: string;
          }
        ).code;
      }
    };
    delete process.env.AI_API_KEY;
    expect(await code()).toBe('AI_UNAVAILABLE');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: AI_API_KEY is missing',
    );

    process.env.AI_API_KEY = 'test_key';
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    expect(await code()).toBe('AI_UNAVAILABLE');
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: Gemini network request failed',
    );
    fetchMock.mockResolvedValueOnce(answer({ metric: 'X' }));
    expect(await code()).toBe('AI_UNAVAILABLE');
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: Gemini returned invalid report filters',
    );
    fetchMock.mockResolvedValueOnce(new Response('{"steps":[]}'));
    expect(await code()).toBe('AI_UNAVAILABLE');
  });

  it('logs timeouts and unreadable responses without logging secrets or the question', async () => {
    const question = 'private question';
    jest.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    fetchMock.mockRejectedValueOnce(
      new Error(`${process.env.AI_API_KEY} ${question}`),
    );
    await expect(service.reportFilters(question)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: Gemini request timed out after 15000ms',
    );

    fetchMock.mockResolvedValueOnce(new Response('not json'));
    await expect(service.reportFilters(question)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(warnMock).toHaveBeenLastCalledWith(
      'AI_UNAVAILABLE: Gemini response could not be read',
    );
    expect(JSON.stringify(warnMock.mock.calls)).not.toContain(
      process.env.AI_API_KEY,
    );
    expect(JSON.stringify(warnMock.mock.calls)).not.toContain(question);
  });
});

describe('AssistantController access', () => {
  const handler = Object.getOwnPropertyDescriptor(
    AssistantController.prototype,
    'reportFilters',
  )!.value as object;

  // The guard runs before the handler, so callers without report/store access never reach Gemini.
  it('allows warehouse and store manager roles behind FarmAccessGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
      FarmAccessGuard,
    );
    const roles = Reflect.getMetadata(FARM_ROLES_KEY, handler) as string[];
    for (const role of [...WAREHOUSE_MANAGE_ROLES, ...STORE_MANAGE_ROLES]) {
      expect(roles).toContain(role);
    }
    expect(roles).not.toContain('EMPLOYEE');
    expect(roles).not.toContain('GUEST');
    expect(roles).not.toContain('DELIVERY_STAFF');
    expect(roles).not.toContain('MAINTENANCE_STAFF');
  });
});

describe('QuestionLimiter', () => {
  it('allows 10 questions per member and farm in a sliding minute', () => {
    const limiter = new QuestionLimiter();
    for (let i = 0; i < QUESTIONS_PER_MINUTE; i += 1)
      limiter.take('user:farm', 1_000 + i);
    let response: { code: string; retryAfterSeconds: number } | undefined;
    try {
      limiter.take('user:farm', 30_000);
    } catch (error) {
      expect((error as HttpException).getStatus()).toBe(429);
      response = (error as HttpException).getResponse() as typeof response;
    }
    expect(response).toMatchObject({
      code: 'AI_RATE_LIMITED',
      retryAfterSeconds: 31,
    });
    // Another member, or the same member in another farm, is not affected.
    expect(() => limiter.take('other:farm', 30_000)).not.toThrow();
    expect(() => limiter.take('user:farm2', 30_000)).not.toThrow();
    // The oldest question leaves the window after a minute.
    expect(() => limiter.take('user:farm', 61_001)).not.toThrow();
  });
});
