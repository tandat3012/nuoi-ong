'use client';

import * as React from 'react';
import { ArrowRight, Warehouse, Building2, Calendar } from 'lucide-react';
import { RECEIPT_STATUS_LABELS, type Receipt } from '../types/receipt';
import { Button } from '@/shared/components/ui/button';
import { documentCodeLabel } from '@/features/stock-documents';
import { StockDocumentStatusBadge } from '@/features/stock-documents/stock-document-status-badge';

interface ReceiptTableProps {
  receipts: Receipt[];
  onOpen: (id: string) => void;
}

function formatReceiptDate(dateString: string) {
  try {
    const parts = dateString.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateString;
  } catch {
    return dateString;
  }
}

export function ReceiptTable({ receipts, onOpen }: ReceiptTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
      <table className="w-full min-w-[950px] text-left text-base">
        <caption className="sr-only">Danh sách phiếu nhập kho</caption>
        <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <tr>
            <th scope="col" className="w-[13%] px-4 py-3.5">Mã phiếu</th>
            <th scope="col" className="w-[13%] px-4 py-3.5">Ngày nhập</th>
            <th scope="col" className="w-[17%] px-4 py-3.5">Kho nhập</th>
            <th scope="col" className="w-[19%] px-4 py-3.5">Nhà cung cấp</th>
            <th scope="col" className="w-[17%] px-4 py-3.5">Trạng thái</th>
            <th scope="col" className="px-4 py-3.5">Ghi chú</th>
            <th scope="col" className="px-4 py-3.5 text-center w-28">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {receipts.map((receipt) => {
            const code = documentCodeLabel(receipt.receiptCode, receipt.id, 'PN');
            return (
              <tr
                key={receipt.id}
                onClick={() => onOpen(receipt.id)}
                className="group hover:bg-muted/40 transition-colors cursor-pointer"
              >
                {/* Receipt Code */}
                <td className="px-4 py-3">
                  <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-md bg-muted text-foreground border border-border/80 group-hover:border-primary/40 group-hover:text-primary transition-colors">
                    {code}
                  </span>
                </td>

                {/* Receipt Date */}
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-1.5 text-sm text-foreground font-medium">
                    <Calendar className="size-4 text-muted-foreground shrink-0" />
                    <span>{formatReceiptDate(receipt.receiptDate)}</span>
                  </div>
                </td>

                {/* Warehouse */}
                <td className="px-4 py-3">
                  {receipt.warehouseName ? (
                    <div>
                      <div className="font-semibold text-sm text-foreground flex items-center gap-1">
                        <Warehouse className="size-3.5 text-muted-foreground shrink-0" />
                        <span>{receipt.warehouseName}</span>
                      </div>
                      {receipt.warehouseCode && (
                        <div className="text-[0.8125rem] font-mono text-muted-foreground pl-4">
                          {receipt.warehouseCode}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                </td>

                {/* Supplier */}
                <td className="px-4 py-3">
                  {receipt.supplierName ? (
                    <div>
                      <div className="font-medium text-sm text-foreground flex items-center gap-1">
                        <Building2 className="size-3.5 text-muted-foreground shrink-0" />
                        <span>{receipt.supplierName}</span>
                      </div>
                      {receipt.supplierCode && (
                        <div className="text-[0.8125rem] font-mono text-muted-foreground pl-4">
                          {receipt.supplierCode}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                </td>

                {/* Status Semantic Badge */}
                <td className="whitespace-nowrap px-4 py-3">
                  <StockDocumentStatusBadge
                    status={receipt.status}
                    label={RECEIPT_STATUS_LABELS[receipt.status]}
                    size="medium"
                  />
                </td>

                {/* Note */}
                <td className="max-w-xs px-4 py-3 text-sm text-muted-foreground">
                  <span className="line-clamp-2" title={receipt.note ?? undefined}>
                    {receipt.note || '—'}
                  </span>
                </td>

                {/* Action */}
                <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpen(receipt.id)}
                    className="h-9 gap-1 text-sm font-medium text-primary hover:bg-secondary/60"
                    aria-label={`Chi tiết phiếu ${code}`}
                  >
                    <span>Chi tiết</span>
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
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
