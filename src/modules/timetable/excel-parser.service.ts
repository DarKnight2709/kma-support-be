import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { DayOfWeek } from 'src/shared/enums/day-of-week.enum';
import { formatDate } from 'src/shared/utils/utils';
import * as XLSX from 'xlsx';
import { TimetableUploadDataDto } from './timetable.dto';

// ─── Hằng số ───────────────────────────────────────────────────────────────
const REQUIRED_COLUMNS = ['dayOfWeek', 'timeSlot', 'courseCode', 'className'] as const;
type ColumnKey =
  | 'tt'
  | 'courseCode'
  | 'credits'
  | 'studentCount'
  | 'actualHours'
  | 'className'
  | 'classType'
  | 'dayOfWeek'
  | 'timeSlot'
  | 'roomName'
  | 'startDate'
  | 'endDate'
  | 'lecturerName';

type ColumnMap = Partial<Record<ColumnKey, number>>;

// ─── Service ────────────────────────────────────────────────────────────────
@Injectable()
export class ExcelParserService {
  async parseExcelFile(fileBuffer: Buffer): Promise<TimetableUploadDataDto[]> {
    try {
      const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
      const allData: TimetableUploadDataDto[] = [];

      for (const sheetName of workbook.SheetNames) {
        const rawData = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets[sheetName], {
          header: 1,
          defval: null,
        });
        allData.push(...this.parseSheetData(rawData, sheetName));
      }

      return allData;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException(`Lỗi khi đọc file Excel: ${(error as Error).message}`);
    }
  }

  // ─── Parse từng sheet ──────────────────────────────────────────────────────
  private parseSheetData(rawData: any[][], sheetName: string): TimetableUploadDataDto[] {
    const result: TimetableUploadDataDto[] = [];

    // Lọc dòng trống
    const rows = rawData.filter((row) => row.some((cell) => cell !== null && cell !== undefined && cell !== ''));

    // Tìm header row
    const headerRowIndex = rows.findIndex((row) =>
      row.some((cell) => {
        const s = this.normalizeText(String(cell));
        return s === 'tt' || s.includes('mã hp') || s.includes('số tc');
      }),
    );

    if (headerRowIndex === -1) {
      throw new BadRequestException(`Không tìm thấy header trong sheet "${sheetName}"`);
    }

    const columnMap = this.mapColumns(rows[headerRowIndex]);
    this.validateColumnMap(columnMap, sheetName);

    let currentCourse: TimetableUploadDataDto | null = null;

    for (let i = headerRowIndex + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every((cell) => !cell && cell !== 0)) continue;

      // Bỏ qua dòng thiếu dayOfWeek hoặc timeSlot
      if (!row[columnMap.dayOfWeek!] && row[columnMap.dayOfWeek!] !== 0) continue;
      if (!row[columnMap.timeSlot!]) continue;

      const courseCode = this.trimStr(row[columnMap.courseCode!]);
      const rawClassName = this.trimStr(row[columnMap.className!]);

      // Bắt đầu course mới khi có mã HP hoặc tên lớp
      if (courseCode || rawClassName) {
        if (currentCourse) {
          this.updateCourseDates(currentCourse);
          result.push(currentCourse);
        }

        currentCourse = {
          order: this.parseNumber(row[columnMap.tt!]),
          courseCode,
          credits: this.parseNumber(row[columnMap.credits!]),
          studentCount: this.parseNumber(row[columnMap.studentCount!]),
          actualHours: this.parseNumber(row[columnMap.actualHours!]),
          className: rawClassName,
          classType: this.trimStr(row[columnMap.classType!]),
          lecturerName: this.trimStr(row[columnMap.lecturerName!]),
          startDate: this.parseExcelDate(row[columnMap.startDate!]),
          endDate: this.parseExcelDate(row[columnMap.endDate!]),
          detailTimeSlots: [],
        };
      }

      if (!currentCourse) continue;

      // Tách roomName và buildingName
      const rawRoom = this.trimStr(row[columnMap.roomName!]);
      let roomName = rawRoom;
      let buildingName: string | undefined;

      if (rawRoom.includes('-')) {
        const [r, b] = rawRoom.split('-').map((s) => s.trim());
        roomName = r || rawRoom;
        buildingName = b || undefined;
      }

      // Parse start/end date cho detail
      let detailStart = this.parseExcelDate(row[columnMap.startDate!]);
      let detailEnd = this.parseExcelDate(row[columnMap.endDate!]);

      // Fallback: lấy từ dòng trước gần nhất có đủ date
      if (!detailStart && !detailEnd) {
        for (let j = i - 1; j >= headerRowIndex + 1; j--) {
          const prev = rows[j];
          if (prev?.[columnMap.startDate!] && prev?.[columnMap.endDate!]) {
            detailStart = this.parseExcelDate(prev[columnMap.startDate!]);
            detailEnd = this.parseExcelDate(prev[columnMap.endDate!]);
            break;
          }
        }
      }

      const detail: TimetableUploadDataDto['detailTimeSlots'][number] = {
        dayOfWeek: this.parseNumber(row[columnMap.dayOfWeek!]),
        timeSlot: this.trimStr(row[columnMap.timeSlot!]),
        roomName,
        startDate: detailStart,
        endDate: detailEnd,
        ...(buildingName ? { buildingName } : {}),
      };

      // Gộp với detail đã tồn tại nếu cùng slot và liên tiếp trong 2 ngày
      const existing = currentCourse.detailTimeSlots.find((d) => {
        if (d.dayOfWeek !== detail.dayOfWeek || d.timeSlot !== detail.timeSlot || d.roomName !== detail.roomName)
          return false;
        const diffMs = Math.abs(new Date(detail.startDate).getTime() - new Date(d.endDate).getTime());
        return diffMs <= 2 * 24 * 60 * 60 * 1000;
      });

      if (existing) {
        existing.endDate = detail.endDate;
      } else {
        currentCourse.detailTimeSlots.push(detail);
      }
    }

    // Push course cuối cùng trong sheet
    if (currentCourse) {
      this.updateCourseDates(currentCourse);
      result.push(currentCourse);
    }

    return result;
  }

  // ─── Map tên cột → index ───────────────────────────────────────────────────
  private mapColumns(headerRow: any[]): ColumnMap {
    const map: ColumnMap = {};

    for (let i = 0; i < headerRow.length; i++) {
      const h = this.normalizeText(String(headerRow[i] ?? ''));
      if (!h) continue;

      if (h === 'tt') map.tt = i;
      else if (h.includes('mã hp') || h.includes('ma hp')) map.courseCode = i;
      else if (h.includes('số tc') || h.includes('so tc')) map.credits = i;
      else if (h.includes('số') && h.includes('sv')) map.studentCount = i;
      else if (h === 'll') map.actualHours = i;
      else if (h.includes('lớp học phần') || h.includes('lop hoc phan')) map.className = i;
      else if (h.includes('hình thức') || h.includes('hinh thuc')) map.classType = i;
      else if (h.includes('thứ') || h.includes('thu')) map.dayOfWeek = i;
      else if (h.includes('tiết') || h.includes('tiet')) map.timeSlot = i;
      else if (h.includes('phòng') || h.includes('phong')) map.roomName = i;
      else if (h.includes('ngày bđ') || h.includes('ngay bd')) map.startDate = i;
      else if (h.includes('ngày kt') || h.includes('ngay kt')) map.endDate = i;
      else if (h.includes('giáo viên') || h.includes('giao vien')) map.lecturerName = i;
    }

    return map;
  }

  // ─── Validate cột bắt buộc ────────────────────────────────────────────────
  private validateColumnMap(map: ColumnMap, sheetName: string): void {
    const missing = REQUIRED_COLUMNS.filter((k) => map[k] === undefined);
    if (missing.length) {
      throw new BadRequestException(`Sheet "${sheetName}" thiếu cột bắt buộc: ${missing.join(', ')}`);
    }
  }

  // ─── Cập nhật startDate/endDate course từ detailTimeSlots ─────────────────
  private updateCourseDates(course: TimetableUploadDataDto): void {
    if (!course.detailTimeSlots.length) return;

    const toTime = (s: string) => new Date(s.includes('/') ? this.slashToIso(s) : s).getTime();

    const starts = course.detailTimeSlots.map((d) => toTime(d.startDate)).filter((t) => !isNaN(t));
    const ends = course.detailTimeSlots.map((d) => toTime(d.endDate)).filter((t) => !isNaN(t));

    if (starts.length && ends.length) {
      course.startDate = formatDate(new Date(Math.min(...starts)));
      course.endDate = formatDate(new Date(Math.max(...ends)));
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────
  private trimStr(value: any): string {
    return String(value ?? '').trim();
  }

  private normalizeText(text: string): string {
    return text.normalize('NFC').toLowerCase().trim();
  }

  /** dd/MM/yy hoặc dd/MM/yyyy → yyyy-MM-dd */
  private slashToIso(str: string): string {
    const [d, m, y] = str.split('/');
    const fullYear = y.length === 2 ? (parseInt(y, 10) > 50 ? `19${y}` : `20${y}`) : y;
    return `${fullYear}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  private parseExcelDate(value: any): string {
    if (!value && value !== 0) return '';

    if (typeof value === 'number') {
      const d = XLSX.SSF.parse_date_code(value);
      return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
    }

    if (value instanceof Date) {
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }

    const str = String(value).trim();
    if (str.includes('/')) return this.slashToIso(str);

    return str;
  }

  private parseNumber(value: any): number {
    if (value === null || value === undefined || value === '') return 0;

    if (value === 'CN') return DayOfWeek.SUNDAY;

    if (typeof value === 'string' && value.startsWith('=')) return 0;

    const num = Number(value);
    if (isNaN(num)) return 0;

    return Number.isInteger(num) ? num : Math.round(num * 100) / 100;
  }
}
