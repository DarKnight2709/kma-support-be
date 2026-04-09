import ExcelJS from 'exceljs';
import { DocumentFooter } from './excel-block.types';
import { BORDERS, COLOR, mergeAndStyle, styleCell } from './excel-style.utils';

// ── Section E: Summary rows ───────────────────────────────────────────────────

function renderSummarySection(
  sheet: ExcelJS.Worksheet,
  footer: DocumentFooter,
  startRow: number,
  startCol: number,
): number {
  const { summarySection, totalCols } = footer;
  if (!summarySection) return startRow;

  const endCol = startCol + totalCols - 1;
  let row = startRow;

  // Section title
  mergeAndStyle(sheet, row, startCol, row, endCol, summarySection.title, {
    bold: true,
    hAlign: 'left',
    borders: BORDERS.noBorder(),
    fontSize: 12,
  });
  row += 1;

  // Header row for the summary table
  const summaryHeaders = ['TT', 'Nội dung công việc', 'Số tiết', 'Lý do giảm trừ tại mục IV'];
  summaryHeaders.forEach((h, i) => {
    if (startCol + i <= endCol) {
      const cell = sheet.getCell(row, startCol + i);
      cell.value = h;
      styleCell(cell, { bgColor: COLOR.HEADER_BG, bold: true, hAlign: 'center', wrapText: true });
    }
  });
  row += 1;

  // Data rows
  for (const r of summarySection.rows) {
    // TT cell
    const ttCell = sheet.getCell(row, startCol);
    ttCell.value = r.tt;
    styleCell(ttCell, {
      bold: r.bold,
      fontColor: r.fontColor,
      hAlign: 'center',
      bgColor: r.bgColor,
    });

    // Label cell (spans cols 2)
    const labelCell = sheet.getCell(row, startCol + 1);
    labelCell.value = r.label;
    styleCell(labelCell, {
      bold: r.bold,
      fontColor: r.fontColor,
      hAlign: 'left',
      wrapText: true,
      bgColor: r.bgColor,
    });

    // Value cell
    const valCell = sheet.getCell(row, startCol + 2);
    if (typeof r.value === 'object' && 'formula' in r.value) {
      valCell.value = { formula: r.value.formula } as ExcelJS.CellFormulaValue;
    } else {
      valCell.value = r.value as ExcelJS.CellValue;
    }
    valCell.numFmt = '#,##0.00';
    styleCell(valCell, {
      bold: r.bold ?? true,
      fontColor: r.fontColor ?? COLOR.BLUE,
      hAlign: 'center',
      bgColor: r.bgColor,
    });

    // Note cell (spans remaining cols)
    if (startCol + 3 <= endCol) {
      const noteCell = sheet.getCell(row, startCol + 3);
      noteCell.value = (r.note ?? null) as ExcelJS.CellValue;
      styleCell(noteCell, { hAlign: 'left', bgColor: r.bgColor });
    }

    row += 1;
  }

  // Spacer
  row += 2;

  return row;
}

// ── Section F: Stats table ────────────────────────────────────────────────────

function renderStatsTable(
  sheet: ExcelJS.Worksheet,
  footer: DocumentFooter,
  startRow: number,
  startCol: number,
): number {
  const { statsTable, totalCols } = footer;
  if (!statsTable) return startRow;

  const endCol = startCol + totalCols - 1;
  let row = startRow;

  // Section title
  mergeAndStyle(sheet, row, startCol, row, endCol, statsTable.title, {
    bold: true,
    hAlign: 'left',
    borders: BORDERS.noBorder(),
    fontSize: 12,
  });
  row += 1;

  // Header row
  statsTable.columns.forEach((col, i) => {
    const cell = sheet.getCell(row, startCol + i);
    cell.value = col.label;
    styleCell(cell, {
      bgColor: COLOR.STATS_HEADER_BG,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      wrapText: true,
    });
  });
  row += 1;

  // Data rows
  for (const r of statsTable.rows) {
    r.values.forEach((val, i) => {
      const cell = sheet.getCell(row, startCol + i);
      if (val !== null && typeof val === 'object' && 'formula' in val) {
        cell.value = { formula: val.formula } as ExcelJS.CellFormulaValue;
      } else {
        cell.value = (val ?? null) as ExcelJS.CellValue;
      }
      cell.numFmt = i >= 1 ? '#,##0.00' : '0';
      styleCell(cell, {
        bold: r.bold,
        fontColor: r.fontColor ?? COLOR.BLACK,
        hAlign: i === 0 ? (statsTable.columns[i]?.align ?? 'left') : 'center',
        bgColor: r.bgColor,
        wrapText: true,
      });
    });
    row += 1;
  }

  // Totals row
  if (statsTable.totalsRow) {
    const r = statsTable.totalsRow;
    r.values.forEach((val, i) => {
      const cell = sheet.getCell(row, startCol + i);
      if (val !== null && typeof val === 'object' && 'formula' in val) {
        cell.value = { formula: val.formula } as ExcelJS.CellFormulaValue;
      } else {
        cell.value = (val ?? null) as ExcelJS.CellValue;
      }
      cell.numFmt = i >= 1 ? '#,##0.00' : '';
      styleCell(cell, {
        bold: true,
        fontColor: r.fontColor ?? COLOR.BLACK,
        hAlign: i === 0 ? 'left' : 'center',
        bgColor: r.bgColor ?? COLOR.SUBTOTAL_BG,
      });
    });
    row += 1;
  }

  row += 1; // spacer
  return row;
}

// ── Signature block ────────────────────────────────────────────────────────────

function renderSignatures(
  sheet: ExcelJS.Worksheet,
  footer: DocumentFooter,
  startRow: number,
  startCol: number,
): number {
  const { signatures, totalCols } = footer;
  if (!signatures?.length) return startRow;

  const endCol = startCol + totalCols - 1;
  let row = startRow;
  const sigCount = signatures.length;
  const colsPerSig = Math.floor(totalCols / sigCount);

  // Titles row
  signatures.forEach((sig, i) => {
    const c1 = startCol + i * colsPerSig;
    const c2 = i === sigCount - 1 ? endCol : c1 + colsPerSig - 1;
    mergeAndStyle(sheet, row, c1, row, c2, sig.title, {
      bold: true,
      hAlign: 'center',
      borders: BORDERS.noBorder(),
    });
  });
  row += 1;

  // Subtitle (e.g. "ký, ghi rõ họ tên")
  signatures.forEach((sig, i) => {
    if (!sig.subtitle) return;
    const c1 = startCol + i * colsPerSig;
    const c2 = i === sigCount - 1 ? endCol : c1 + colsPerSig - 1;
    mergeAndStyle(sheet, row, c1, row, c2, sig.subtitle, {
      italic: true,
      hAlign: 'center',
      borders: BORDERS.noBorder(),
    });
  });
  row += 1;

  // Blank rows for signature space
  row += 4;

  // Names row
  signatures.forEach((sig, i) => {
    if (!sig.name) return;
    const c1 = startCol + i * colsPerSig;
    const c2 = i === sigCount - 1 ? endCol : c1 + colsPerSig - 1;
    mergeAndStyle(sheet, row, c1, row, c2, sig.name, {
      bold: true,
      hAlign: 'center',
      borders: BORDERS.noBorder(),
    });
  });
  row += 1;

  return row;
}

// ── Main footer renderer ──────────────────────────────────────────────────────

export function renderDocumentFooter(
  sheet: ExcelJS.Worksheet,
  footer: DocumentFooter,
  startRow: number,
  startCol = 1,
): number {
  let row = startRow;
  row = renderSummarySection(sheet, footer, row, startCol);
  row = renderStatsTable(sheet, footer, row, startCol);
  row = renderSignatures(sheet, footer, row, startCol);
  return row;
}
