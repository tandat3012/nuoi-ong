import { parseDateRange } from '../../common/date-range';
import { TIMESERIES_MAX_DAYS } from '../dashboard/dashboard.service';

export const REPORT_METRICS = [
  'STOCK_MOVEMENT',
  'COST_SUMMARY',
  'TOP_MOVERS',
  'FARM_ALERTS',
  'STOCK_FORECAST',
  'LOT_EXPIRY_LIST',
  'MAINTENANCE_LIST',
  'SALES_SUMMARY',
  'COD_PENDING_LIST',
  'UNSUPPORTED',
] as const;
export type ReportMetric = (typeof REPORT_METRICS)[number];
export type TopDirection = 'INBOUND' | 'OUTBOUND' | 'CLOSING';
export type RankBy = 'VALUE' | 'QUANTITY';

/** What the model may answer; the API never trusts it beyond this shape. */
export const REPORT_FILTER_SCHEMA = {
  type: 'object',
  properties: {
    metric: { type: 'string', enum: [...REPORT_METRICS] },
    warehouse: { type: ['string', 'null'] },
    allWarehouses: { type: 'boolean' },
    item: { type: ['string', 'null'] },
    direction: {
      type: 'string',
      enum: ['INBOUND', 'OUTBOUND', 'CLOSING', 'NONE'],
    },
    rankBy: { type: 'string', enum: ['VALUE', 'QUANTITY', 'NONE'] },
    limit: { type: ['integer', 'null'] },
    comparePrevious: { type: 'boolean' },
    dateFrom: { type: ['string', 'null'] },
    dateTo: { type: ['string', 'null'] },
  },
  required: [
    'metric',
    'warehouse',
    'allWarehouses',
    'item',
    'direction',
    'rankBy',
    'limit',
    'comparePrevious',
    'dateFrom',
    'dateTo',
  ],
};

export type ReportFilters = {
  metric: ReportMetric;
  /** Words the user typed for the warehouse / item, unresolved; the web matches them. */
  warehouse: string | null;
  allWarehouses: boolean;
  item: string | null;
  direction: TopDirection | null;
  rankBy: RankBy | null;
  limit: number | null;
  comparePrevious: boolean;
  /** Both set or both null; null = no period or an invalid one. */
  dateFrom: string | null;
  dateTo: string | null;
};

export function reportFilterInstruction(today: string) {
  return [
    `Hôm nay là ${today} (giờ Việt Nam).`,
    'Bạn chuyển câu hỏi tiếng Việt về dữ liệu trang trại nuôi ong và cửa hàng thành bộ lọc JSON chuẩn xác.',
    'Chọn đúng một metric:',
    '- STOCK_MOVEMENT: hỏi nhập, xuất, chuyển kho, điều chỉnh hoặc tồn của một mặt hàng cụ thể trong một kỳ (tại một kho hoặc toàn trang trại).',
    '- COST_SUMMARY: hỏi chi phí mua hàng, chi phí bảo trì (nhân công/vật tư/khác), tổng chi phí, hoặc tổng giá trị / số phiếu nhập – xuất kho trong một kỳ.',
    '- TOP_MOVERS: hỏi top / những mặt hàng nào nhập nhiều nhất (direction=INBOUND), xuất nhiều nhất (direction=OUTBOUND), hoặc tồn kho lớn nhất (direction=CLOSING) trong một kỳ. rankBy=VALUE khi hỏi theo giá trị/tiền hoặc không nói rõ, rankBy=QUANTITY khi hỏi theo số lượng. limit là số lượng top (1..10) nếu người dùng nêu, ngược lại null.',
    '- FARM_ALERTS: hỏi tổng quan tình hình, số lượng cảnh báo hôm nay (tổng giá trị tồn, số mục dưới định mức, số lô sắp hết hạn, số tài sản bảo trì, đơn hôm nay/chờ xử lý). Không cần kỳ.',
    '- STOCK_FORECAST: hỏi dự báo sắp hết hàng, còn bao nhiêu ngày hết hàng, hoặc nên nhập thêm gì theo tốc độ xuất kho 30 ngày. Không cần kỳ; có thể kèm warehouse và limit.',
    '- LOT_EXPIRY_LIST: hỏi danh sách chi tiết các lô sắp hết hạn (trong 30 ngày) hoặc đã hết hạn (có thể kèm warehouse và limit). Không cần kỳ.',
    '- MAINTENANCE_LIST: hỏi danh sách chi tiết tài sản/thiết bị đang bảo trì, chờ nghiệm thu hoặc lịch bảo trì sắp tới (có thể kèm limit). Không cần kỳ.',
    '- SALES_SUMMARY: hỏi doanh thu bán hàng, số đơn hoàn thành/chờ xử lý/hủy, giá trị đơn trung bình, sản phẩm bán chạy, khách hàng mua nhiều nhất trong một kỳ.',
    '- COD_PENDING_LIST: hỏi danh sách đơn COD đã giao nhưng shipper chưa nộp tiền / chưa đối soát (có thể kèm limit). Không cần kỳ.',
    '- UNSUPPORTED: mọi câu hỏi ngoài 9 nhóm trên (chỉnh sửa dữ liệu, kiến thức nuôi ong chung, hỏi thông tin ngoài báo cáo).',
    'warehouse và item: chép nguyên cụm từ người dùng gõ cho kho và mặt hàng, bỏ chữ "kho" đứng đầu; không đoán, không tự thêm; không nhắc đến thì null.',
    'allWarehouses: true khi người dùng nói "toàn trang trại", "tất cả kho", "cả trại", "mọi kho" (và khi đó warehouse=null); ngược lại false.',
    'direction và rankBy: chỉ đặt cho TOP_MOVERS (nếu không phải TOP_MOVERS hoặc không rõ thì dùng "NONE").',
    'comparePrevious: true khi người dùng hỏi so sánh với kỳ trước ("so với tháng trước", "so với tuần trước", "so với kỳ trước", "tăng hay giảm bao nhiêu"); ngược lại false.',
    'dateFrom, dateTo: YYYY-MM-DD tính theo hôm nay (giờ Việt Nam): "hôm nay" = hôm nay..hôm nay; "hôm qua" = hôm qua..hôm qua; "tuần này" = thứ Hai tuần này..hôm nay; "N ngày qua" = N ngày kết thúc hôm nay; "tháng này"/"từ đầu tháng" = ngày 1 tháng này..hôm nay; "tháng trước" = trọn tháng trước; "tháng M" hoặc "tháng M/YYYY" = trọn tháng đó; "quý này" = ngày đầu quý hiện tại..hôm nay; "năm nay" = 01-01 năm nay..hôm nay. Nếu không nói kỳ thì cả hai đều null.',
    'Khi có "Ngữ cảnh câu hỏi trước": chỉ kế thừa các trường chưa đổi nếu câu mới là câu hỏi nối tiếp (ví dụ "còn tháng trước thì sao?", "riêng kho Cà Phê?", "so với kỳ trước?", "đổi sang số lượng?"); nếu câu mới chuyển sang chủ đề khác thì bỏ qua ngữ cảnh trước.',
  ].join('\n');
}

const text = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : null;

const METRIC_SET = new Set<string>(REPORT_METRICS);
const DIRECTIONS = new Set<TopDirection>(['INBOUND', 'OUTBOUND', 'CLOSING']);
const RANK_BYS = new Set<RankBy>(['VALUE', 'QUANTITY']);

function normalizeFiltersObject(
  data: Record<string, unknown>,
): ReportFilters | null {
  if (typeof data.metric !== 'string' || !METRIC_SET.has(data.metric))
    return null;
  let dateFrom = text(data.dateFrom);
  let dateTo = text(data.dateTo);
  try {
    parseDateRange(dateFrom ?? undefined, dateTo ?? undefined);
  } catch {
    dateFrom = dateTo = null;
  }
  if (
    !dateFrom ||
    !dateTo ||
    (Date.parse(dateTo) - Date.parse(dateFrom)) / 86_400_000 + 1 >
      TIMESERIES_MAX_DAYS
  )
    dateFrom = dateTo = null;
  const allWarehouses = data.allWarehouses === true;
  const direction =
    typeof data.direction === 'string' &&
    DIRECTIONS.has(data.direction as TopDirection)
      ? (data.direction as TopDirection)
      : null;
  const rankBy =
    typeof data.rankBy === 'string' && RANK_BYS.has(data.rankBy as RankBy)
      ? (data.rankBy as RankBy)
      : null;
  const limit =
    typeof data.limit === 'number' &&
    Number.isInteger(data.limit) &&
    data.limit >= 1
      ? Math.min(10, data.limit)
      : null;
  return {
    metric: data.metric as ReportMetric,
    warehouse: allWarehouses ? null : text(data.warehouse),
    allWarehouses,
    item: text(data.item),
    direction,
    rankBy,
    limit,
    comparePrevious: data.comparePrevious === true,
    dateFrom,
    dateTo,
  };
}

/** The model's JSON as filters; null when it is not the agreed shape. Bad or too long periods become null. */
export function parseReportFilters(raw: string): ReportFilters | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return normalizeFiltersObject(value as Record<string, unknown>);
}

/** Validates caller-supplied follow-up filter context; ignores UNSUPPORTED or malformed objects. */
export function sanitizePreviousFilters(value: unknown): ReportFilters | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const parsed = normalizeFiltersObject(value as Record<string, unknown>);
  if (!parsed || parsed.metric === 'UNSUPPORTED') return null;
  return parsed;
}
