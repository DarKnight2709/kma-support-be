import { BadRequestException, INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { isValid, parse, parseISO } from 'date-fns';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CrowdedClassCoefficient } from 'src/modules/settings/dto/crowded-class-coefficient.dto';
import { SKIP_PERMISSION_KEY } from '../decorators/protected.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { IRouteInfo } from '../types';

export function buildFullPath(...segments: string[]) {
  // 1. Lọc bỏ các segment không phải string hoặc rỗng
  const validSegments = segments.filter((seg) => typeof seg === 'string' && seg.trim() !== '').map((seg) => seg.trim());

  // 2. Bỏ tất cả dấu '/' ở đầu/cuối từng segment, rồi ghép chúng lại
  const joined = validSegments
    .map((seg) => seg.replace(/^\/+|\/+$/g, '')) // xóa slash đầu và cuối của mỗi segment
    .join('/'); // ghép bằng '/'

  // 3. Thêm slash dẫn đầu, loại bỏ slash thừa, xóa slash cuối
  return ('/' + joined) // đảm bảo có slash đầu
    .replace(/\/+/g, '/') // xóa slash thừa
    .replace(/\/$/, ''); // xóa slash cuối
}

// Sử dụng RequestMethod enum từ NestJS
export function getHttpMethodName(methodCode: number): string {
  const methodNames = {
    [RequestMethod.GET]: 'GET',
    [RequestMethod.POST]: 'POST',
    [RequestMethod.PUT]: 'PUT',
    [RequestMethod.DELETE]: 'DELETE',
    [RequestMethod.PATCH]: 'PATCH',
    [RequestMethod.ALL]: 'ALL',
    [RequestMethod.OPTIONS]: 'OPTIONS',
    [RequestMethod.HEAD]: 'HEAD',
    [RequestMethod.SEARCH]: 'SEARCH',
  };

  return methodNames[methodCode] || `UNKNOWN(${methodCode})`;
}

export function getRoutesInfo(app: INestApplication): IRouteInfo[] {
  const routes: IRouteInfo[] = [];

  try {
    // Lấy ModulesContainer
    const modulesContainer = (app as any).container?.modules;

    if (!modulesContainer) {
      console.log('Could not access modules container');
      return routes;
    }

    // Duyệt qua tất cả modules
    for (const [moduleKey, moduleWrapper] of modulesContainer) {
      const moduleRef = moduleWrapper?.metatype;
      const moduleName = moduleRef?.name || 'UnknownModule';

      // Duyệt qua controllers của module
      const controllers = moduleWrapper?.controllers;
      if (!controllers) continue;

      for (const [controllerKey, controllerWrapper] of controllers) {
        const controllerRef = controllerWrapper?.metatype;
        const controllerName = controllerRef?.name || 'UnknownController';

        // Lấy base path của controller
        const controllerPath = Reflect.getMetadata(PATH_METADATA, controllerRef) || '';

        // Lấy tất cả methods của controller
        const prototype = controllerRef?.prototype;
        if (!prototype) continue;

        const methodNames = Object.getOwnPropertyNames(prototype);

        methodNames.forEach((methodName) => {
          if (methodName === 'constructor') return;

          const method = prototype[methodName];
          if (typeof method !== 'function') return;

          // Lấy metadata
          const methodPath = Reflect.getMetadata(PATH_METADATA, method);
          const httpMethodCode = Reflect.getMetadata(METHOD_METADATA, method);

          if (methodPath !== undefined && httpMethodCode !== undefined) {
            // Kiểm tra xem controller hoặc method có được đánh dấu IsPublic hoặc IsProtected không
            const isPublicOnController = Reflect.getMetadata(IS_PUBLIC_KEY, controllerRef);
            const isPublicOnMethod = Reflect.getMetadata(IS_PUBLIC_KEY, method);
            const isProtectedOnController = Reflect.getMetadata(SKIP_PERMISSION_KEY, controllerRef);
            const isProtectedOnMethod = Reflect.getMetadata(SKIP_PERMISSION_KEY, method);

            // Bỏ qua nếu có decorator IsPublic hoặc IsProtected
            if (isPublicOnController || isPublicOnMethod || isProtectedOnController || isProtectedOnMethod) {
              return;
            }

            const fullPath = buildFullPath(controllerPath, methodPath);

            // Convert method code to string
            const methodString = getHttpMethodName(httpMethodCode);

            routes.push({
              module: moduleName,
              controller: controllerName,
              method: methodString,
              path: fullPath,
              handler: methodName,
            });
          }
        });
      }
    }
  } catch (error) {
    console.error('Error getting routes info:', error);
  }

  return routes;
}

/**
 * Trích xuất educational system entity từ className
 * VD: "An toàn cho IoT-2-24 (CHAT1101)" => tìm hệ đào tạo có code "CHAT1101", "CHAT", "CH", hoặc "C"
 *     "Khóa học (A20C8D701)_103" => tìm "A20C8D701"
 *     "Môn học (Bồi dưỡng cho ATB01)" => tìm "ATB01"
 *     "Giáo dục thể chất 5-1-25 (C8D701)-bóng đá" => tìm "C8D701"
 * Ưu tiên khớp chính xác nhất (CHAT1101 > CHAT > CH > C)
 * @returns EducationalSystemEntity nếu tìm thấy, undefined nếu không tìm thấy
 */
export function extractEducationalSystem(
  className: string,
  educationalSystemMap: Map<string, EducationalSystemEntity>,
): EducationalSystemEntity | undefined {
  // Extract TẤT CẢ các phần trong ngoặc, lấy phần cuối cùng
  const allMatches = className.match(/\(([^)]+)\)/g);
  if (!allMatches || allMatches.length === 0) {
    return undefined;
  }

  // Lấy ngoặc cuối cùng và loại bỏ dấu ngoặc
  const lastMatch = allMatches[allMatches.length - 1];
  const contentInBracket = lastMatch.replace(/[()]/g, '').trim().toUpperCase();

  // Extract tất cả các mã code có thể có trong chuỗi
  // Pattern: bắt đầu bằng CHỮ, theo sau bởi chữ/số (VD: CHAT1101, C8D701, ATB01, CH5L, C)
  // Tách lấy rồi lấy phần đầu tiên đến khi gặp số
  const codePatterns = contentInBracket.match(/^[^\d]+/);

  if (!codePatterns || codePatterns.length === 0) {
    return undefined;
  }

  const code = codePatterns[0];

  // Thử khớp chính xác trước
  if (educationalSystemMap.has(code)) {
    return educationalSystemMap.get(code)!;
  }

  // Thử khớp theo độ dài giảm dần để tìm prefix dài nhất
  // VD: CHAT1101 => thử CHAT110, CHAT11, CHAT1, CHAT, CHA, CH, C
  for (let len = code.length - 1; len >= 1; len--) {
    const prefix = code.substring(0, len);
    if (educationalSystemMap.has(prefix)) {
      return educationalSystemMap.get(prefix)!;
    }
  }

  return undefined;
}

/**
 * Kiểm tra xem 2 tên có match không (xử lý viết tắt)
 * VD: "Hoàng.T. Nam" match với "Hoàng Thanh Nam"
 *     "H.T.Nam" match với "Hoàng Thanh Nam"
 *     "Hoàng.T.Nam" match với "Hoàng Thanh Nam"
 */
export function isNameMatch(abbreviatedName: string, fullName: string): boolean {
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

/**
 * Normalize tên giảng viên: loại bỏ dấu thừa, khoảng trắng thừa
 * VD: " Nguyễn Văn A, " => "Nguyễn Văn A"
 */
export function normalizeLecturerName(name: string): string {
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
export function parseLecturerNames(lecturerName: string): Array<{ name: string; isVisiting: boolean }> {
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
    name = removeNumberPrefix(name);

    // Loại bỏ học hàm/học vị
    name = removeAcademicTitles(name);

    // Normalize tên (loại bỏ dấu thừa)
    name = normalizeLecturerName(name);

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
export function removeNumberPrefix(name: string): string {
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
export function removeAcademicTitles(name: string): string {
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
export function findLecturerByName(
  name: string,
  userMap: Map<string, UserEntity>,
  visitingLecturerMap: Map<string, VisitingLecturerEntity>,
  isVisiting: boolean,
): { user?: UserEntity; visitingLecturer?: VisitingLecturerEntity } {
  const targetMap = isVisiting ? visitingLecturerMap : userMap;

  // Normalize tên tìm kiếm
  const normalizedSearchName = normalizeLecturerName(name);

  // 1. Thử exact match trước
  const exactMatch = targetMap.get(normalizedSearchName);
  if (exactMatch) {
    return isVisiting ? { visitingLecturer: exactMatch as VisitingLecturerEntity } : { user: exactMatch as UserEntity };
  }

  // 2. Thử tìm với pattern viết tắt
  // VD: "Hoàng.T. Nam" match với "Hoàng Thanh Nam"
  // VD: "Hoàng Thanh Nam" match với "Hoàng.T. Nam" (reverse)
  for (const [normalizedFullName, entity] of targetMap.entries()) {
    // So sánh 2 chiều vì không biết tên nào viết tắt
    if (
      isNameMatch(normalizedSearchName, normalizedFullName) ||
      isNameMatch(normalizedFullName, normalizedSearchName)
    ) {
      return isVisiting ? { visitingLecturer: entity as VisitingLecturerEntity } : { user: entity as UserEntity };
    }
  }

  return {};
}

/**
 * Gán giảng viên vào first và second
 * Logic:
 * - Nếu lecturerName = "Giảng viên mời" → isFirstVisitingLecturer = true
 * - Nếu hệ đào tạo có countLecturer = 2 → Cho phép 2 giảng viên
 * - Nếu hệ đào tạo có countLecturer khác 2 → Chỉ lấy giảng viên đầu tiên
 */
export function assignLecturers(
  lecturerName: string | undefined,
  userMap: Map<string, UserEntity>,
  visitingLecturerMap: Map<string, VisitingLecturerEntity>,
  educationalSystem?: EducationalSystemEntity,
  allowTwoLecturersOverride?: boolean,
): {
  firstLecturerId: string | null;
  firstVisitingLecturerId: string | null;
  isFirstVisitingLecturer: boolean;
  secondLecturerId: string | null;
  secondVisitingLecturerId: string | null;
  isSecondVisitingLecturer: boolean;
  firstFacultyDepartmentId: string | null;
  secondFacultyDepartmentId: string | null;
} {
  const result = {
    firstLecturerId: null as string | null,
    firstVisitingLecturerId: null as string | null,
    isFirstVisitingLecturer: false,
    secondLecturerId: null as string | null,
    secondVisitingLecturerId: null as string | null,
    isSecondVisitingLecturer: false,
    firstFacultyDepartmentId: null as string | null,
    secondFacultyDepartmentId: null as string | null,
  };

  // Trường hợp đặc biệt: "Giảng viên mời"
  if (lecturerName && lecturerName.trim().toLowerCase() === 'giảng viên mời') {
    result.isFirstVisitingLecturer = true;
    result.isSecondVisitingLecturer = true;
    return result;
  }

  if (!lecturerName || lecturerName.trim() === '') {
    return result;
  }

  const lecturers = parseLecturerNames(lecturerName);

  // Kiểm tra xem có cho phép 2 giảng viên không
  let allowTwoLecturers = educationalSystem && educationalSystem.countLecturer === 2;

  // Ghi đè nếu có tham số truyền vào
  if (allowTwoLecturersOverride !== undefined) {
    allowTwoLecturers = allowTwoLecturersOverride;
  }

  // Assign first lecturer
  if (lecturers.length > 0) {
    const first = lecturers[0];

    if (first.isVisiting) {
      let found = findLecturerByName(first.name, userMap, visitingLecturerMap, true);

      if (found.visitingLecturer) {
        result.firstVisitingLecturerId = found.visitingLecturer.id;
        result.isFirstVisitingLecturer = true;
        result.firstFacultyDepartmentId = found.visitingLecturer.facultyDepartmentId || null;
      } else {
        found = findLecturerByName(first.name, userMap, visitingLecturerMap, false);

        if (found.user) {
          result.firstLecturerId = found.user.id;
          result.isFirstVisitingLecturer = false;
          result.firstFacultyDepartmentId = found.user.facultyDepartmentId || null;
        }
      }
    } else {
      let found = findLecturerByName(first.name, userMap, visitingLecturerMap, false);

      if (found.user) {
        result.firstLecturerId = found.user.id;
        result.isFirstVisitingLecturer = false;
        result.firstFacultyDepartmentId = found.user.facultyDepartmentId || null;
      } else {
        found = findLecturerByName(first.name, userMap, visitingLecturerMap, true);

        if (found.visitingLecturer) {
          result.firstVisitingLecturerId = found.visitingLecturer.id;
          result.isFirstVisitingLecturer = true;
          result.firstFacultyDepartmentId = found.visitingLecturer.facultyDepartmentId || null;
        }
      }
    }

    // Assign second lecturer (chỉ nếu là Cao học hoặc Nghiên cứu sinh)
    if (allowTwoLecturers && lecturers.length > 1) {
      const second = lecturers[1];
      if (second.isVisiting) {
        let found = findLecturerByName(second.name, userMap, visitingLecturerMap, true);

        if (found.visitingLecturer) {
          result.secondVisitingLecturerId = found.visitingLecturer.id;
          result.isSecondVisitingLecturer = true;
          result.secondFacultyDepartmentId = found.visitingLecturer.facultyDepartmentId || null;
        } else {
          found = findLecturerByName(second.name, userMap, visitingLecturerMap, false);

          if (found.user) {
            result.secondLecturerId = found.user.id;
            result.isSecondVisitingLecturer = false;
            result.secondFacultyDepartmentId = found.user.facultyDepartmentId || null;
          }
        }
      } else {
        let found = findLecturerByName(second.name, userMap, visitingLecturerMap, false);

        if (found.user) {
          result.secondLecturerId = found.user.id;
          result.isSecondVisitingLecturer = false;
          result.secondFacultyDepartmentId = found.user.facultyDepartmentId || null;
        } else {
          found = findLecturerByName(second.name, userMap, visitingLecturerMap, true);

          if (found.visitingLecturer) {
            result.secondVisitingLecturerId = found.visitingLecturer.id;
            result.isSecondVisitingLecturer = true;
            result.secondFacultyDepartmentId = found.visitingLecturer.facultyDepartmentId || null;
          }
        }
      }
    }
  }

  return result;
}

/**
 * Parse danh sách giảng viên được phép từ lecturerName (TKB)
 * Return: Danh sách tên giảng viên đã được normalize
 */
export function parseAllowedLecturers(lecturerName: string | undefined): Array<{ name: string; isVisiting: boolean }> {
  if (!lecturerName || lecturerName.trim() === '' || lecturerName.trim().toLowerCase().includes('giảng viên mời')) {
    // Nếu là "Giảng viên mời" thì cho phép tất cả
    return [];
  }

  return parseLecturerNames(lecturerName);
}

/**
 * Kiểm tra xem giảng viên có trong danh sách allowed không
 * Sử dụng fuzzy matching để so sánh tên
 */
export function isLecturerAllowed(
  lecturerFullName: string,
  allowedLecturers: Array<{ name: string; isVisiting: boolean }>,
  isVisiting: boolean,
): boolean {
  // Nếu danh sách rỗng (TKB = "Giảng viên mời") thì cho phép tất cả
  if (allowedLecturers.length === 0) {
    return true;
  }

  const normalizedFullName = normalizeLecturerName(lecturerFullName);

  for (const allowed of allowedLecturers) {
    // Kiểm tra loại giảng viên phải match
    if (allowed.isVisiting !== isVisiting) {
      continue;
    }

    // So sánh tên với fuzzy matching (2 chiều)
    if (isNameMatch(normalizedFullName, allowed.name) || isNameMatch(allowed.name, normalizedFullName)) {
      return true;
    }
  }

  return false;
}

export function calculateCrowdClassCoefficientWithConvention(
  studentCount: number,
  crowdClassCoefficientConvention: CrowdedClassCoefficient[],
): number {
  for (const coefficient of crowdClassCoefficientConvention) {
    if (studentCount >= coefficient.min && studentCount <= (coefficient.max ?? Infinity)) {
      return coefficient.coefficient;
    }
  }
  return 1.0;
}

export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function numberToVietnameseWords(num: number): string {
  try {
    if (num === 0) return 'Không đồng';

    const units = ['', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const tens = [
      '',
      'mười',
      'hai mươi',
      'ba mươi',
      'bốn mươi',
      'năm mươi',
      'sáu mươi',
      'bảy mươi',
      'tám mươi',
      'chín mươi',
    ];
    const scales = ['', 'nghìn', 'triệu', 'tỷ'];

    const readGroup = (n: number): string => {
      let result = '';
      const hundred = Math.floor(n / 100);
      const ten = Math.floor((n % 100) / 10);
      const unit = n % 10;

      if (hundred > 0) {
        result += units[hundred] + ' trăm';
        if (ten === 0 && unit > 0) result += ' lẻ';
      }

      if (ten > 1) {
        result += (result ? ' ' : '') + tens[ten];
        if (unit === 1) result += ' mốt';
        else if (unit === 5 && ten > 0) result += ' lăm';
        else if (unit > 0) result += ' ' + units[unit];
      } else if (ten === 1) {
        result += (result ? ' ' : '') + 'mười';
        if (unit === 5) result += ' lăm';
        else if (unit > 0) result += ' ' + units[unit];
      } else if (unit > 0) {
        result += (result ? ' ' : '') + units[unit];
      }

      return result.trim();
    };

    let result = '';
    let scaleIndex = 0;
    let absNum = Math.abs(Math.floor(num));

    while (absNum > 0) {
      const group = absNum % 1000;
      if (group > 0) {
        const groupText = readGroup(group);
        const scale = scales[scaleIndex] || '';
        result = groupText + (scale ? ' ' + scale : '') + (result ? ' ' + result : '');
      }
      absNum = Math.floor(absNum / 1000);
      scaleIndex++;
    }

    result = result.charAt(0).toUpperCase() + result.slice(1);
    return result + ' đồng';
  } catch (error) {
    console.error('Error converting number to Vietnamese words:', error);
    return 'Không xác định';
  }
}

const SUPPORTED_FORMATS = [
  'yyyy-MM-dd', // ISO
  'dd/MM/yyyy', // VN
  'd/M/yyyy',
  'MM/dd/yyyy', // US
  'M/d/yyyy',
  'dd-MM-yyyy',
  'd-M-yyyy',
];

export function normalizeToPgDate(input: string | Date | number): Date {
  if (!input) {
    throw new BadRequestException('Date is required');
  }

  // 1️⃣ Nếu đã là Date
  if (input instanceof Date && isValid(input)) {
    return input;
  }

  if (typeof input !== 'string') {
    throw new BadRequestException(`Invalid date type: ${typeof input}`);
  }

  const value = input.trim();

  // 2️⃣ ISO chuẩn (ưu tiên)
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    const iso = parseISO(value);
    if (isValid(iso)) return iso;
  }

  // 3️⃣ Thử parse theo danh sách format
  for (const format of SUPPORTED_FORMATS) {
    const parsed = parse(value, format, new Date());
    if (isValid(parsed)) {
      return parsed;
    }
  }

  // 4️⃣ Timestamp
  if (!isNaN(Number(value))) {
    const parsed = new Date(Number(value));
    if (isValid(parsed)) return parsed;
  }

  throw new BadRequestException(`Invalid date format: ${input}`);
}

export type DateFormatStyle = 'numeric' | 'text';

export function formatDate(date: Date | string | null | undefined, style: DateFormatStyle = 'numeric'): string {
  if (!date) return '';

  try {
    const dateObj = typeof date === 'string' ? normalizeToPgDate(date) : new Date(date);

    if (isNaN(dateObj.getTime())) return '';

    const day = dateObj.getDate().toString().padStart(2, '0');
    const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
    const year = dateObj.getFullYear();

    if (style === 'text') {
      return `ngày ${day} tháng ${month} năm ${year}`;
    }

    // numeric (dd/MM/yyyy)
    return dateObj.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch (error) {
    console.error('Error formatting date:', error);
    return '';
  }
}

export const addOneDay = (date: string | Date) => {
  const d = new Date(date);
  d.setDate(d.getDate() + 1);
  return d;
};

/**
 * Format số hợp đồng với cấu trúc: {ký_tự_trước}{số_3_chữ_số}{ký_tự_sau}
 * VD: "ABC" + 5 + "XYZ" => "ABC005XYZ"
 */
export function formatContractNumber(
  firstCharacter: string | undefined,
  number: number | undefined,
  lastCharacter: string | undefined,
): string {
  if (!number) return '';

  const prefix = firstCharacter || '';
  const numStr = String(number).padStart(3, '0');
  const suffix = lastCharacter || '';

  return `${prefix}${numStr}${suffix}`;
}

/** Format số hợp đồng kèm hậu tố /HĐ-ĐT */
export function formatContractDisplay(
  firstChar: string | undefined,
  number: number | undefined,
  lastChar: string | undefined,
): string {
  const formatted = formatContractNumber(firstChar, number, lastChar);
  const display = number && formatted.length > 0 ? formatted : '            ';
  return `${display}/HĐ-ĐT`;
}

export function generateFileName(originalName: string, folderPath?: string): string {
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  const extension = originalName.split('.').pop();
  const filename = `${sanitizeFilename(originalName.split('.').shift() || '')}-${timestamp}-${randomSuffix}.${extension}`;
  return `${folderPath ? folderPath + '/' : ''}${filename}`;
}

export function sanitizeFilename(name: string): string {
  try {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  } catch (error) {
    console.error('Error sanitizing filename:', error);
    return '';
  }
}

export function formatMoney(amount: number): string {
  if (Number.isNaN(amount)) return new Intl.NumberFormat('vi-VN').format(0);
  return new Intl.NumberFormat('vi-VN').format(Number(amount));
}

export function getGenderTitle(gender: string): string {
  if (gender.toLowerCase() === 'male') return 'Ông';
  if (gender.toLowerCase() === 'female') return 'Bà';
  return 'Ông/Bà';
}

export function cleanBankText(text?: string): string {
  if (!text || typeof text !== 'string') return '';

  return (
    text
      .trim()
      // xoá tiền tố "Ngân hàng", "NH", "Ngân Hàng:", ...
      .replace(/^(ngân hàng|nh)\b[\s:–—-]*/iu, '')
      // xoá tiền tố "Chi nhánh", "CN", "Chi nhánh:", ...
      .replace(/^(chi nhánh|cn)\b[\s:–—-]*/iu, '')
      // xoá các khoảng trắng / gạch / dấu : thừa ở đầu hoặc cuối
      .replace(/^[\s:–—-]+|[\s:–—-]+$/gu, '')
      // xoá spacing thừa còn lại
      .trim()
  );
}

export function cleanBankNameAndBranch(bankName?: string, bankBranch?: string) {
  const cleanName = cleanBankText(bankName);
  const cleanBranch = cleanBankText(bankBranch);

  // Nếu 1 trong 2 rỗng — chỉ trả về cái có giá trị
  if (!cleanName) return `Ngân hàng: ${cleanBranch}`;
  if (!cleanBranch) return `Chi nhánh: ${cleanName}`;

  return `Ngân hàng: ${cleanName} - Chi nhánh: ${cleanBranch}`;
}
