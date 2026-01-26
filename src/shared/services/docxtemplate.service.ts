import { Injectable } from '@nestjs/common';
import { EducationalSystem, ExportContractDataType } from '../types/ExportContractDataType';
import {
  cleanBankNameAndBranch,
  formatContractNumber,
  formatDate,
  formatMoney,
  getGenderTitle,
  numberToVietnameseWords,
} from '../utils/utils';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { TaxService } from './tax.service';
import { TaxSettingDto } from '../../modules/settings/dto/tax-setting';
import { ExportContractsDto } from '../../modules/visiting-lecturer/visiting-lecturer.dto';
import { ExportProjectContractsDto } from '../../modules/project/project.dto';

@Injectable()
export class DocxtemplateService {
  constructor(private readonly taxService: TaxService) {}

  async assignData(
    template: Buffer,
    data: ExportContractDataType,
    filters: ExportContractsDto | ExportProjectContractsDto,
    eduSystem: EducationalSystem,
    taxSetting: TaxSettingDto,
  ) {
    // Date string
    const startDateString = formatDate(data.startDate, 'text');
    const endDateString = formatDate(data.endDate, 'text');
    const startDateNumeric = formatDate(data.startDate);
    const endDateNumeric = formatDate(data.endDate);

    // --- Tính toán ---
    const totalMoney = eduSystem.totalMoney || 0;
    const { taxAmount, netAmount } = this.taxService.calculateTax(totalMoney, taxSetting);

    const baseTemplateData = {
      Tại_đâu_xuất_hợp_đồng: filters.where || 'Học viện Kỹ thuật Mật mã',
      Ngày_bắt_đầu: startDateNumeric,
      Ngày_bắt_đầu_text: startDateString,
      Ngày_kết_thúc: endDateNumeric,
      Ngày_kết_thúc_text: endDateString,
      Số_hợp_đồng: formatContractNumber(eduSystem.firstCharacter, eduSystem.contractNumber, eduSystem.lastCharacter),
      Danh_xưng: getGenderTitle(data.gender),
      Họ_và_tên: data.fullName || '',
      Chức_vụ: data.position || '',
      Địa_chỉ_theo_CCCD: data.citizenIdAddress || '',
      CCCD: data.citizenId || '',
      Ngày_cấp: formatDate(data.citizenIdIssueDate),
      Nơi_cấp: data.citizenIdIssuePlace || '',
      Nơi_công_tác: data.workPlace || '',
      Mã_số_thuế: data.taxCode || '',
      Số_tài_khoản: data.bankAccount || '',
      Tại_ngân_hàng: cleanBankNameAndBranch(data.bankName, data.bankBranch),
      Cấp_bậc: data.academicCredential?.name || '',
      Hệ_số_lương: data.salaryCoefficient ? Number(data.salaryCoefficient).toFixed(2) : '0.00',
      Điện_thoại: data.phone || '',
      Email: data.email || '',
      Thời_gian_thực_hiện: `${startDateNumeric} - ${endDateNumeric}`,
      Số_tiết: eduSystem.totalStandardHours ? Number(eduSystem.totalStandardHours).toFixed(2) : '0.00',
      Mức_tiền: formatMoney(eduSystem.money || 0),
      Tiền_text: formatMoney(totalMoney),
      Bằng_chữ_số_tiền: numberToVietnameseWords(totalMoney),
      Tiền_thuế_Text: formatMoney(taxAmount),
      Tiền_thực_nhận_Text: formatMoney(netAmount),
      Bằng_chữ_của_thực_nhận: numberToVietnameseWords(netAmount),
      Số_thanh_lý: formatContractNumber(eduSystem.firstCharacter, eduSystem.liquidationNumber, eduSystem.lastCharacter),
    };

    const templateData =
      filters instanceof ExportContractsDto
        ? {
            ...baseTemplateData,
            Kỳ: filters.semester || '',
          }
        : {
            ...baseTemplateData,
            Đợt: filters.projectBatch?.toString() || '',
            Ngành: data.facultyDepartment?.name || 'Không xác định',
            Khóa: data.facultyDepartment?.code || 'Không xác định',
            Khoá: data.facultyDepartment?.code || 'Không xác định',
          };

    // --- Tạo file docx ---
    const zip = new PizZip(template);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '«', end: '»' },
    });

    doc.render(templateData);

    return doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });
  }
}
