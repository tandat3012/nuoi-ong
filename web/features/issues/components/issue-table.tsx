import {
  ISSUE_STATUS_LABELS,
  type Issue,
} from "../types/issue";
import { Button } from '@/shared/components/ui/button';
import { documentCodeLabel } from "@/features/stock-documents";
import { ArrowRight, Calendar, Warehouse } from "lucide-react";
import { StockDocumentStatusBadge } from "@/features/stock-documents/stock-document-status-badge";
import { IssueTypeBadge } from "./issue-type-badge";

export function IssueTable({
  issues,
  onOpen,
}: {
  issues: Issue[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
      <table className="w-full min-w-[950px] text-left text-base">
        <caption className="sr-only">Danh sách phiếu xuất kho</caption>
        <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3.5">Mã phiếu</th>
            <th scope="col" className="px-4 py-3.5">Ngày xuất</th>
            <th scope="col" className="px-4 py-3.5">Kho nguồn</th>
            <th scope="col" className="px-4 py-3.5">Loại phiếu</th>
            <th scope="col" className="px-4 py-3.5">Trạng thái</th>
            <th scope="col" className="w-28 px-4 py-3.5 text-center">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {issues.map((issue) => {
            const code = documentCodeLabel(issue.issueCode, issue.id, "PX");

            return (
              <tr
                key={issue.id}
                onClick={() => onOpen(issue.id)}
                className="group cursor-pointer transition-colors hover:bg-muted/40 focus-within:bg-muted/40"
              >
                {/* Issue Code */}
                <td className="px-4 py-3">
                  <span className="rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                    {code}
                  </span>
                </td>

                {/* Issue Date */}
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{issue.issueDate ? issue.issueDate.split("-").reverse().join("/") : "—"}</span>
                  </div>
                </td>

                {/* Warehouse */}
                <td className="px-4 py-3">
                  {issue.warehouseName ? (
                    <div>
                      <div className="flex items-center gap-1 text-sm font-semibold text-foreground">
                        <Warehouse className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span>{issue.warehouseName}</span>
                      </div>
                      {issue.warehouseCode && (
                        <div className="pl-4 font-mono text-[0.8125rem] text-muted-foreground">
                          {issue.warehouseCode}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground italic">Không có thông tin kho</span>
                  )}
                </td>

                {/* Issue Type */}
                <td className="px-4 py-3">
                  <IssueTypeBadge type={issue.issueType} size="medium" />
                </td>

                {/* Status */}
                <td className="whitespace-nowrap px-4 py-3">
                  <StockDocumentStatusBadge
                    status={issue.status}
                    label={ISSUE_STATUS_LABELS[issue.status] ?? issue.status}
                    size="medium"
                  />
                </td>

                {/* Actions */}
                <td className="whitespace-nowrap px-4 py-3 text-center" onClick={(event) => event.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpen(issue.id)}
                    aria-label={`Chi tiết phiếu ${code}`}
                    className="h-9 gap-1 text-sm font-medium text-primary hover:bg-secondary/60"
                  >
                    <span>Chi tiết</span>
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
