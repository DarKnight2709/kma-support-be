import ExcelJS from 'exceljs';
import { DocumentHeader } from './excel-block.types';
import { BORDERS, COLOR, mergeAndStyle, richText } from './excel-style.utils';

function estimateWrappedRowHeight(text: string, charsPerLine: number, lineHeight = 16): number {
  const normalized = text.replace(/\r\n/g, '\n');
  const explicitLines = normalized.split('\n');
  const visualLines = explicitLines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  return Math.max(lineHeight, visualLines * lineHeight);
}

/**
 * Render the document header section.
 * Returns the next available row after the header.
 */
export function renderDocumentHeader(
  sheet: ExcelJS.Worksheet,
  header: DocumentHeader,
  startRow = 1,
  startCol = 1,
): number {
  const { totalCols } = header;
  const endCol = startCol + totalCols - 1;
  const midCol = Math.ceil(totalCols / 2); // column where right side starts

  let row = startRow;

  // ── Row 1: Institution name (left) | Republic title (right) ──────────────

  mergeAndStyle(sheet, row, startCol, row, midCol - 1, header.leftTop, {
    bold: true,
    hAlign: 'center',
    borders: BORDERS.noBorder(),
    fontSize: 12,
  });
  mergeAndStyle(sheet, row, midCol, row, endCol, header.rightTop, {
    bold: true,
    hAlign: 'center',
    borders: BORDERS.noBorder(),
    fontSize: 12,
  });
  row += 1;

  // ── Row 2: Department (left) | Slogan (right) ────────────────────────────

  mergeAndStyle(sheet, row, startCol, row, midCol - 1, header.leftSub, {
    bold: true,
    hAlign: 'center',
    borders: BORDERS.noBorder(),
  });
  mergeAndStyle(sheet, row, midCol, row, endCol, header.rightSub, {
    bold: true,
    hAlign: 'center',
    borders: BORDERS.noBorder(),
  });
  row += 1;

  // ── Row 3: Underline left | Date line (italic, right) ────────────────────

  if (header.dateLine) {
    mergeAndStyle(sheet, row, midCol, row, endCol, header.dateLine, {
      italic: true,
      hAlign: 'center',
      borders: BORDERS.noBorder(),
    });
  }
  row += 1;

  // ── Spacer row ────────────────────────────────────────────────────────────
  row += 1;

  // ── Main title ────────────────────────────────────────────────────────────
  mergeAndStyle(sheet, row, startCol, row, endCol, header.title, {
    bold: true,
    hAlign: 'center',
    wrapText: true,
    borders: BORDERS.noBorder(),
    fontSize: 14,
  });
  row += 1;

  // ── Subtitle ─────────────────────────────────────────────────────────────
  mergeAndStyle(sheet, row, startCol, row, endCol, header.subtitle, {
    bold: true,
    hAlign: 'center',
    wrapText: true,
    borders: BORDERS.noBorder(),
  });
  row += 1;

  // ── Legal note (red italic, multi-line) ───────────────────────────────────
  if (header.legalNote) {
    // Merged cells do not reliably auto-fit row height in Excel, so estimate height manually.
    sheet.getRow(row).height = estimateWrappedRowHeight(header.legalNote, 52, 18);
    mergeAndStyle(sheet, row, startCol, row, endCol, header.legalNote, {
      italic: true,
      fontColor: COLOR.RED,
      hAlign: 'center',
      vAlign: 'middle',
      wrapText: true,
      borders: BORDERS.noBorder(),
    });
    row += 1;
  }

  // ── Spacer ────────────────────────────────────────────────────────────────
  row += 1;

  // ── Personal fields ───────────────────────────────────────────────────────
  if (header.personalFields?.length) {
    // Group into pairs (2 per row unless fullWidth)
    let i = 0;
    while (i < header.personalFields.length) {
      const field = header.personalFields[i];
      const isFieldHighlighted = field.highlightValue ?? false;

      if (field.fullWidth) {
        // Full-width field
        const cellValue = richText([
          { text: field.label + ' ' },
          { text: field.value, color: isFieldHighlighted ? COLOR.RED : COLOR.BLACK },
        ]);
        mergeAndStyle(sheet, row, startCol, row, endCol, cellValue, {
          hAlign: 'left',
          borders: BORDERS.noBorder(),
        });
        i += 1;
      } else {
        // Left field
        const leftVal = richText([
          { text: field.label + ' ' },
          { text: field.value, color: isFieldHighlighted ? COLOR.RED : COLOR.BLACK },
        ]);
        mergeAndStyle(sheet, row, startCol, row, midCol - 1, leftVal, {
          hAlign: 'left',
          borders: BORDERS.noBorder(),
        });

        // Right field (if available and not fullWidth)
        const next = header.personalFields[i + 1];
        if (next && !next.fullWidth) {
          const isNextHighlighted = next.highlightValue ?? false;
          const rightVal = richText([
            { text: next.label + ' ' },
            { text: next.value, color: isNextHighlighted ? COLOR.RED : COLOR.BLACK },
          ]);
          mergeAndStyle(sheet, row, midCol, row, endCol, rightVal, {
            hAlign: 'left',
            borders: BORDERS.noBorder(),
          });
          i += 2;
        } else {
          i += 1;
        }
      }
      row += 1;
    }
  }

  return row;
}
