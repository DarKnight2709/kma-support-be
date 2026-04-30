import { ColumnDef } from './excel-block.types';

export const columnsA1 = (studentCategory: string[]): ColumnDef[] => [
  { label: 'TT', align: 'center' },
  { label: 'Tên học phần', align: 'left' },
  { label: 'Số TC (HT)', align: 'center', isNumeric: true },
  {
    label: 'Đối tượng',
    align: 'center',
    validation: studentCategory,
    highlightColumn: true,
  },
  {
    label: 'Số tiết theo TKB',
    align: 'center',
    isNumeric: true,
    includeInSubtotal: true,
    numericFormat: { decimalPlaces: 2, useThousandsSeparator: true },
  },
  {
    label: 'Số tiết QC',
    align: 'center',
    isNumeric: true,
    includeInSubtotal: true,
    numericFormat: { decimalPlaces: 2, useThousandsSeparator: true },
  },
];

export const columnsA2 = (studentCategory: string[]): ColumnDef[] => [
  { label: 'TT', align: 'center' },
  { label: 'Tên học phần', align: 'left' },
  {
    label: 'Ra đề/ Coi thi/ Chấm thi kết thúc học phần',
    align: 'center',
    validation: ['Ra đề', 'Coi thi', 'Chấm thi'],
  },
  { label: 'Lớp học phần', align: 'center' },
  {
    label: 'Đối tượng',
    align: 'center',
    validation: studentCategory,
    highlightColumn: true,
  },
  { label: 'Số sinh viên của lớp', align: 'center', isNumeric: true },
  {
    label: 'Số tiết ra đề/ Coi thi/ Chấm thi',
    align: 'center',
    isNumeric: true,
    includeInSubtotal: true,
    numericFormat: { decimalPlaces: 2, useThousandsSeparator: true },
  },
];

export const columnsB: ColumnDef[] = [
  { label: 'TT', align: 'center' },
  { label: 'Họ tên NCS, Học viên, Sinh viên', align: 'left' },
  { label: 'Khóa đào tạo', align: 'center' },
  { label: 'Số QĐ Giao Luận án, Luận văn, đồ án', align: 'center' },
  { label: 'Số người HD', align: 'center', isNumeric: true },
  { label: 'HD chính/HD hai', align: 'center' },
  {
    label: 'Số tiết quy đổi',
    align: 'center',
    isNumeric: true,
    includeInSubtotal: true,
    numericFormat: { decimalPlaces: 2, useThousandsSeparator: true },
  },
];
