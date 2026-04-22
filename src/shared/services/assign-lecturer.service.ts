import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';

export type LecturerAssignment = {
  isVisitingLecturer: boolean; // Nếu true thì visitingLecturer có giá trị, ngược lại lecturer có giá trị
  lecturer: UserEntity | null;
  visitingLecturer: VisitingLecturerEntity | null;
};

export type AssignLecturersResult = {
  // Giảng viên thứ nhất
  isFirstVisitingLecturer: boolean; // Nếu true thì firstVisitingLecturer có giá trị, ngược lại firstLecturer có giá trị
  firstLecturer: UserEntity | null;
  firstVisitingLecturer: VisitingLecturerEntity | null;
  firstFacultyDepartmentId: string | null;

  // Giảng viên thứ hai
  isSecondVisitingLecturer: boolean; // Nếu true thì secondVisitingLecturer có giá trị, ngược lại secondLecturer có giá trị
  secondLecturer: UserEntity | null;
  secondVisitingLecturer: VisitingLecturerEntity | null;
  secondFacultyDepartmentId: string | null;
};

/**
 * Gán giảng viên vào first và second
 * Logic:
 * - Nếu lecturerName = "Giảng viên mời" → isFirstVisitingLecturer = true
 * - Nếu hệ đào tạo có countLecturer = 2 → Cho phép 2 giảng viên
 * - Nếu hệ đào tạo có countLecturer khác 2 → Chỉ lấy giảng viên đầu tiên
 */
@Injectable()
export class AssignLecturerService {
  constructor(private readonly dataSource: DataSource) {}

  async assign(
    data: {
      lecturerName: string | undefined;
      educationalSystem?: EducationalSystemEntity;
      allowTwoLecturersOverride?: boolean;
    }[],
  ) {
    const [users, visitingLecturers] = await Promise.all([
      this.dataSource.getRepository(UserEntity).find({
        select: {
          id: true,
          fullName: true,
          facultyDepartmentId: true,
        },
      }),
      this.dataSource.getRepository(VisitingLecturerEntity).find({
        select: {
          id: true,
          fullName: true,
          facultyDepartmentId: true,
        },
      }),
    ]);

    const userMap = new Map(users.map((u) => [this.normalizeLecturerName(u.fullName), u]));
    const visitingLecturerMap = new Map(visitingLecturers.map((v) => [this.normalizeLecturerName(v.fullName), v]));

    const results: Map<string, ReturnType<typeof this.assignLecturers>> = new Map();

    data.map((item) => {
      const instructorInfo = this.assignLecturers(
        item.lecturerName,
        userMap,
        visitingLecturerMap,
        item.educationalSystem,
        item.allowTwoLecturersOverride,
      );
      results.set(item.lecturerName || '', instructorInfo);
    });

    return results;
  }

  private resolveLecturer(
    name: string,
    isVisiting: boolean,
    userMap: Map<string, UserEntity>,
    visitingLecturerMap: Map<string, VisitingLecturerEntity>,
  ): LecturerAssignment {
    const empty: LecturerAssignment = {
      lecturer: null,
      visitingLecturer: null,
      isVisitingLecturer: false,
    };

    // Tìm theo loại ưu tiên trước, fallback sang loại còn lại
    const [primaryVisiting, fallbackVisiting] = isVisiting ? [true, false] : [false, true];

    const primary = this.findLecturerByName(name, userMap, visitingLecturerMap, primaryVisiting);

    if (primaryVisiting && primary.visitingLecturer) {
      return {
        ...empty,
        visitingLecturer: primary.visitingLecturer,
        isVisitingLecturer: true,
      };
    }

    if (!primaryVisiting && primary.user) {
      return {
        ...empty,
        lecturer: primary.user,
      };
    }

    // Fallback
    const fallback = this.findLecturerByName(name, userMap, visitingLecturerMap, fallbackVisiting);

    if (fallbackVisiting && fallback.visitingLecturer) {
      return {
        ...empty,
        visitingLecturer: fallback.visitingLecturer,
        isVisitingLecturer: true,
      };
    }

    if (!fallbackVisiting && fallback.user) {
      return {
        ...empty,
        lecturer: fallback.user,
      };
    }

    return empty;
  }

  private assignLecturers(
    lecturerName: string | undefined,
    userMap: Map<string, UserEntity>,
    visitingLecturerMap: Map<string, VisitingLecturerEntity>,
    educationalSystem?: EducationalSystemEntity,
    allowTwoLecturersOverride?: boolean,
  ): AssignLecturersResult {
    const empty: AssignLecturersResult = {
      // Giảng viên thứ nhất
      isFirstVisitingLecturer: false,
      firstLecturer: null,
      firstVisitingLecturer: null,
      firstFacultyDepartmentId: null,

      // Giảng viên thứ hai
      isSecondVisitingLecturer: false,
      secondLecturer: null,
      secondVisitingLecturer: null,
      secondFacultyDepartmentId: null,
    };

    // Trường hợp đặc biệt: "Giảng viên mời"
    if (lecturerName?.trim().toLowerCase() === 'giảng viên mời') {
      return { ...empty, isFirstVisitingLecturer: true, isSecondVisitingLecturer: true };
    }

    if (!lecturerName?.trim()) return empty;

    const lecturers = this.parseLecturerNames(lecturerName);
    if (lecturers.length === 0) return empty;

    const allowTwoLecturers = allowTwoLecturersOverride ?? educationalSystem?.countLecturer === 2;

    const first = this.resolveLecturer(lecturers[0].name, lecturers[0].isVisiting, userMap, visitingLecturerMap);

    const result: AssignLecturersResult = {
      ...empty,
      firstLecturer: first.lecturer,
      firstVisitingLecturer: first.visitingLecturer,
      isFirstVisitingLecturer: first.isVisitingLecturer,
      firstFacultyDepartmentId: lecturers[0].isVisiting
        ? first.visitingLecturer?.facultyDepartmentId || null
        : first.lecturer?.facultyDepartmentId || null,
    };

    if (allowTwoLecturers && lecturers.length > 1) {
      const second = this.resolveLecturer(lecturers[1].name, lecturers[1].isVisiting, userMap, visitingLecturerMap);
      result.secondLecturer = second.lecturer;
      result.secondVisitingLecturer = second.visitingLecturer;
      result.isSecondVisitingLecturer = second.isVisitingLecturer;
      result.secondFacultyDepartmentId = lecturers[1].isVisiting
        ? second.visitingLecturer?.facultyDepartmentId || null
        : second.lecturer?.facultyDepartmentId || null;
    }

    return result;
  }

  /**
   * Normalize tên giảng viên: loại bỏ dấu thừa, khoảng trắng thừa
   * VD: " Nguyễn Văn A, " => "Nguyễn Văn A"
   */
  private normalizeLecturerName(name: string): string {
    if (!name) return name;

    // Loại bỏ dấu phẩy, chấm, khoảng trắng ở đầu và cuối
    let normalized = name.trim().replace(/^[,.\s]+|[,.\s]+$/g, '');

    // Loại bỏ nhiều khoảng trắng liên tiếp thành 1 khoảng trắng
    normalized = normalized.replace(/\s+/g, ' ');

    return normalized;
  }

  /**
   * Parse tên giảng viên từ chuỗi lecturerName
   * Có thể có 1 hoặc 2 giảng viên, cách nhau bằng dấu ; hoặc ,
   * Nếu kết thúc bằng "(GVM)" thì là giảng viên mời
   * Loại bỏ học hàm/học vị (TS., GS.TS., PGS.TS., ThS., ...) trước khi trả về
   * Normalize tên (loại bỏ dấu thừa, khoảng trắng thừa)
   */
  private parseLecturerNames(lecturerName: string): Array<{ name: string; isVisiting: boolean }> {
    if (!lecturerName || lecturerName.trim() === '') {
      return [];
    }

    // Split by ; or ,
    const parts = lecturerName.split(/[;,+]/);
    const result: Array<{ name: string; isVisiting: boolean }> = [];

    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed === '' || trimmed.toLowerCase() === 'giảng viên mời') {
        continue;
      }

      const isVisiting = trimmed.endsWith('(GVM)');
      let name = isVisiting ? trimmed.substring(0, trimmed.length - 5).trim() : trimmed;

      // Loại bỏ số thứ tự ở đầu tên
      name = this.removeNumberPrefix(name);

      // Loại bỏ học hàm/học vị
      name = this.removeAcademicTitles(name);

      // Normalize tên (loại bỏ dấu thừa)
      name = this.normalizeLecturerName(name);

      if (name) {
        result.push({ name, isVisiting });
      }
    }

    return result;
  }

  /**
   * Loại bỏ số thứ tự ở đầu tên
   * VD: "1. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "10. Trần Thị B" => "Trần Thị B"
   *     "1) Lê Văn C" => "Lê Văn C"
   */
  private removeNumberPrefix(name: string): string {
    if (!name) return name;

    // Pattern: số (có thể nhiều chữ số) + dấu chấm hoặc dấu ngoặc đóng + khoảng trắng (tùy chọn)
    const numberPrefixPattern = /^\d+[.)]\s*/;

    return name.replace(numberPrefixPattern, '').trim();
  }

  /**
   * Loại bỏ học hàm/học vị khỏi tên giảng viên
   * VD: "TS. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "GS.TS. Trần Thị B" => "Trần Thị B"
   */
  private removeAcademicTitles(name: string): string {
    if (!name) return name;

    // Danh sách các học hàm/học vị phổ biến
    // Pattern: bắt đầu với học hàm/học vị, theo sau bởi dấu cách hoặc không có gì
    const titlePattern =
      /^(GS\.TS\.|PGS\.TS\.|GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|BS\.|BSCKII\.|BSCKI\.|Ths\.|Ts\.|Gs\.|Pgs\.)\s*/i;

    // Loại bỏ tất cả các học hàm/học vị ở đầu (có thể có nhiều)
    let cleanedName = name;
    let previousName = '';

    // Lặp cho đến khi không còn học hàm/học vị nào ở đầu
    while (cleanedName !== previousName) {
      previousName = cleanedName;
      cleanedName = cleanedName.replace(titlePattern, '').trim();
    }

    return cleanedName;
  }

  /**
   * Tìm giảng viên với tên có thể viết tắt
   * VD: "Hoàng Thanh Nam" có thể match với "Hoàng.T. Nam", "H.T. Nam"
   * Map key đã được normalize, nên cần so sánh cả chiều ngược lại
   */
  private findLecturerByName(
    name: string,
    userMap: Map<string, UserEntity>,
    visitingLecturerMap: Map<string, VisitingLecturerEntity>,
    isVisiting: boolean,
  ): { user?: UserEntity; visitingLecturer?: VisitingLecturerEntity } {
    const targetMap = isVisiting ? visitingLecturerMap : userMap;

    // Normalize tên tìm kiếm
    const normalizedSearchName = this.normalizeLecturerName(name);

    // 1. Thử exact match trước
    const exactMatch = targetMap.get(normalizedSearchName);
    if (exactMatch) {
      return isVisiting
        ? { visitingLecturer: exactMatch as VisitingLecturerEntity }
        : { user: exactMatch as UserEntity };
    }

    // 2. Thử tìm với pattern viết tắt
    // VD: "Hoàng.T. Nam" match với "Hoàng Thanh Nam"
    // VD: "Hoàng Thanh Nam" match với "Hoàng.T. Nam" (reverse)
    for (const [normalizedFullName, entity] of targetMap.entries()) {
      // So sánh 2 chiều vì không biết tên nào viết tắt
      if (
        this.isNameMatch(normalizedSearchName, normalizedFullName) ||
        this.isNameMatch(normalizedFullName, normalizedSearchName)
      ) {
        return isVisiting ? { visitingLecturer: entity as VisitingLecturerEntity } : { user: entity as UserEntity };
      }
    }

    return {};
  }

  /**
   * Kiểm tra xem 2 tên có match không (xử lý viết tắt)
   * VD: "Hoàng.T. Nam" match với "Hoàng Thanh Nam"
   *     "H.T.Nam" match với "Hoàng Thanh Nam"
   *     "Hoàng.T.Nam" match với "Hoàng Thanh Nam"
   */
  private isNameMatch(abbreviatedName: string, fullName: string): boolean {
    // Normalize cả 2 tên
    const abbr = abbreviatedName.toLowerCase().trim();
    const full = fullName.toLowerCase().trim();

    // Nếu giống nhau hoàn toàn
    if (abbr === full) return true;

    // Split tên viết tắt - xử lý cả pattern có và không có khoảng trắng
    // VD: "H.T.Nam" hoặc "H.T. Nam" hoặc "Hoàng.T.Nam"
    let abbrParts: string[];
    if (abbr.includes('.')) {
      // Nếu có dấu chấm, split theo dấu chấm và khoảng trắng
      // Replace multiple dots/spaces with single space, then split
      const normalized = abbr
        .replace(/\.\s*/g, '.') // Normalize ". " thành "."
        .replace(/\./g, ' ') // Replace "." thành " "
        .replace(/\s+/g, ' '); // Multiple spaces thành single space
      abbrParts = normalized.split(/\s+/).filter((p) => p.length > 0);
    } else {
      abbrParts = abbr.split(/\s+/);
    }

    // Split tên đầy đủ
    const fullParts = full.split(/\s+/);

    // Nếu số từ khác nhau thì không match
    if (abbrParts.length !== fullParts.length) return false;

    // Kiểm tra từng từ
    for (let i = 0; i < abbrParts.length; i++) {
      const abbrWord = abbrParts[i].toLowerCase();
      const fullWord = fullParts[i].toLowerCase();

      // Nếu là chữ viết tắt (1 ký tự) thì chỉ cần check ký tự đầu
      if (abbrWord.length === 1) {
        if (fullWord[0] !== abbrWord[0]) {
          return false;
        }
      } else {
        // Nếu không phải viết tắt thì phải giống nhau
        if (abbrWord !== fullWord) {
          return false;
        }
      }
    }

    return true;
  }
}
