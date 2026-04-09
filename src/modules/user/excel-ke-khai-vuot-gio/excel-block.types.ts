import ExcelJS from 'exceljs';

// ─── Column Definition ───────────────────────────────────────────────────────

export interface ColumnDef {
  label: string;
  width?: number;
  align?: 'left' | 'center' | 'right';
  /** Render the whole column in red text. */
  highlightColumn?: boolean;
  /** Dropdown validation */
  validation?: string[];
  /** Include this column in auto subtotal/grand-total calculations. */
  includeInSubtotal?: boolean;
  /** Mark numeric columns for multi-column SUM (Block-B style) */
  isNumeric?: boolean;
  /** Numeric display format for this column. */
  numericFormat?: {
    /** Number of decimal places. Default: 2 for numeric columns. */
    decimalPlaces?: number;
    /** Add a thousand separators. Default: true. */
    useThousandsSeparator?: boolean;
  };
}

// ─── Section Row ─────────────────────────────────────────────────────────────

export interface SectionRow {
  cells: (string | number | null)[];
  /** Optional per-row font color (e.g. blue for "Đóng HP" rows) */
  fontColor?: string;
}

// ─── Section Definition ──────────────────────────────────────────────────────

export interface SectionDef {
  label: string;
  annotation?: string;
  rows: SectionRow[];
  /** Optional custom label; renderer auto-generates if omitted. */
  subtotalLabel?: string;
  /** Single numeric column (0-based) for Block-A style */
  subtotalColIndex?: number;
  /** Multiple numeric columns (0-based) for Block-B / multi-column style */
  subtotalColIndexes?: number[];
}

// ─── Block Title ─────────────────────────────────────────────────────────────

export interface BlockTitleDef {
  label: string;
  annotation?: string;
  /** Extra lines rendered below the title (e.g. red bullet notes) */
  bulletLines?: Array<{ text: string; color?: string }>;
}

// ─── Block Definition ────────────────────────────────────────────────────────

export interface BlockDef {
  /** Optional title row above the header row */
  title?: BlockTitleDef;
  columns: ColumnDef[];
  sections: SectionDef[];
  grandTotal?: {
    /** Optional custom label; renderer auto-generates if omitted. */
    label?: string;
    /** Single column (0-based) */
    colIndex?: number;
    /** Multiple columns (0-based) for multi-column blocks */
    colIndexes?: number[];
  };
  finalTotal?: {
    /** Optional custom label; renderer auto-generates if omitted. */
    label?: string;
    colIndex?: number;
    colIndexes?: number[];
    /**
     * Static values to place in the total cell(s).
     * If omitted the cells are left blank (user fills in or cross-block formula
     * is added by the document renderer).
     */
    values?: (string | number | null)[];
    /** External cell references for SUM (set by document renderer) */
    externalFormulaCells?: string[];
  };
}

export interface BlockGroupDef {
  /** Optional group title rendered once before all blocks in this group. */
  title?: BlockTitleDef;
  blocks: BlockDef[];
  /** Optional tag/flag to aggregate multiple groups into one summary total row at the end. */
  summaryTag?: string;
  /** Optional final total row for the whole group (e.g. TONG A = A.1 + A.2). */
  finalTotal?: {
    /** Optional custom label; renderer auto-generates if omitted. */
    label?: string;
    colIndex?: number;
    colIndexes?: number[];
    values?: (string | number | null)[];
    externalFormulaCells?: string[];
  };
  /** Optional row gap override between blocks within this group. */
  rowGap?: number;
}

export interface BlocksLayoutConfig {
  /** Fixed total columns for every block. Must be >= 2 (first and last fixed columns). */
  totalCols: number;
  /** Fixed width for each column index in all blocks. Must match totalCols length. */
  colWidths: number[];
}

// ─── Document Header ─────────────────────────────────────────────────────────

export interface PersonalField {
  label: string;
  value: string;
  /** Highlight value in red text. */
  highlightValue?: boolean;
  /** Span full row width */
  fullWidth?: boolean;
}

export interface DocumentHeader {
  leftTop: string;
  leftSub: string;
  rightTop: string;
  rightSub: string;
  dateLine?: string;
  title: string;
  subtitle: string;
  legalNote?: string;
  personalFields?: PersonalField[];
  totalCols: number;
}

// ─── Document Footer ─────────────────────────────────────────────────────────

export interface SummaryRow {
  tt: string;
  label: string;
  value: string | number | { formula: string };
  note?: string;
  bold?: boolean;
  fontColor?: string;
  bgColor?: string;
}

export interface StatsTableRow {
  label?: string;
  values: (string | number | { formula: string } | null)[];
  bold?: boolean;
  fontColor?: string;
  bgColor?: string;
}

export interface StatsTableDef {
  title: string;
  columns: ColumnDef[];
  rows: StatsTableRow[];
  totalsRow?: StatsTableRow;
}

export interface SignatureDef {
  title: string;
  subtitle?: string;
  name?: string;
}

export interface DocumentFooter {
  summarySection?: {
    title: string;
    rows: SummaryRow[];
  };
  statsTable?: StatsTableDef;
  signatures?: SignatureDef[];
  totalCols: number;
}

// ─── Full document ─────────────────────────────────────────────────────────

export interface DocumentDef {
  header: DocumentHeader;
  groups: BlockGroupDef[];
  footer: DocumentFooter;
  sheetName?: string;
  rowGap?: number;
}

// ─── Internal render context ──────────────────────────────────────────────────

export interface RenderContext {
  sheet: ExcelJS.Worksheet;
  currentRow: number;
  colCount: number;
}
