import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { LecturerProjectsResult, VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import {
  formatContractNumber,
  formatDate,
  numberToVietnameseWords,
  round2,
  sanitizeFilename,
} from 'src/shared/utils/utils';
import { DataSource } from 'typeorm';
import { calucateTax } from 'src/shared/queries/helpers/money-lookup.helper';
import { TaxSettingDto } from '../../../settings/dto/tax-setting';
import { ExportAppendixProjectDto } from '../../contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';
import * as path from 'path';
import * as fs from 'fs';
import * as XlsxTemplate from 'xlsx-template';
import { generateSheetName } from 'src/shared/utils/generateSheetName';

interface LecturerData {
  stt: number;
  lecturerName: string;
  topicName: string;
  studentName: string;
  startDate: string; // dạng dd/MM/yyyy
  endDate: string; // dạng dd/MM/yyyy
  projectBatch: { id: string; name: string };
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
  tenDoAn: string;
  sinhVienThucHien: string;
  soTiet: number;
  thoiGianThucHien: string;
  dotDoAn: string;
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
export class ExportAppendixProjectService {
  private readonly logger = new Logger(ExportAppendixProjectService.name);
  private readonly templatesFolderPath = path.join('./templates');
  private readonly phuLucHopDongTemplatePath = path.join(this.templatesFolderPath, 'phu-luc-hop-dong-do-an.xlsx');
  private readonly SHEET_NAME_TONG_HOP = 'Tổng hợp';
  private readonly SHEET_NAME_TEMPLATE = 'template';

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  async exportAppendixProject(
    dto: ExportAppendixProjectDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (dto.facultyDepartmentId && !isAdmin && !permission.scope.includes(dto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục hợp đồng đồ án ở khoa này');
    }

    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: projectsData } = await service.queryWithProjects(
      {
        ...dto,
        facultyDepartmentId: dto.facultyDepartmentId
          ? dto.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
        isProjectPublished: true,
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

    const transformedData = this.transformData(projectsData, taxSettings);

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
          tenDoAn: item.topicName,
          sinhVienThucHien: item.studentName,
          soTiet: item.standardHours,
          thoiGianThucHien: `${item.startDate} - ${item.endDate}`,
          dotDoAn: item.projectBatch.name,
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

    // Sinh tên file
    const firstProject = projectsData[0].firstVisitingProjects?.[0] || projectsData[0].secondVisitingProjects?.[0];
    const filename = this.generateFilename(dto, {
      academicYearCode: firstProject?.academicYear?.yearCode || '',
      projectBatchName: firstProject?.projectBatch?.name || '',
      educationalSystem: {
        educationLevels: firstProject?.educationalSystem?.educationLevels || '',
        tuitions: firstProject?.educationalSystem?.tuitions || '',
      },
      facultyDepartment: {
        name: firstProject?.facultyDepartment?.name || '',
      },
      lecturerName: projectsData[0].fullName,
    });

    const buffer = template.generate({ type: 'nodebuffer' });

    return { buffer: Buffer.from(buffer), filename };
  }

  private transformData(lecturer: LecturerProjectsResult[], taxSettings: TaxSettingDto) {
    const result = new Map<string, TransformDataType>();
    const nameCount = new Map<string, number>();

    lecturer.forEach((item) => {
      const transformData: TransformDataType = {
        data: [...(item.firstVisitingProjects || []), ...(item.secondVisitingProjects || [])].map((project, index) => {
          const gross = round2(project.educationalSystem.money * project.standardHours);
          const { net, tax } = calucateTax(gross, taxSettings, item.educationalSystem?.tax === 0);

          return {
            stt: index + 1,
            lecturerName: item.fullName,
            topicName: project.topicName,
            studentName: project.studentName,
            projectBatch: project.projectBatch,
            startDate: formatDate(project.startDate),
            endDate: formatDate(project.endDate),
            currentAddress: item.currentAddress || '',
            standardHours: project.standardHours,
            academicTitle: item.academicCredential?.name || '',
            salaryCoefficient: item.salaryCoefficient,
            hourlyRate: project.educationalSystem?.money || 0,
            gross: gross || 0,
            tax: tax || 0,
            net: net || 0,
          };
        }),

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
    dto: ExportAppendixProjectDto,
    projects: {
      academicYearCode?: string;
      projectBatchName?: string;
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
    const parts = ['phu-luc-hop-dong-do-an'];

    if (projects.academicYearCode) parts.push(projects.academicYearCode);

    if (projects.projectBatchName) {
      parts.push(sanitizeFilename(projects.projectBatchName));
    }

    if (projects.educationalSystem && dto.educationalSystemId) {
      const { educationLevels, tuitions } = projects.educationalSystem;
      const eduSystemPart = `${educationLevels}-${tuitions}`;
      if (eduSystemPart) parts.push(sanitizeFilename(eduSystemPart));
    }

    if (projects.facultyDepartment && dto.facultyDepartmentId) {
      if (projects.facultyDepartment.name) parts.push(sanitizeFilename(projects.facultyDepartment.name));
    }

    if (projects.lecturerName && dto.visitingLecturerId) {
      if (projects.lecturerName) parts.push(sanitizeFilename(projects.lecturerName));
    }

    return `${parts.join('-')}.xlsx`;
  }
}
