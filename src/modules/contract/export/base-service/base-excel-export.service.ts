/* eslint-disable @typescript-eslint/no-require-imports */
import { BadRequestException, Logger } from '@nestjs/common';
import * as fs from 'fs';
import { generateSheetName } from 'src/shared/utils/generateSheetName';
import { formatDate, numberToVietnameseWords } from 'src/shared/utils/utils';
import XlsxTemplate = require('xlsx-template');

// ══════════════════════════════════════════════════════════════════════════════
// TẦNG 1 — BaseXlsxService
// Primitive: đọc template, substitute, generate buffer.
// Dùng được bởi bất kỳ service nào cần xuất Excel từ template.
// ══════════════════════════════════════════════════════════════════════════════

export abstract class BaseXlsxService {
  protected abstract readonly logger: Logger;

  /**
   * Đọc file template từ `templatePath`, trả về XlsxTemplate instance.
   * Ném BadRequestException nếu file không tồn tại.
   */
  protected loadTemplate(templatePath: string, label = 'Template'): XlsxTemplate {
    if (!fs.existsSync(templatePath)) {
      this.logger.error(`${label} không tồn tại: ${templatePath}`);
      throw new BadRequestException(`${label} không tồn tại`);
    }
    return new XlsxTemplate(fs.readFileSync(templatePath));
  }

  /** Substitute dữ liệu vào sheet rồi trả về Buffer. */
  protected generateBuffer(template: XlsxTemplate): Buffer {
    return Buffer.from(template.generate({ type: 'nodebuffer' }));
  }

  /**
   * Shorthand: tải template, substitute 1 sheet, trả về buffer.
   * Dùng khi workbook chỉ có đúng 1 sheet cần điền dữ liệu.
   */
  protected buildSingleSheetBuffer(templatePath: string, sheetName: string, data: object, label?: string): Buffer {
    const template = this.loadTemplate(templatePath, label);
    template.substitute(sheetName, data);
    return this.generateBuffer(template);
  }

  /** Format số tiền thành chữ tiếng Việt có viết hoa chữ đầu. */
  protected formatMoneyInWords(amount: number): string {
    const words = numberToVietnameseWords(amount);
    return `${words.charAt(0).toUpperCase() + words.slice(1)} chẵn.`;
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Shared types — dùng bởi tầng 2 và các subclass của nó
// ══════════════════════════════════════════════════════════════════════════════

/** Các trường bắt buộc có trên mọi row của phụ lục hợp đồng. */
export type BaseRowData = {
  stt: number;
  hoVaTen: string;
  soTiet: number;
  thoiGianThucHien: string;
  diaChi: string;
  hocVi: string;
  heSoLuong: number;
  mucThanhToan: number;
  thanhTien: number;
  tienThue: number;
  conLai: number;
};

export type SheetTotals = {
  tongSoTiet: number;
  tongTien: number;
  tongTienThue: number;
  tongTienConLai: number;
};

export type TransformedLecturerData<TRow extends BaseRowData> = {
  data: TRow[];
  startDate: string;
  endDate: string;
  contractNumber: string;
  liquidationNumber: string;
};

export type TemplateSheetData<TRow extends BaseRowData> = SheetTotals & {
  tongHop?: TRow[];
  phuLuc?: TRow[];
  tieuDe?: string;
  tongTienBangChu?: string;
};

// ══════════════════════════════════════════════════════════════════════════════
// TẦNG 2 — BaseExcelExportService
// Business: xây workbook phụ lục hợp đồng (copy sheet, substitute, tổng hợp).
// Chỉ dùng cho ExportAppendixService và ExportAppendixProjectService.
// ══════════════════════════════════════════════════════════════════════════════

export abstract class BaseExcelExportService<TRow extends BaseRowData> extends BaseXlsxService {
  protected abstract readonly templatePath: string;

  private readonly SHEET_NAME_TONG_HOP = 'Tổng hợp';
  private readonly SHEET_NAME_TEMPLATE = 'template';

  // ─── Tính tổng một mảng row ────────────────────────────────────────────────
  protected calcTotals(rows: TRow[]): SheetTotals {
    return {
      tongSoTiet: rows.reduce((s, r) => s + r.soTiet, 0),
      tongTien: rows.reduce((s, r) => s + r.thanhTien, 0),
      tongTienThue: rows.reduce((s, r) => s + r.tienThue, 0),
      tongTienConLai: rows.reduce((s, r) => s + r.conLai, 0),
    };
  }

  // ─── Xử lý trùng tên: trả về key duy nhất cho mỗi giảng viên ──────────────
  protected buildUniqueKey(baseName: string, nameCount: Map<string, number>): string {
    const count = nameCount.get(baseName) || 0;
    nameCount.set(baseName, count + 1);
    if (count === 0) return baseName;
    // 1 → 'A', 2 → 'B', …
    return `${baseName} (${String.fromCharCode(64 + count)})`;
  }

  // ─── Xây toàn bộ workbook phụ lục, trả về buffer ──────────────────────────
  protected buildWorkbook(transformedData: Map<string, TransformedLecturerData<TRow>>): Buffer {
    const template = this.loadTemplate(this.templatePath, 'Template phụ lục hợp đồng');
    const tongHopRows: TRow[] = [];

    for (const [lecturerName, lecturerData] of transformedData) {
      const sheetName1 = generateSheetName(`${lecturerName}_1`);
      const sheetName2 = generateSheetName(`${lecturerName}_2`);

      template.copySheet(this.SHEET_NAME_TEMPLATE, sheetName1);
      template.copySheet(this.SHEET_NAME_TEMPLATE, sheetName2);

      const phuLuc = lecturerData.data ?? [];
      tongHopRows.push(...phuLuc);

      const totals = this.calcTotals(phuLuc);
      const baseSheetData: TemplateSheetData<TRow> = {
        phuLuc,
        tongTienBangChu: this.formatMoneyInWords(totals.tongTien),
        ...totals,
      };

      template.substitute(sheetName1, {
        ...baseSheetData,
        tieuDe: this.buildContractTitle(lecturerData.contractNumber, lecturerData.startDate),
      });
      template.substitute(sheetName2, {
        ...baseSheetData,
        tieuDe: this.buildLiquidationTitle(lecturerData.liquidationNumber, lecturerData.endDate),
      });
    }

    template.substitute(this.SHEET_NAME_TONG_HOP, {
      tongHop: tongHopRows,
      ...this.calcTotals(tongHopRows),
    } satisfies TemplateSheetData<TRow>);

    template.deleteSheet(this.SHEET_NAME_TEMPLATE);
    return this.generateBuffer(template);
  }

  // ─── Helpers tiêu đề ──────────────────────────────────────────────────────
  private buildContractTitle(contractNumber: string, startDate: string): string {
    return `Hợp đồng số: ${contractNumber || '                 '} /HĐ-ĐT ${formatDate(startDate, 'text')}`;
  }

  private buildLiquidationTitle(liquidationNumber: string, endDate: string): string {
    return `Kèm theo biên bản nghiệm thu Hợp đồng số: ${liquidationNumber || '                 '}/HĐNT-ĐT ${formatDate(endDate, 'text')}`;
  }
}
