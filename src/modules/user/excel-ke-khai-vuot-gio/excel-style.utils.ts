import * as ExcelJS from 'exceljs';

export const COLOR = {
  WHITE: 'FFFFFFFF',
  BLACK: 'FF000000',
  RED: 'FFFF0000',
  DARK_RED: 'FFC00000',
  BLUE: 'FF0070C0',
  BLUE_DARK: 'FF17375E',
  HEADER_BG: 'FFD9D9D9',
  SUBTOTAL_BG: 'FFFFF2CC',
  GRAND_TOTAL_BG: 'FFFFE699',
  FINAL_TOTAL_BG: 'FFFFD966',
  SUMMARY_BG: 'FFDCE6F1',
  STATS_HEADER_BG: 'FFD9E1F2',
  BORDER: 'FF000000',
} as const;

const thin = (): ExcelJS.Border => ({ style: 'thin', color: { argb: COLOR.BORDER } });
const medium = (): ExcelJS.Border => ({ style: 'medium', color: { argb: COLOR.BORDER } });

export const BORDERS = {
  allThin: (): Partial<ExcelJS.Borders> => ({ top: thin(), bottom: thin(), left: thin(), right: thin() }),
  allMedium: (): Partial<ExcelJS.Borders> => ({ top: medium(), bottom: medium(), left: medium(), right: medium() }),
  topBottomMedium: (): Partial<ExcelJS.Borders> => ({ top: medium(), bottom: medium(), left: thin(), right: thin() }),
  noBorder: (): Partial<ExcelJS.Borders> => ({}),
  bottomOnly: (): Partial<ExcelJS.Borders> => ({ bottom: thin() }),
  bottomMedium: (): Partial<ExcelJS.Borders> => ({ bottom: medium() }),
};

export interface StyleOpts {
  bgColor?: string;
  fontColor?: string;
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
  hAlign?: ExcelJS.Alignment['horizontal'];
  vAlign?: ExcelJS.Alignment['vertical'];
  wrapText?: boolean;
  borders?: Partial<ExcelJS.Borders>;
  fontName?: string;
  underline?: boolean;
}

export function styleCell(cell: ExcelJS.Cell, opts: StyleOpts = {}): void {
  const {
    bgColor,
    fontColor = COLOR.BLACK,
    bold = false,
    italic = false,
    fontSize = 12,
    hAlign = 'center',
    vAlign = 'middle',
    wrapText = true,
    borders = BORDERS.allThin(),
    fontName = 'Times New Roman',
    underline = false,
  } = opts;

  if (bgColor) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
  }
  cell.font = { name: fontName, size: fontSize, bold, italic, color: { argb: fontColor }, underline };
  cell.alignment = { horizontal: hAlign, vertical: vAlign, wrapText };
  cell.border = borders as ExcelJS.Borders;
}

export function mergeAndStyle(
  sheet: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  value: ExcelJS.CellValue,
  opts: StyleOpts = {},
): ExcelJS.Cell {
  if (r1 !== r2 || c1 !== c2) sheet.mergeCells(r1, c1, r2, c2);
  const cell = sheet.getCell(r1, c1);
  cell.value = value;
  styleCell(cell, opts);
  return cell;
}

export function colLetter(col: number): string {
  let r = '';
  while (col > 0) {
    const rem = (col - 1) % 26;
    r = String.fromCharCode(65 + rem) + r;
    col = Math.floor((col - 1) / 26);
  }
  return r;
}

export function cellAddr(row: number, col: number): string {
  return `${colLetter(col)}${row}`;
}

export function sumFormula(cells: string[]): string {
  return `SUM(${cells.join(',')})`;
}

export function richText(
  parts: Array<{ text: string; bold?: boolean; italic?: boolean; color?: string; fontSize?: number }>,
): ExcelJS.CellRichTextValue {
  return {
    richText: parts.map((p) => ({
      text: p.text,
      font: {
        name: 'Times New Roman',
        size: p.fontSize ?? 12,
        bold: p.bold ?? false,
        italic: p.italic ?? false,
        color: { argb: p.color ?? COLOR.BLACK },
      },
    })),
  };
}
