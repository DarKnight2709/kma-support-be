import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { LecturerStandardsResult, VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import {
  formatContractNumber,
  formatDate,
  numberToVietnameseWords,
  round2,
  sanitizeFilename,
} from 'src/shared/utils/utils';
import { DataSource } from 'typeorm';
import { calucateTax } from 'src/shared/queries/helpers/money-lookup.helper';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { TaxSettingDto } from '../../../settings/dto/tax-setting';
import { ExportAppendixDto } from '../../contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import * as path from 'path';
import * as fs from 'fs';
import * as XlsxTemplate from 'xlsx-template';
import { generateSheetName } from 'src/shared/utils/generateSheetName';

interface LecturerData {
  stt: number;
  lecturerName: string;
  courseName: string;
  className: string;
  semester: { id: string; name: string };
  startDate: string; // dạng dd/MM/yyyy
  endDate: string; // dạng dd/MM/yyyy
  currentAddress: string;
  standardHours: number;
  academicTitle: string;
  salaryCoefficient: number;
  hourlyRate: number;
  gross: number;
  tax: number;
  net: number;
}

type TransformDataType = {
  data: LecturerData[];
  startDate: string;
  endDate: string;
  contractNumber: string;
  liquidationNumber: string;
};

type TemplateDataItem = {
  stt: number;
  hoVaTen: string;
  tenHocPhan: string;
  tenLop: string;
  soTiet: number;
  thoiGianThucHien: string;
  hocKy: string;
  diaChi: string;
  hocVi: string;
  heSoLuong: number;
  mucThanhToan: number;
  thanhTien: number;
  tienThue: number;
  conLai: number;
};

type TemplateDataType = {
  tongHop?: TemplateDataItem[];
  phuLuc?: TemplateDataItem[];
  tieuDe?: string;
  tongSoTiet: number;
  tongTien: number;
  tongTienThue: number;
  tongTienConLai: number;
  tongTienBangChu?: string;
};

@Injectable()
export class ExportAppendixService {
  private readonly logger = new Logger(ExportAppendixService.name);
  private readonly templatesFolderPath = path.join('./templates');
  private readonly phuLucHopDongTemplatePath = path.join(this.templatesFolderPath, 'phu-luc-hop-dong.xlsx');
  private readonly SHEET_NAME_TONG_HOP = 'Tổng hợp';
  private readonly SHEET_NAME_TEMPLATE = 'template';

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  async exportAppendix(
    dto: ExportAppendixDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (dto.facultyDepartmentId && !isAdmin && !permission.scope.includes(dto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục hợp đồng giảng viên mời ở khoa này');
    }

    const { semesterIds, semesters } = await extractSemesterIds(dto.semesterId, this.dataSource);
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: res } = await service.queryWithStandards(
      {
        ...dto,
        semesterId: semesterIds,
        facultyDepartmentId: dto.facultyDepartmentId
          ? dto.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
        isVisitingLecturerApproved: true,
      },
      {
        groupBy: 'educationalSystem',
        includeDetailFields: true,
        includeDetail: true,
        includeContractNumbers: true,
        includeStartEndDate: true,
        onlyOfficeApproved: true,
      },
    );

    const taxSettings = await this.settingsHelperService.getTaxSetting();

    if (!res || !res.length) {
      throw new NotFoundException('Không có hồ sơ giảng viên mời hợp lệ để xuất');
    }

    const transformedData = this.transformData(res, taxSettings);

    if (!fs.existsSync(this.phuLucHopDongTemplatePath)) {
      this.logger.error(`Template phụ lục hợp đồng không tồn tại tại đường dẫn: ${this.phuLucHopDongTemplatePath}`);
      throw new BadRequestException('Template phụ lục hợp đồng không tồn tại');
    }
    const data = fs.readFileSync(this.phuLucHopDongTemplatePath);
    const template = new XlsxTemplate(data);

    // Chuẩn bị dữ liệu cho sheet tổng hợp
    const tongHop: TemplateDataItem[] = [];

    // 1. Lặp qua từng giảng viên
    for (const [lecturerName, lecturerData] of transformedData) {
      // Sheet name không được chứa ký tự đặc biệt và không quá 31 ký tự
      const sheetName1 = generateSheetName(`${lecturerName}_1`);
      const sheetName2 = generateSheetName(`${lecturerName}_2`);

      // Nhân bản 2 sheet từ sheet template
      template.copySheet(this.SHEET_NAME_TEMPLATE, sheetName1);
      template.copySheet(this.SHEET_NAME_TEMPLATE, sheetName2);

      // Tiêu đề của sheet
      const title1 = `Hợp đồng số: ${lecturerData.contractNumber || '                 '} /HĐ-ĐT ${formatDate(lecturerData.startDate, 'text')}`;
      const title2 = `Kèm theo biên bản nghiệm thu Hợp đồng số: ${lecturerData.liquidationNumber || '                 '}/HĐNT-ĐT ${formatDate(lecturerData.endDate, 'text')}`;

      // Chuẩn bị dữ liệu cho cả 2 sheet
      const phuLuc: TemplateDataItem[] = [];

      lecturerData.data.forEach((item, index) => {
        const templateItem: TemplateDataItem = {
          stt: index + 1,
          hoVaTen: item.lecturerName,
          tenHocPhan: item.courseName,
          tenLop: item.className,
          soTiet: item.standardHours,
          thoiGianThucHien: `${item.startDate} - ${item.endDate}`,
          hocKy: item.semester.name,
          diaChi: item.currentAddress,
          hocVi: item.academicTitle,
          heSoLuong: item.salaryCoefficient,
          mucThanhToan: item.hourlyRate,
          thanhTien: item.gross,
          tienThue: item.tax,
          conLai: item.net,
        };

        phuLuc.push(templateItem);
        tongHop.push(templateItem);
      });

      const tongSoTiet = phuLuc.reduce((acc, item) => acc + item.soTiet, 0);
      const tongTien = phuLuc.reduce((acc, item) => acc + item.thanhTien, 0);
      const tongTienThue = phuLuc.reduce((acc, item) => acc + item.tienThue, 0);
      const tongTienConLai = phuLuc.reduce((acc, item) => acc + item.conLai, 0);

      const totalInWords = numberToVietnameseWords(tongTien);
      const tongTienBangChu = `${totalInWords.charAt(0).toUpperCase() + totalInWords.slice(1)} chẵn.`;

      const templateData: TemplateDataType = {
        phuLuc,
        tongSoTiet,
        tongTien,
        tongTienThue,
        tongTienConLai,
        tongTienBangChu,
      };

      const templateData1: TemplateDataType = {
        ...templateData,
        tieuDe: title1,
      };
      const templateData2: TemplateDataType = {
        ...templateData,
        tieuDe: title2,
      };

      template.substitute(sheetName1, templateData1);
      template.substitute(sheetName2, templateData2);
    }

    const tongSoTiet = tongHop.reduce((acc, item) => acc + item.soTiet, 0);
    const tongTien = tongHop.reduce((acc, item) => acc + item.thanhTien, 0);
    const tongTienThue = tongHop.reduce((acc, item) => acc + item.tienThue, 0);
    const tongTienConLai = tongHop.reduce((acc, item) => acc + item.conLai, 0);

    const templateData: TemplateDataType = {
      tongHop,
      tongSoTiet,
      tongTien,
      tongTienThue,
      tongTienConLai,
    };

    template.substitute(this.SHEET_NAME_TONG_HOP, templateData);

    // Xoá sheet phụ lục template
    template.deleteSheet(this.SHEET_NAME_TEMPLATE);

    const firstStandard = res[0].firstVisitingStandards?.[0] || res[0].secondVisitingStandards?.[0];
    const filename = this.generateFilename(dto, {
      academicYearCode: firstStandard?.academicYear?.yearCode || '',
      semester: {
        id: semesters[0].id || '',
        name: semesters[0].name || '',
      },
      educationalSystem: {
        educationLevels: firstStandard?.educationalSystem?.educationLevels || '',
        tuitions: firstStandard?.educationalSystem?.tuitions || '',
      },
      facultyDepartment: {
        name: firstStandard?.facultyDepartment?.name || '',
      },
      lecturerName: res[0].fullName,
    });

    const buffer = template.generate({ type: 'nodebuffer' });

    return { buffer: Buffer.from(buffer), filename };
  }

  private transformData(lecturer: LecturerStandardsResult[], taxSettings: TaxSettingDto) {
    const result = new Map<string, TransformDataType>();
    const nameCount = new Map<string, number>();

    lecturer.forEach((item) => {
      const transformData: TransformDataType = {
        data: [...(item.firstVisitingStandards || []), ...(item.secondVisitingStandards || [])].map(
          (standard, index) => {
            const gross = round2(standard.educationalSystem.money * standard.standardHours);
            const { net, tax } = calucateTax(gross, taxSettings, item.educationalSystem?.tax === 0);

            return {
              stt: index + 1,
              lecturerName: item.fullName,
              courseName: this.extractClassName(standard.className),
              className: this.extractClassCode(standard.className),
              semester: {
                id: standard.semester.id,
                name: standard.semester.name,
              },
              startDate: formatDate(standard.startDate),
              endDate: formatDate(standard.endDate),
              currentAddress: item.currentAddress || '',
              standardHours: standard.standardHours,
              academicTitle: item.academicCredential?.name || '',
              salaryCoefficient: item.salaryCoefficient,
              hourlyRate: standard.educationalSystem?.money || 0,
              gross: gross || 0,
              tax: tax || 0,
              net: net || 0,
            };
          },
        ),

        startDate: item.startDate ? formatDate(item.startDate) : '',
        endDate: item.endDate ? formatDate(item.endDate) : '',
        contractNumber: formatContractNumber(
          item.educationalSystem?.firstCharacter,
          item.educationalSystem?.contractNumber,
          item.educationalSystem?.lastCharacter,
        ),
        liquidationNumber: formatContractNumber(
          item.educationalSystem?.firstCharacter,
          item.educationalSystem?.liquidationNumber,
          item.educationalSystem?.lastCharacter,
        ),
      };

      const baseName = item.fullName;
      const count = nameCount.get(baseName) || 0;

      let key = baseName;

      if (count > 0) {
        // A = 65 trong ASCII
        const suffix = String.fromCharCode(64 + count); // 1->A, 2->B...
        key = `${baseName} (${suffix})`;
      }

      nameCount.set(baseName, count + 1);

      result.set(key, transformData);
    });

    return result;
  }

  private generateFilename(
    dto: ExportAppendixDto,
    standards: {
      academicYearCode?: string;
      semester?: {
        id: string;
        name: string;
      };
      educationalSystem?: {
        educationLevels: string;
        tuitions: string;
      };
      facultyDepartment?: {
        name: string;
      };
      lecturerName?: string;
    },
  ): string {
    try {
      const parts = ['phu-luc-hop-dong'];

      if (standards.academicYearCode) parts.push(standards.academicYearCode);

      if (standards.semester) {
        parts.push(sanitizeFilename(standards.semester.name));
      }

      if (standards.educationalSystem && dto.educationalSystemId) {
        const { educationLevels, tuitions } = standards.educationalSystem;
        const eduSystemPart = `${educationLevels}-${tuitions}`;
        if (eduSystemPart) parts.push(sanitizeFilename(eduSystemPart));
      }

      if (standards.facultyDepartment && dto.facultyDepartmentId) {
        if (standards.facultyDepartment.name) parts.push(sanitizeFilename(standards.facultyDepartment.name));
      }

      if (standards.lecturerName && dto.visitingLecturerId) {
        if (standards.lecturerName) parts.push(sanitizeFilename(standards.lecturerName));
      }

      return `${parts.join('-')}.xlsx`;
    } catch (error) {
      console.error('Error generating filename:', error);
      return 'phu-luc-hop-dong.xlsx';
    }
  }

  private extractClassCode(className: string): string {
    if (!className) return '';
    try {
      const match = className.match(/\(([^)]+)\)/);
      return match ? match[1].trim() : '';
    } catch (error) {
      console.error('Error extracting class code:', error);
      return '';
    }
  }

  private extractClassName(className: string): string {
    if (!className) return '';
    try {
      const match = className.match(/^(.*?)\s*\(/);
      return match ? match[1].trim() : className.trim();
    } catch (error) {
      console.error('Error extracting class name:', error);
      return className;
    }
  }
}
