import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { DocumentDef } from './excel-block.types';
import { renderDocument } from './excel-document.renderer';
import { EXCEL_GLOBAL_BLOCKS_LAYOUT } from './excel-global-layout.config';

@Injectable()
export class ExcelService {
  /** Render a complete document (header + blocks + footer) into a buffer. */
  async createDocument(doc: DocumentDef): Promise<ExcelJS.Buffer> {
    if (doc.header.totalCols !== EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols) {
      throw new BadRequestException(
        `Tổng số cột của header (${doc.header.totalCols}) phải khớp với tổng số cột trong layout toàn cục (${EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols})`,
      );
    }
    if (doc.footer.totalCols !== EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols) {
      throw new BadRequestException(
        `Tổng số cột của footer (${doc.footer.totalCols}) phải khớp với tổng số cột trong layout toàn cục (${EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols})`,
      );
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = 'ExcelService';
    wb.created = new Date();

    const sheet = wb.addWorksheet(doc.sheetName ?? 'Sheet1', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
    });

    renderDocument(sheet, doc);

    return wb.xlsx.writeBuffer();
  }
}
