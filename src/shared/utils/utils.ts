import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { IS_PROTECTED_KEY } from '../decorators/protected.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { IRouteInfo } from '../types';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { CrowdedClassCoefficient } from 'src/modules/settings/dto/crowded-class-coefficient.dto';
import { KyHoc } from '../enums/semester.enum';

export function buildFullPath(...segments: string[]) {
  // 1. Lọc bỏ các segment không phải string hoặc rỗng
  const validSegments = segments
    .filter((seg) => typeof seg === 'string' && seg.trim() !== '')
    .map((seg) => seg.trim());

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
        const controllerPath =
          Reflect.getMetadata(PATH_METADATA, controllerRef) || '';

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
            const isPublicOnController = Reflect.getMetadata(
              IS_PUBLIC_KEY,
              controllerRef,
            );
            const isPublicOnMethod = Reflect.getMetadata(IS_PUBLIC_KEY, method);
            const isProtectedOnController = Reflect.getMetadata(
              IS_PROTECTED_KEY,
              controllerRef,
            );
            const isProtectedOnMethod = Reflect.getMetadata(
              IS_PROTECTED_KEY,
              method,
            );

            // Bỏ qua nếu có decorator IsPublic hoặc IsProtected
            if (
              isPublicOnController ||
              isPublicOnMethod ||
              isProtectedOnController ||
              isProtectedOnMethod
            ) {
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
  const contentInBracket = lastMatch
    .replace(/[()]/g, '')
    .trim()
    .toUpperCase();

  // Extract tất cả các mã code có thể có trong chuỗi
  // Pattern: bắt đầu bằng CHỮ, theo sau bởi chữ/số (VD: CHAT1101, C8D701, ATB01, CH5L, C)
  // Sử dụng word boundary hoặc tách theo các ký tự đặc biệt
  const codePatterns = contentInBracket.match(/[A-Z][A-Z0-9]*/g);

  if (!codePatterns || codePatterns.length === 0) {
    return undefined;
  }

  // Thử match với từng code tìm được (ưu tiên code dài nhất)
  // Sort theo độ dài giảm dần
  const sortedCodes = [...new Set(codePatterns)].sort(
    (a, b) => b.length - a.length,
  );

  for (const code of sortedCodes) {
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
  }

  return undefined;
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


export function getSemester(startDateStr: string, endDateStr: string): KyHoc {
  const startMonth = new Date(startDateStr).getMonth() + 1;
  const endMonth = new Date(endDateStr).getMonth() + 1;

  switch (true) {
    case startMonth >= 8 && endMonth <= 10:
      return KyHoc.KI_1_1;
    case startMonth >= 10 && endMonth <= 12:
      return KyHoc.KI_1_2;
    case startMonth >= 1 && endMonth <= 4:
      return KyHoc.KI_2_1;
    case startMonth >= 4 && endMonth <= 7:
      return KyHoc.KI_2_2;
    case startMonth >= 8 && endMonth <= 12:
      return KyHoc.KI_1_2;
    case startMonth >= 1 && endMonth <= 7:
      return KyHoc.KI_2_2;
    default:
      return KyHoc.KI_2_2;
  }
}