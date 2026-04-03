import { Injectable } from '@nestjs/common';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { EducationalSystemSummary } from 'src/shared/queries/types';
import { ExportContractsDto, ExportProjectContractsDto } from 'src/modules/contract/contract.dto';
import { LecturerProjectsResult, LecturerStandardsResult } from 'src/shared/queries/visiting-lecturer-query';
import {
  cleanBankNameAndBranch,
  formatContractNumber,
  formatDate,
  formatMoney,
  getGenderTitle,
  numberToVietnameseWords,
} from 'src/shared/utils/utils';

type ExportContractDataType = LecturerStandardsResult | LecturerProjectsResult;

@Injectable()
export class DocxtemplateService {
  async assignData(
    template: Buffer,
    data: ExportContractDataType,
    filters: ExportContractsDto | ExportProjectContractsDto,
    eduSystem: EducationalSystemSummary,
    extra?: { projectBatchName?: string },
  ) {
    const startDateString = formatDate(data.startDate, 'text');
    const endDateString = formatDate(data.endDate, 'text');
    const startDateNumeric = formatDate(data.startDate);
    const endDateNumeric = formatDate(data.endDate);

    const gross = eduSystem.gross || 0;
    const tax = eduSystem.tax || 0;
    const net = eduSystem.net || 0;

    const baseTemplateData = {
      Tại_đâu_xuất_hợp_đồng: filters.where || 'Học viện Kỹ thuật Mật mã',
      Ngày_bắt_đầu: startDateNumeric,
      Ngày_bắt_đầu_text: startDateString,
      Ngày_kết_thúc: endDateNumeric,
      Ngày_kết_thúc_text: endDateString,
      Số_hợp_đồng:
        formatContractNumber(eduSystem.firstCharacter, eduSystem.contractNumber, eduSystem.lastCharacter) ||
        '                 ',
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
      Tiền_text: formatMoney(gross),
      Bằng_chữ_số_tiền: numberToVietnameseWords(gross),
      Tiền_thuế_Text: formatMoney(tax),
      Tiền_thực_nhận_Text: formatMoney(net),
      Bằng_chữ_của_thực_nhận: numberToVietnameseWords(net),
      Số_thanh_lý:
        formatContractNumber(eduSystem.firstCharacter, eduSystem.liquidationNumber, eduSystem.lastCharacter) ||
        '                 ',
      Kỳ: data?.semester?.name || '',
    };

    const templateData =
      filters instanceof ExportContractsDto
        ? baseTemplateData
        : {
            ...baseTemplateData,
            Đợt: extra?.projectBatchName || '                 ',
            Ngành: data.facultyDepartment?.name || '                                  ',
            Khóa: data.facultyDepartment?.code || '                 ',
            Khoá: data.facultyDepartment?.code || '                 ',
          };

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
