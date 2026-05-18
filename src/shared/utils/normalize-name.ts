export type ParsedLecturer = {
  name: string;
  isVisiting: boolean;
};

const ACADEMIC_TITLE_PATTERN =
  /^(GS\.TS\.|PGS\.TS\.|GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|BS\.|BSCKII\.|BSCKI\.|Ths\.|Ts\.|Gs\.|Pgs\.)\s*/i;

// Tách ra ngoài để tránh compile lại regex mỗi lần gọi hàm
const NUMBER_PREFIX_PATTERN = /^\d+[.)]\s*/;
const NORMALIZE_TRIM_PATTERN = /^[,.\s]+|[,.\s]+$/g;
const WHITESPACE_PATTERN = /\s+/g;

export class NormalizeNameUtils {
  /**
   * Normalize tên giảng viên: loại bỏ dấu thừa, khoảng trắng thừa
   * VD: " Nguyễn Văn A, " => "Nguyễn Văn A"
   */
  static normalizeLecturerName(name: string): string {
    if (!name) return name;
    return name.trim().replace(NORMALIZE_TRIM_PATTERN, '').replace(WHITESPACE_PATTERN, ' ');
  }

  /**
   * Parse tên giảng viên từ chuỗi lecturerName
   * Có thể có 1 hoặc 2 giảng viên, cách nhau bằng dấu ; hoặc ,
   * Nếu kết thúc bằng "(GVM)" thì là giảng viên mời
   * Loại bỏ học hàm/học vị (TS., GS.TS., PGS.TS., ThS., ...) trước khi trả về
   * Normalize tên (loại bỏ dấu thừa, khoảng trắng thừa)
   */
  static parseLecturerNames(lecturerName: string, includeGvm: boolean = false): ParsedLecturer[] {
    if (!lecturerName?.trim()) return [];

    // Tách bởi dấu ; , + (dấu + trong character class là literal)
    const parts = lecturerName.split(/[;,+]/);
    const result: ParsedLecturer[] = [];

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed || trimmed.toLowerCase() === 'giảng viên mời') {
        if (includeGvm) {
          result.push({ name: 'Giảng viên mời', isVisiting: true });
        } else {
          continue;
        }
      }

      const isVisiting = trimmed.endsWith('(GVM)');
      let name = isVisiting ? trimmed.slice(0, -5).trim() : trimmed;

      name = this.removeNumberPrefix(name);
      name = this.removeAcademicTitles(name);
      name = this.normalizeLecturerName(name);

      if (name) result.push({ name, isVisiting });
    }

    return result;
  }

  /**
   * Loại bỏ số thứ tự ở đầu tên
   * VD: "1. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "10. Trần Thị B" => "Trần Thị B"
   *     "1) Lê Văn C" => "Lê Văn C"
   */
  static removeNumberPrefix(name: string): string {
    return name ? name.replace(NUMBER_PREFIX_PATTERN, '').trim() : name;
  }

  /**
   * Loại bỏ học hàm/học vị khỏi tên giảng viên
   * VD: "TS. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "GS.TS. Trần Thị B" => "Trần Thị B"
   */
  static removeAcademicTitles(name: string): string {
    if (!name) return name;

    let cleaned = name;
    // Giới hạn 10 iteration để tránh vòng lặp vô hạn nếu regex có vấn đề
    for (let i = 0; i < 10; i++) {
      const next = cleaned.replace(ACADEMIC_TITLE_PATTERN, '').trim();
      if (next === cleaned) break;
      cleaned = next;
    }

    return cleaned;
  }
}
