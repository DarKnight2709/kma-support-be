import ExcelJS from 'exceljs';
import {
  BlockDef,
  BlockGroupDef,
  BlocksLayoutConfig,
  BlockTitleDef,
  ColumnDef,
  RenderContext,
  SectionDef,
  SectionRow,
} from './excel-block.types';
import { BORDERS, cellAddr, COLOR, mergeAndStyle, richText, styleCell, sumFormula } from './excel-style.utils';

// ── helpers ───────────────────────────────────────────────────────────────────

function numericColIndexes(columns: ColumnDef[]): number[] {
  const explicit = columns
    .map((c, i) => ({ c, i }))
    .filter((x) => x.c.includeInSubtotal)
    .map((x) => x.i);
  if (explicit.length) return explicit;

  const marked = columns
    .map((c, i) => ({ c, i }))
    .filter((x) => x.c.isNumeric)
    .map((x) => x.i);
  return marked.length ? marked : [columns.length - 1];
}

function numericNumFmt(column?: ColumnDef): string | undefined {
  if (!column || !column.isNumeric) return undefined;
  const decimals = Math.max(0, column.numericFormat?.decimalPlaces ?? 2);
  const useThousands = column.numericFormat?.useThousandsSeparator ?? true;
  const intPart = useThousands ? '#,##0' : '0';
  return decimals === 0 ? intPart : `${intPart}.${'0'.repeat(decimals)}`;
}

function columnTextColor(column: ColumnDef | undefined, fallback: string): string {
  return column?.highlightColumn ? COLOR.RED : fallback;
}

function alphaCode(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

function stripLeadingHierarchyCode(label: string): string {
  return label.replace(/^\s*(?:[A-Z](?:\.\d+)+\.?|[A-Z]\.|[0-9]+(?:\.\d+)+\.?|[IVXLCDM]+\.)\s+/i, '').trimStart();
}

interface BlockNumberingContext {
  blockCode: string;
  sectionBaseCode?: string;
  prefixBlockTitle?: boolean;
  suppressGrandTotalRow?: boolean;
}

interface GroupRenderMeta {
  code: string;
  tag?: string;
  finalRow: number;
  sumCols: number[];
}

function applyGroupOutlineBorder(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  startCol: number,
  endCol: number,
): void {
  const medium: ExcelJS.Border = { style: 'medium', color: { argb: COLOR.BORDER } };

  for (let col = startCol; col <= endCol; col++) {
    const topCell = sheet.getCell(startRow, col);
    topCell.border = { ...(topCell.border ?? {}), top: medium } as ExcelJS.Borders;

    const bottomCell = sheet.getCell(endRow, col);
    bottomCell.border = { ...(bottomCell.border ?? {}), bottom: medium } as ExcelJS.Borders;
  }

  for (let row = startRow; row <= endRow; row++) {
    const leftCell = sheet.getCell(row, startCol);
    leftCell.border = { ...(leftCell.border ?? {}), left: medium } as ExcelJS.Borders;

    const rightCell = sheet.getCell(row, endCol);
    rightCell.border = { ...(rightCell.border ?? {}), right: medium } as ExcelJS.Borders;
  }
}

function normalizeColumns(columns: ColumnDef[], layout: BlocksLayoutConfig): ColumnDef[] {
  const totalCols = Math.max(2, layout.totalCols);
  const normalized: ColumnDef[] = Array.from({ length: totalCols }, () => ({ label: '' }));

  const first = columns[0];
  const last = columns.length > 1 ? columns[columns.length - 1] : undefined;
  const middle = columns.slice(1, -1);

  if (first) normalized[0] = { ...first };
  if (last) normalized[totalCols - 1] = { ...last };

  const middleSlots = Math.max(0, totalCols - 2);
  for (let i = 0; i < Math.min(middle.length, middleSlots); i++) {
    normalized[i + 1] = { ...middle[i] };
  }

  normalized.forEach((col, index) => {
    const widthFromConfig = layout.colWidths?.[index];
    if (widthFromConfig !== undefined) {
      col.width = widthFromConfig;
    }
  });

  return normalized;
}

function normalizeRowCells(cells: (string | number | null)[], totalCols: number): (string | number | null)[] {
  const normalized: (string | number | null)[] = Array.from({ length: totalCols }, () => '');
  if (!cells.length) return normalized;

  normalized[0] = cells[0] ?? '';
  if (cells.length > 1) {
    normalized[totalCols - 1] = cells[cells.length - 1] ?? '';
  }

  const middleInput = cells.slice(1, -1);
  const middleSlots = Math.max(0, totalCols - 2);
  for (let i = 0; i < Math.min(middleInput.length, middleSlots); i++) {
    normalized[i + 1] = middleInput[i] ?? '';
  }

  return normalized;
}

function normalizeSection(section: SectionDef, totalCols: number): SectionDef {
  return {
    ...section,
    rows: section.rows.map((row) => ({ ...row, cells: normalizeRowCells(row.cells, totalCols) })),
  };
}

function normalizeBlock(block: BlockDef, layout: BlocksLayoutConfig): BlockDef {
  const columns = normalizeColumns(block.columns, layout);
  const totalCols = columns.length;
  const lastColIndex = totalCols - 1;

  return {
    ...block,
    columns,
    sections: block.sections.map((section) => {
      const normalizedSection = normalizeSection(section, totalCols);
      if (normalizedSection.subtotalColIndex !== undefined && normalizedSection.subtotalColIndex >= totalCols) {
        normalizedSection.subtotalColIndex = lastColIndex;
      }
      if (normalizedSection.subtotalColIndexes?.length) {
        normalizedSection.subtotalColIndexes = normalizedSection.subtotalColIndexes.filter(
          (index) => index >= 0 && index < totalCols,
        );
        if (!normalizedSection.subtotalColIndexes.length) {
          normalizedSection.subtotalColIndexes = [lastColIndex];
        }
      }
      return normalizedSection;
    }),
    grandTotal: block.grandTotal
      ? {
          ...block.grandTotal,
          colIndex:
            block.grandTotal.colIndex !== undefined && block.grandTotal.colIndex < totalCols
              ? block.grandTotal.colIndex
              : lastColIndex,
          colIndexes: block.grandTotal.colIndexes?.filter((index) => index >= 0 && index < totalCols),
        }
      : undefined,
    finalTotal: block.finalTotal
      ? {
          ...block.finalTotal,
          colIndex:
            block.finalTotal.colIndex !== undefined && block.finalTotal.colIndex < totalCols
              ? block.finalTotal.colIndex
              : lastColIndex,
          colIndexes: block.finalTotal.colIndexes?.filter((index) => index >= 0 && index < totalCols),
        }
      : undefined,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// Column widths
// ══════════════════════════════════════════════════════════════════════════════

function applyColumnWidths(sheet: ExcelJS.Worksheet, columns: ColumnDef[], startCol = 1): void {
  columns.forEach((col, i) => {
    sheet.getColumn(startCol + i).width = col.width ?? 20;
  });
}

// ══════════════════════════════════════════════════════════════════════════════
// Block title (above header row)
// ══════════════════════════════════════════════════════════════════════════════

function renderBlockTitle(ctx: RenderContext, block: BlockDef, startCol = 1): void {
  const { title } = block;
  if (!title) return;
  const { sheet, colCount } = ctx;
  const endCol = startCol + colCount - 1;

  // Main title line
  let cellValue: ExcelJS.CellValue;
  if (title.annotation) {
    cellValue = richText([
      { text: title.label + ' ', bold: true, italic: true },
      { text: title.annotation, italic: true, color: COLOR.RED },
    ]);
  } else {
    cellValue = title.label;
  }

  sheet.getRow(ctx.currentRow);
  mergeAndStyle(sheet, ctx.currentRow, startCol, ctx.currentRow, endCol, cellValue, {
    bold: true,
    italic: true,
    hAlign: 'left',
    borders: BORDERS.noBorder(),
  });
  ctx.currentRow += 1;

  // Bullet lines (e.g. red notes)
  if (title.bulletLines) {
    for (const line of title.bulletLines) {
      mergeAndStyle(sheet, ctx.currentRow, startCol, ctx.currentRow, endCol, line.text, {
        fontColor: line.color ?? COLOR.RED,
        italic: true,
        hAlign: 'left',
        borders: BORDERS.noBorder(),
      });
      ctx.currentRow += 1;
    }
  }
}

function renderGroupTitle(ctx: RenderContext, title: BlockTitleDef, startCol = 1): void {
  const { sheet, colCount } = ctx;
  const endCol = startCol + colCount - 1;

  let cellValue: ExcelJS.CellValue;
  if (title.annotation) {
    cellValue = richText([
      { text: title.label + ' ', bold: true },
      { text: title.annotation, italic: true, color: COLOR.RED },
    ]);
  } else {
    cellValue = title.label;
  }

  mergeAndStyle(sheet, ctx.currentRow, startCol, ctx.currentRow, endCol, cellValue, {
    bold: true,
    hAlign: 'left',
    borders: BORDERS.noBorder(),
  });
  ctx.currentRow += 1;

  if (title.bulletLines) {
    for (const line of title.bulletLines) {
      mergeAndStyle(sheet, ctx.currentRow, startCol, ctx.currentRow, endCol, line.text, {
        fontColor: line.color ?? COLOR.RED,
        italic: true,
        hAlign: 'left',
        borders: BORDERS.noBorder(),
      });
      ctx.currentRow += 1;
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Header row
// ══════════════════════════════════════════════════════════════════════════════

function renderHeaderRow(ctx: RenderContext, columns: ColumnDef[], startCol = 1): void {
  const { sheet, currentRow } = ctx;
  sheet.getRow(currentRow);
  columns.forEach((col, i) => {
    const cell = sheet.getCell(currentRow, startCol + i);
    cell.value = col.label;
    styleCell(cell, {
      bgColor: COLOR.HEADER_BG,
      fontColor: columnTextColor(col, COLOR.BLACK),
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      wrapText: true,
    });
  });
  ctx.currentRow += 1;
}

// ══════════════════════════════════════════════════════════════════════════════
// Section header
// ══════════════════════════════════════════════════════════════════════════════

function renderSectionHeader(ctx: RenderContext, section: SectionDef, startCol = 1): void {
  const { sheet, currentRow, colCount } = ctx;
  const endCol = startCol + colCount - 1;

  let cellValue: ExcelJS.CellValue;
  if (section.annotation) {
    cellValue = richText([
      { text: section.label + ' ', italic: true },
      { text: section.annotation, italic: true, color: COLOR.RED },
    ]);
  } else {
    cellValue = section.label;
  }

  mergeAndStyle(sheet, currentRow, startCol, currentRow, endCol, cellValue, {
    bgColor: COLOR.WHITE,
    italic: true,
    hAlign: 'left',
    vAlign: 'middle',
  });
  ctx.currentRow += 1;
}

// ══════════════════════════════════════════════════════════════════════════════
// Data rows
// ══════════════════════════════════════════════════════════════════════════════

function renderDataRows(ctx: RenderContext, rows: SectionRow[], columns: ColumnDef[], startCol = 1): number[] {
  const { sheet } = ctx;
  const renderedRows: number[] = [];

  rows.forEach((row) => {
    const excelRow = ctx.currentRow;
    renderedRows.push(excelRow);

    columns.forEach((colDef, i) => {
      const col = startCol + i;
      const cell = sheet.getCell(excelRow, col);
      cell.value = (row.cells[i] ?? null) as ExcelJS.CellValue;

      const colNumFmt = numericNumFmt(colDef);
      if (colNumFmt) {
        cell.numFmt = colNumFmt;
      }

      styleCell(cell, {
        bgColor: COLOR.WHITE,
        fontColor: columnTextColor(colDef, row.fontColor ?? COLOR.BLACK),
        hAlign: colDef.align ?? 'center',
      });

      if (colDef.validation?.length) {
        cell.dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`"${colDef.validation.join(',')}"`],
          showErrorMessage: true,
          errorTitle: 'Giá trị không hợp lệ',
          error: `Chỉ được chọn: ${colDef.validation.join(', ')}`,
        };
      }
    });

    ctx.currentRow += 1;
  });

  return renderedRows;
}

// ══════════════════════════════════════════════════════════════════════════════
// Subtotal row  (supports multiple numeric columns)
// ══════════════════════════════════════════════════════════════════════════════

function renderSubtotalRow(
  ctx: RenderContext,
  label: string,
  dataRowNumbers: number[],
  sumColIndexes: number[], // 0-based
  columns: ColumnDef[] | undefined,
  startCol = 1,
): number {
  const { sheet, currentRow, colCount } = ctx;
  const endCol = startCol + colCount - 1;

  // Determine the first sum column in Excel coordinates
  const firstSumColExcel = startCol + Math.min(...sumColIndexes);

  // Label: spans from startCol up to (firstSumCol - 1)
  const labelEndCol = firstSumColExcel > startCol ? firstSumColExcel - 1 : startCol;
  mergeAndStyle(sheet, currentRow, startCol, currentRow, labelEndCol, label, {
    bgColor: COLOR.SUBTOTAL_BG,
    hAlign: 'center',
  });

  // SUM cells
  sumColIndexes.forEach((idx) => {
    const sumColExcel = startCol + idx;
    const sumCells = dataRowNumbers.map((r) => cellAddr(r, sumColExcel));
    const cell = sheet.getCell(currentRow, sumColExcel);
    cell.value = { formula: sumFormula(sumCells) } as ExcelJS.CellFormulaValue;
    cell.numFmt = numericNumFmt(columns?.[idx]) ?? '#,##0.00';
    styleCell(cell, {
      bgColor: COLOR.SUBTOTAL_BG,
      fontColor: columnTextColor(columns?.[idx], COLOR.BLUE),
      bold: true,
      hAlign: 'center',
    });
  });

  // Fill remaining non-sum cols
  const sumColsExcel = new Set(sumColIndexes.map((i) => startCol + i));
  for (let c = firstSumColExcel; c <= endCol; c++) {
    if (!sumColsExcel.has(c)) {
      styleCell(sheet.getCell(currentRow, c), { bgColor: COLOR.SUBTOTAL_BG });
    }
  }

  const subtotalRow = ctx.currentRow;
  ctx.currentRow += 1;
  return subtotalRow;
}

// ══════════════════════════════════════════════════════════════════════════════
// Grand-total row
// ══════════════════════════════════════════════════════════════════════════════

function renderGrandTotalRow(
  ctx: RenderContext,
  label: string,
  subtotalRowNumbers: number[],
  sumColIndexes: number[],
  columns: ColumnDef[] | undefined,
  startCol = 1,
): number {
  const { sheet, currentRow, colCount } = ctx;
  const endCol = startCol + colCount - 1;
  const firstSumColExcel = startCol + Math.min(...sumColIndexes);
  const labelEndCol = firstSumColExcel > startCol ? firstSumColExcel - 1 : startCol;

  mergeAndStyle(sheet, currentRow, startCol, currentRow, labelEndCol, label, {
    bgColor: COLOR.GRAND_TOTAL_BG,
    bold: true,
    hAlign: 'center',
    borders: BORDERS.topBottomMedium(),
  });

  const sumColsExcel = new Set(sumColIndexes.map((i) => startCol + i));
  sumColIndexes.forEach((idx) => {
    const sumColExcel = startCol + idx;
    const sumCells = subtotalRowNumbers.map((r) => cellAddr(r, sumColExcel));
    const cell = sheet.getCell(currentRow, sumColExcel);
    cell.value = { formula: sumFormula(sumCells) } as ExcelJS.CellFormulaValue;
    cell.numFmt = numericNumFmt(columns?.[idx]) ?? '#,##0.00';
    styleCell(cell, {
      bgColor: COLOR.GRAND_TOTAL_BG,
      fontColor: columnTextColor(columns?.[idx], COLOR.BLUE),
      bold: true,
      hAlign: 'center',
      borders: BORDERS.topBottomMedium(),
    });
  });

  for (let c = firstSumColExcel; c <= endCol; c++) {
    if (!sumColsExcel.has(c)) {
      styleCell(sheet.getCell(currentRow, c), { bgColor: COLOR.GRAND_TOTAL_BG, borders: BORDERS.topBottomMedium() });
    }
  }

  const row = ctx.currentRow;
  ctx.currentRow += 1;
  return row;
}

// ══════════════════════════════════════════════════════════════════════════════
// Final-total row
// ══════════════════════════════════════════════════════════════════════════════

function renderFinalTotalRow(
  ctx: RenderContext,
  label: string,
  sumColIndexes: number[],
  values: (string | number | null)[] = [],
  externalFormulaCells: string[] = [],
  columns: ColumnDef[] | undefined,
  startCol = 1,
): number {
  const { sheet, currentRow, colCount } = ctx;
  const endCol = startCol + colCount - 1;
  const firstSumColExcel = startCol + Math.min(...sumColIndexes);
  const labelEndCol = firstSumColExcel > startCol ? firstSumColExcel - 1 : startCol;

  mergeAndStyle(sheet, currentRow, startCol, currentRow, labelEndCol, label, {
    bgColor: COLOR.FINAL_TOTAL_BG,
    bold: true,
    hAlign: 'center',
    borders: BORDERS.allMedium(),
  });

  const sumColsExcel = new Set(sumColIndexes.map((i) => startCol + i));
  sumColIndexes.forEach((idx, arrIdx) => {
    const sumColExcel = startCol + idx;
    const cell = sheet.getCell(currentRow, sumColExcel);
    const extCell = externalFormulaCells[arrIdx];
    if (extCell) {
      cell.value = { formula: extCell } as ExcelJS.CellFormulaValue;
    } else {
      cell.value = (values[arrIdx] ?? null) as ExcelJS.CellValue;
    }
    cell.numFmt = numericNumFmt(columns?.[idx]) ?? '#,##0.00';
    styleCell(cell, {
      bgColor: COLOR.FINAL_TOTAL_BG,
      fontColor: columnTextColor(columns?.[idx], COLOR.DARK_RED),
      bold: true,
      hAlign: 'center',
      borders: BORDERS.allMedium(),
    });
  });

  for (let c = firstSumColExcel; c <= endCol; c++) {
    if (!sumColsExcel.has(c)) {
      styleCell(sheet.getCell(currentRow, c), { bgColor: COLOR.FINAL_TOTAL_BG, borders: BORDERS.allMedium() });
    }
  }

  const row = ctx.currentRow;
  ctx.currentRow += 1;
  return row;
}

// ══════════════════════════════════════════════════════════════════════════════
// renderBlock – orchestrates everything for one block
// ══════════════════════════════════════════════════════════════════════════════

interface BlockRenderResult {
  /** Row numbers of all subtotal rows (useful for cross-block formulas) */
  subtotalRows: number[];
  /** Row number of grand-total row (if rendered) */
  grandTotalRow?: number;
  /** Row number of final-total row (if rendered) */
  finalTotalRow?: number;
  /** The row AFTER the last rendered row */
  nextRow: number;
  blockCode?: string;
  sectionCodes?: string[];
}

function renderBlock(
  sheet: ExcelJS.Worksheet,
  block: BlockDef,
  startRow = 1,
  startCol = 1,
  layout: BlocksLayoutConfig,
  numbering?: BlockNumberingContext,
): BlockRenderResult {
  const normalizedBlock = normalizeBlock(block, layout);
  const colCount = normalizedBlock.columns.length;
  const ctx: RenderContext = { sheet, currentRow: startRow, colCount };

  // Resolve sum columns
  const defaultSumCols = numericColIndexes(normalizedBlock.columns);

  const resolvedTitle = (() => {
    if (!numbering || numbering.prefixBlockTitle === false) return normalizedBlock.title;
    const base = normalizedBlock.title ? stripLeadingHierarchyCode(normalizedBlock.title.label) : '';
    const label = base ? `${numbering.blockCode}. ${base}` : numbering.blockCode;
    return {
      ...(normalizedBlock.title ?? {}),
      label,
    };
  })();

  applyColumnWidths(sheet, normalizedBlock.columns, startCol);
  renderBlockTitle(ctx, { ...normalizedBlock, title: resolvedTitle }, startCol);
  renderHeaderRow(ctx, normalizedBlock.columns, startCol);

  const subtotalRows: number[] = [];
  const sectionCodes: string[] = [];

  for (let sectionIndex = 0; sectionIndex < normalizedBlock.sections.length; sectionIndex++) {
    const section = normalizedBlock.sections[sectionIndex];
    const sectionCode = numbering
      ? `${numbering.sectionBaseCode ?? numbering.blockCode}.${sectionIndex + 1}`
      : undefined;
    const resolvedSection = sectionCode
      ? { ...section, label: `${sectionCode}. ${stripLeadingHierarchyCode(section.label)}` }
      : section;

    if (sectionCode) {
      sectionCodes.push(sectionCode);
    }

    renderSectionHeader(ctx, resolvedSection, startCol);
    const dataRows = renderDataRows(ctx, section.rows, normalizedBlock.columns, startCol);

    const sumCols =
      section.subtotalColIndexes ??
      (section.subtotalColIndex !== undefined ? [section.subtotalColIndex] : defaultSumCols);
    const subtotalLabel = section.subtotalLabel ?? (sectionCode ? `Tổng ${sectionCode}` : 'Tổng cộng');
    const subtotalRow = renderSubtotalRow(ctx, subtotalLabel, dataRows, sumCols, normalizedBlock.columns, startCol);
    subtotalRows.push(subtotalRow);
  }

  let grandTotalRow: number | undefined;
  if (!numbering?.suppressGrandTotalRow) {
    const blockSumCols =
      normalizedBlock.grandTotal?.colIndexes ??
      (normalizedBlock.grandTotal?.colIndex !== undefined ? [normalizedBlock.grandTotal.colIndex] : defaultSumCols);
    const blockTotalLabel =
      normalizedBlock.grandTotal?.label ??
      (numbering && sectionCodes.length ? `Tổng ${numbering.blockCode} = ${sectionCodes.join(' + ')}` : 'Tổng block');
    grandTotalRow = renderGrandTotalRow(
      ctx,
      blockTotalLabel,
      subtotalRows,
      blockSumCols,
      normalizedBlock.columns,
      startCol,
    );
  }

  let finalTotalRow: number | undefined;
  if (normalizedBlock.finalTotal) {
    const sumCols =
      normalizedBlock.finalTotal.colIndexes ??
      (normalizedBlock.finalTotal.colIndex !== undefined ? [normalizedBlock.finalTotal.colIndex] : defaultSumCols);
    const finalTotalLabel =
      normalizedBlock.finalTotal.label ?? (numbering ? `Tổng ${numbering.blockCode}` : 'Tổng block');
    finalTotalRow = renderFinalTotalRow(
      ctx,
      finalTotalLabel,
      sumCols,
      normalizedBlock.finalTotal.values ?? [],
      normalizedBlock.finalTotal.externalFormulaCells ?? [],
      normalizedBlock.columns,
      startCol,
    );
  }

  return {
    subtotalRows,
    grandTotalRow,
    finalTotalRow,
    nextRow: ctx.currentRow,
    blockCode: numbering?.blockCode,
    sectionCodes,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// renderBlocks – render array of blocks consecutively
// ══════════════════════════════════════════════════════════════════════════════

export function renderBlocks(
  sheet: ExcelJS.Worksheet,
  blocks: BlockDef[],
  startRow = 1,
  startCol = 1,
  rowGap = 0,
  layout: BlocksLayoutConfig,
): BlockRenderResult[] {
  const results: BlockRenderResult[] = [];
  let currentRow = startRow;
  for (let i = 0; i < blocks.length; i++) {
    const result = renderBlock(sheet, blocks[i], currentRow, startCol, layout);
    results.push(result);
    currentRow = result.nextRow + (i < blocks.length - 1 ? rowGap : 0);
  }
  return results;
}

export function renderBlockGroups(
  sheet: ExcelJS.Worksheet,
  groups: BlockGroupDef[],
  startRow = 1,
  startCol = 1,
  rowGap = 0,
  layout: BlocksLayoutConfig,
): BlockRenderResult[] {
  const allResults: BlockRenderResult[] = [];
  let currentRow = startRow;
  const groupMetas: GroupRenderMeta[] = [];

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const groupCode = alphaCode(i);
    const hasMultipleBlocks = group.blocks.length > 1;
    const groupStartRow = currentRow;

    if (group.title) {
      const groupTitle: BlockTitleDef = {
        ...group.title,
        label: `${groupCode}. ${stripLeadingHierarchyCode(group.title.label)}`,
      };
      const groupCtx: RenderContext = { sheet, currentRow, colCount: layout.totalCols };
      renderGroupTitle(groupCtx, groupTitle, startCol);
      currentRow = groupCtx.currentRow;
    } else {
      const groupCtx: RenderContext = { sheet, currentRow, colCount: layout.totalCols };
      renderGroupTitle(groupCtx, { label: `${groupCode}.` }, startCol);
      currentRow = groupCtx.currentRow;
    }

    const blockResults: BlockRenderResult[] = [];
    const suppressBlockGrandTotalRow = !hasMultipleBlocks && Boolean(group.finalTotal);
    for (let blockIndex = 0; blockIndex < group.blocks.length; blockIndex++) {
      const blockCode = hasMultipleBlocks ? `${groupCode}.${blockIndex + 1}` : groupCode;
      const result = renderBlock(sheet, group.blocks[blockIndex], currentRow, startCol, layout, {
        blockCode,
        sectionBaseCode: hasMultipleBlocks ? blockCode : groupCode,
        prefixBlockTitle: hasMultipleBlocks,
        suppressGrandTotalRow: suppressBlockGrandTotalRow,
      });
      blockResults.push(result);
      currentRow = result.nextRow + (blockIndex < group.blocks.length - 1 ? (group.rowGap ?? rowGap) : 0);
    }

    allResults.push(...blockResults);

    if (blockResults.length) {
      currentRow = blockResults[blockResults.length - 1].nextRow;
    }

    const groupFinal = group.finalTotal ?? {};
    let groupFinalRow: number | undefined;
    let groupSumCols: number[] = [];
    {
      const sampleBlock = group.blocks[0];
      const normalizedSample = sampleBlock ? normalizeBlock(sampleBlock, layout) : undefined;
      const defaultSumCols = normalizedSample ? numericColIndexes(normalizedSample.columns) : [layout.totalCols - 1];
      const sumCols =
        groupFinal.colIndexes ?? (groupFinal.colIndex !== undefined ? [groupFinal.colIndex] : defaultSumCols);
      groupSumCols = sumCols;

      const blockCodes = blockResults.map((r) => r.blockCode).filter((code): code is string => code !== undefined);
      const firstBlockSections = blockResults[0]?.sectionCodes ?? [];

      const autoGroupFinalLabel = blockCodes.length
        ? blockCodes.length === 1 && firstBlockSections.length
          ? `Tổng ${groupCode} = ${firstBlockSections.join(' + ')}`
          : `Tổng ${groupCode} = ${blockCodes.join(' + ')}`
        : `Tổng ${groupCode}`;
      const finalLabel = groupFinal.label ?? autoGroupFinalLabel;

      const hasManualFinal = (groupFinal.values?.length ?? 0) > 0 || (groupFinal.externalFormulaCells?.length ?? 0) > 0;

      const grandRows = blockResults
        .map((r) => r.grandTotalRow)
        .filter((rowNumber): rowNumber is number => rowNumber !== undefined);

      const sourceRows = grandRows.length ? grandRows : blockResults.length === 1 ? blockResults[0].subtotalRows : [];

      const externalFormulaCells = hasManualFinal
        ? (groupFinal.externalFormulaCells ?? [])
        : sumCols.map((idx) => {
            const refs = sourceRows.map((r) => cellAddr(r, startCol + idx));
            if (!refs.length) return '';
            return refs.length === 1 ? refs[0] : sumFormula(refs);
          });

      const ctx: RenderContext = { sheet, currentRow, colCount: layout.totalCols };
      groupFinalRow = renderFinalTotalRow(
        ctx,
        finalLabel,
        sumCols,
        groupFinal.values ?? [],
        externalFormulaCells,
        normalizedSample?.columns,
        startCol,
      );
      currentRow = ctx.currentRow;
    }

    if (groupFinalRow !== undefined) {
      groupMetas.push({ code: groupCode, tag: group.summaryTag, finalRow: groupFinalRow, sumCols: groupSumCols });
    }

    const groupEndRow = currentRow - 1;
    if (groupEndRow >= groupStartRow) {
      applyGroupOutlineBorder(sheet, groupStartRow, groupEndRow, startCol, startCol + layout.totalCols - 1);
    }

    currentRow += i < groups.length - 1 ? rowGap : 0;
  }

  const summaryBuckets = new Map<string, GroupRenderMeta[]>();
  groupMetas.forEach((meta) => {
    if (!meta.tag) return;
    const list = summaryBuckets.get(meta.tag) ?? [];
    list.push(meta);
    summaryBuckets.set(meta.tag, list);
  });

  for (const [_tag, metas] of summaryBuckets.entries()) {
    if (!metas.length) continue;
    const sumCols = metas[0].sumCols;
    const label = `Tổng ${metas.map((m) => m.code).join(' + ')}`;
    const formulas = sumCols.map((idx) => {
      const refs = metas.map((m) => cellAddr(m.finalRow, startCol + idx));
      return refs.length === 1 ? refs[0] : sumFormula(refs);
    });

    const ctx: RenderContext = { sheet, currentRow, colCount: layout.totalCols };
    renderFinalTotalRow(ctx, label, sumCols, [], formulas, undefined, startCol);
    currentRow = ctx.currentRow;
  }

  const untagged = groupMetas.filter((meta) => !meta.tag);
  if (untagged.length) {
    const sumCols = untagged[0].sumCols;
    const label = `Tổng ${untagged.map((m) => m.code).join(' + ')}`;
    const formulas = sumCols.map((idx) => {
      const refs = untagged.map((m) => cellAddr(m.finalRow, startCol + idx));
      return refs.length === 1 ? refs[0] : sumFormula(refs);
    });

    const ctx: RenderContext = { sheet, currentRow, colCount: layout.totalCols };
    renderFinalTotalRow(ctx, label, sumCols, [], formulas, undefined, startCol);
    currentRow = ctx.currentRow;
  }

  return allResults;
}
