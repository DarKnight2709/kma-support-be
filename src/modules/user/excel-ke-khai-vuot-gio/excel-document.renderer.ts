import ExcelJS from 'exceljs';
import { DocumentDef } from './excel-block.types';
import { renderDocumentHeader } from './excel-header.renderer';
import { renderBlockGroups } from './excel-block.renderer';
import { renderDocumentFooter } from './excel-footer.renderer';
import { EXCEL_GLOBAL_BLOCKS_LAYOUT } from './excel-global-layout.config';

/**
 * Render a complete document (header + all blocks + footer) onto a worksheet.
 * Returns the next available row after all content.
 */
export function renderDocument(sheet: ExcelJS.Worksheet, doc: DocumentDef, startRow = 1, startCol = 1): number {
  let row = startRow;

  // 1. Header
  row = renderDocumentHeader(sheet, doc.header, row, startCol);

  // ── Spacer before body ────────────────────────────────────────────────────
  row += 1;

  // 2. Block groups
  const results = renderBlockGroups(sheet, doc.groups, row, startCol, doc.rowGap ?? 0, EXCEL_GLOBAL_BLOCKS_LAYOUT);
  if (results.length) {
    row = results[results.length - 1].nextRow;
  }

  // 3. Spacer between body and footer
  row += 1;

  // 4. Footer
  row = renderDocumentFooter(sheet, doc.footer, row, startCol);

  return row;
}
