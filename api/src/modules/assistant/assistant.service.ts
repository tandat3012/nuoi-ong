import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { vietnamDate } from '../maintenance/maintenance-dates';
import {
  parseReportFilters,
  REPORT_FILTER_SCHEMA,
  reportFilterInstruction,
  sanitizePreviousFilters,
  type ReportFilters,
} from './report-filters';

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/interactions';
/** One budget for the first try and the retry. */
const TIMEOUT_MS = 15_000;

type InteractionResponse = {
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
  outputs?: { type?: string; text?: string }[];
};

const unavailable = () =>
  new ServiceUnavailableException({
    code: 'AI_UNAVAILABLE',
    message: 'Trợ lý tạm thời không phản hồi, hãy thử lại sau.',
  });

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  /** Gemini turns the question into report filters; it never sees farm data. */
  async reportFilters(
    question: string,
    now = new Date(),
    previousFilters?: unknown,
  ): Promise<ReportFilters> {
    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) {
      this.logger.warn('AI_UNAVAILABLE: AI_API_KEY is missing');
      throw unavailable();
    }
    const prev = sanitizePreviousFilters(previousFilters);
    const input = prev
      ? `Ngữ cảnh câu hỏi trước (chỉ kế thừa nếu câu mới là câu hỏi nối tiếp; bỏ qua nếu đổi chủ đề):\n${JSON.stringify(prev)}\n\nCâu hỏi mới: ${question}`
      : question;
    const model = process.env.AI_MODEL || 'gemini-3.5-flash-lite';
    const body = JSON.stringify({
      model,
      system_instruction: reportFilterInstruction(vietnamDate(now)),
      input,
      // One-shot request: nothing to continue, so Google need not keep the question.
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: REPORT_FILTER_SCHEMA,
      },
    });
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const call = () =>
      fetch(GEMINI_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body,
        signal,
      });
    let response: Response;
    try {
      response = await call();
      // 503 = model overloaded for a moment; 429 (quota) would not recover.
      if (response.status === 503) response = await call();
    } catch {
      this.logger.warn(
        signal.aborted
          ? 'AI_UNAVAILABLE: Gemini request timed out after 15000ms'
          : 'AI_UNAVAILABLE: Gemini network request failed',
      );
      throw unavailable();
    }
    if (!response.ok) {
      let detail = '';
      try {
        const data = (await response.json()) as {
          error?: { message?: unknown };
        } | null;
        if (typeof data?.error?.message === 'string') {
          let message = data.error.message;
          for (const sensitive of [apiKey, input, question]) {
            message = message.replaceAll(sensitive, '[REDACTED]');
          }
          detail = `, detail=${JSON.stringify(message.slice(0, 500))}`;
        }
      } catch {
        // Preserve the HTTP diagnosis when Google's error body cannot be read.
      }
      this.logger.warn(
        `AI_UNAVAILABLE: Gemini HTTP ${response.status}, model=${model}${detail}`,
      );
      throw unavailable();
    }
    let raw: string | undefined;
    try {
      const data = (await response.json()) as InteractionResponse;
      raw =
        data.steps
          ?.find((step) => step.type === 'model_output')
          ?.content?.find((part) => part.type === 'text')?.text ??
        data.outputs?.find((output) => output.type === 'text')?.text;
    } catch {
      this.logger.warn('AI_UNAVAILABLE: Gemini response could not be read');
      throw unavailable();
    }
    const filters = raw ? parseReportFilters(raw) : null;
    if (!filters) {
      this.logger.warn(
        'AI_UNAVAILABLE: Gemini returned invalid report filters',
      );
      throw unavailable();
    }
    return filters;
  }
}
