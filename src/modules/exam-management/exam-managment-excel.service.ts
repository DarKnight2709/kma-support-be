import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';

// ============================================================
// Types
// ============================================================

export interface SanLuongDeThi {
  'Đơn vị': string | null;
  'Mã CBGV': string | null;
  'Họ đệm': string | null;
  Tên: string | null;
  'Mã môn thi': string | null;
  'Tên môn thi': string | null;
  'Số đề': number | null;
  'Hệ số': number | null;
  'Số giờ chuẩn': number | null;
}

export interface SanLuongCoiThi {
  'Đơn vị': string | null;
  'Mã CBGV': string | null;
  'Họ đệm': string | null;
  Tên: string | null;
  'Ngày thi': string | null;
  'Ca thi': string | null;
  'Phòng thi': string | null;
  'Số giờ chuẩn': number | null;
}

export interface SanLuongChamThi {
  'Đơn vị': string | null;
  'Mã CBGV': string | null;
  'Họ đệm': string | null;
  Tên: string | null;
  'Mã môn thi': string | null;
  'Tên môn thi': string | null;
  'Vai trò': string | null;
  'Số bài/phách': number | null;
  'Hệ số': number | null;
  'Số giờ chuẩn': number | null;
}

export interface ParsedExcelResult {
  'Sản lượng đề thi': SanLuongDeThi[];
  'Sản lượng coi thi': SanLuongCoiThi[];
  'Sản lượng chấm thi': SanLuongChamThi[];
}

// ============================================================
// Config
// ============================================================

type CellValue = string | number | boolean | null;

interface SheetConfig {
  headerRow: number;
  startCol: number;
  // normalized header → canonical field name
  headerMap: Record<string, string>;
}

// normalize rồi dùng làm key, value là tên field canonical
const DE_THI_HEADER_MAP: Record<string, string> = {
  'don vi': 'Đơn vị',
  'ma cbgv': 'Mã CBGV',
  'ho dem': 'Họ đệm',
  ten: 'Tên',
  'ma mon thi': 'Mã môn thi',
  'ten mon thi': 'Tên môn thi',
  'so de': 'Số đề',
  'he so': 'Hệ số',
  'so gio chuan': 'Số giờ chuẩn',
};

const COI_THI_HEADER_MAP: Record<string, string> = {
  'don vi': 'Đơn vị',
  'ma cbgv': 'Mã CBGV',
  'ho dem': 'Họ đệm',
  ten: 'Tên',
  'ngay thi': 'Ngày thi',
  'ca thi': 'Ca thi',
  'phong thi': 'Phòng thi',
  'so gio chuan': 'Số giờ chuẩn',
};

const CHAM_THI_HEADER_MAP: Record<string, string> = {
  'don vi': 'Đơn vị',
  'ma cbgv': 'Mã CBGV',
  'ho dem': 'Họ đệm',
  ten: 'Tên',
  'ma mon thi': 'Mã môn thi',
  'ten mon thi': 'Tên môn thi',
  'vai tro': 'Vai trò',
  'so bai/phach': 'Số bài/phách',
  'he so': 'Hệ số',
  'so gio chuan': 'Số giờ chuẩn',
};

const SHEET_CONFIG: Record<string, SheetConfig & { outputKey: keyof ParsedExcelResult }> = {
  'san luong de thi': { headerRow: 3, startCol: 1, headerMap: DE_THI_HEADER_MAP, outputKey: 'Sản lượng đề thi' },
  'san luong coi thi': { headerRow: 3, startCol: 1, headerMap: COI_THI_HEADER_MAP, outputKey: 'Sản lượng coi thi' },
  'san luong cham thi': { headerRow: 3, startCol: 1, headerMap: CHAM_THI_HEADER_MAP, outputKey: 'Sản lượng chấm thi' },
};

// ============================================================
// Service
// ============================================================

@Injectable()
export class ExamManagmentExcelService {
  async parseExcelFile(fileBuffer: Buffer): Promise<ParsedExcelResult> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.read(Readable.from(fileBuffer));

    const result: ParsedExcelResult = {
      'Sản lượng đề thi': [],
      'Sản lượng coi thi': [],
      'Sản lượng chấm thi': [],
    };

    workbook.eachSheet((sheet) => {
      const config = SHEET_CONFIG[this.normalize(sheet.name)];
      if (!config) return;

      const rows = this.parseSheet(sheet, config);

      switch (config.outputKey) {
        case 'Sản lượng đề thi':
          result['Sản lượng đề thi'] = rows.map(this.mapDeThi);
          break;
        case 'Sản lượng coi thi':
          result['Sản lượng coi thi'] = rows.map(this.mapCoiThi);
          break;
        case 'Sản lượng chấm thi':
          result['Sản lượng chấm thi'] = rows.map(this.mapChamThi);
          break;
      }
    });

    return result;
  }

  // ── Mappers ────────────────────────────────────────────────

  private mapDeThi = (row: Record<string, CellValue>): SanLuongDeThi => ({
    'Đơn vị': this.asString(row['Đơn vị']),
    'Mã CBGV': this.asString(row['Mã CBGV']),
    'Họ đệm': this.asString(row['Họ đệm']),
    Tên: this.asString(row['Tên']),
    'Mã môn thi': this.asString(row['Mã môn thi']),
    'Tên môn thi': this.asString(row['Tên môn thi']),
    'Số đề': this.asNumber(row['Số đề']),
    'Hệ số': this.asNumber(row['Hệ số']),
    'Số giờ chuẩn': this.asNumber(row['Số giờ chuẩn']),
  });

  private mapCoiThi = (row: Record<string, CellValue>): SanLuongCoiThi => ({
    'Đơn vị': this.asString(row['Đơn vị']),
    'Mã CBGV': this.asString(row['Mã CBGV']),
    'Họ đệm': this.asString(row['Họ đệm']),
    Tên: this.asString(row['Tên']),
    'Ngày thi': this.asString(row['Ngày thi']),
    'Ca thi': this.asString(row['Ca thi']),
    'Phòng thi': this.asString(row['Phòng thi']),
    'Số giờ chuẩn': this.asNumber(row['Số giờ chuẩn']),
  });

  private mapChamThi = (row: Record<string, CellValue>): SanLuongChamThi => ({
    'Đơn vị': this.asString(row['Đơn vị']),
    'Mã CBGV': this.asString(row['Mã CBGV']),
    'Họ đệm': this.asString(row['Họ đệm']),
    Tên: this.asString(row['Tên']),
    'Mã môn thi': this.asString(row['Mã môn thi']),
    'Tên môn thi': this.asString(row['Tên môn thi']),
    'Vai trò': this.asString(row['Vai trò']),
    'Số bài/phách': this.asNumber(row['Số bài/phách']),
    'Hệ số': this.asNumber(row['Hệ số']),
    'Số giờ chuẩn': this.asNumber(row['Số giờ chuẩn']),
  });

  // ── Core parse ─────────────────────────────────────────────

  private parseSheet(sheet: ExcelJS.Worksheet, config: SheetConfig): Record<string, CellValue>[] {
    const { headerRow, startCol, headerMap } = config;
    // index → canonical field name (chỉ những col có trong headerMap)
    const colIndexToField = new Map<number, string>();
    const rows: Record<string, CellValue>[] = [];

    sheet.eachRow((row, rowNum) => {
      if (rowNum < headerRow) return;

      if (rowNum === headerRow) {
        row.eachCell({ includeEmpty: true }, (cell, colNum) => {
          if (colNum < startCol) return;
          const raw = String(this.extractCellValue(cell) ?? '');
          const canonical = headerMap[this.normalize(raw)];
          if (canonical) colIndexToField.set(colNum, canonical);
        });
        return;
      }

      const obj: Record<string, CellValue> = {};
      let hasValue = false;

      row.eachCell({ includeEmpty: true }, (cell, colNum) => {
        const field = colIndexToField.get(colNum);
        if (!field) return;
        const val = this.extractCellValue(cell);
        obj[field] = val;
        if (val !== null) hasValue = true;
      });

      if (hasValue) rows.push(obj);
    });

    return rows;
  }

  // ── Helpers ────────────────────────────────────────────────

  private extractCellValue(cell: ExcelJS.Cell): CellValue {
    const v = cell.value;
    if (v === null || v === undefined) return null;
    if (typeof v === 'object' && 'richText' in v) {
      return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join('');
    }
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'object' && 'result' in v) {
      return ((v as ExcelJS.CellFormulaValue).result as CellValue) ?? null;
    }
    return v as CellValue;
  }

  private asString(v: CellValue): string | null {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s === '' ? null : s;
  }

  private asNumber(v: CellValue): number | null {
    if (v === null || v === undefined) return null;
    const n = Number(v);
    return isNaN(n) ? null : n;
  }

  /** Normalize để so sánh không phân biệt hoa/thường, dấu, khoảng trắng thừa */
  private normalize(text: string): string {
    return text
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ');
  }
}
