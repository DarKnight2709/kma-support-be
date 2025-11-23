import { Injectable } from '@nestjs/common';
import { JSDOM } from 'jsdom';
import * as mammoth from 'mammoth';
import { ProjectUploadDataDto } from './project.dto';

@Injectable()
export class ProjectWordParserService {
  async parseWordFile(fileBuffer: Buffer): Promise<ProjectUploadDataDto[]> {
    try {
      const result = await mammoth.convertToHtml({ buffer: fileBuffer });
      const html = result.value;
      return this.parseHtmlTable(html);
    } catch (error) {
      throw new Error(`Lỗi khi đọc file Word: ${error.message}`);
    }
  }

  private parseHtmlTable(html: string): ProjectUploadDataDto[] {
    const result: ProjectUploadDataDto[] = [];
    const dom = new JSDOM(html);
    const document = dom.window.document;

    // Lấy tất cả các bảng
    const tables = document.querySelectorAll('table');

    if (tables.length === 0) {
      throw new Error('Không tìm thấy bảng trong file Word');
    }

    // Parse tất cả các bảng (các table tiếp theo có cùng cấu trúc)
    for (const table of Array.from(tables)) {
      const rows = Array.from(table.querySelectorAll('tr'));

      // Tìm header row
      let headerRowIndex = -1;
      for (let i = 0; i < Math.min(5, rows.length); i++) {
        const cells = rows[i].querySelectorAll('td, th');
        const headerText = Array.from(cells)
          .map((c) => this.cleanText(c.textContent || '').toLowerCase())
          .join(' ');

        // Kiểm tra xem có các từ khóa header không
        if (
          headerText.includes('sinh viên') &&
          headerText.includes('mã sv') &&
          headerText.includes('đề tài')
        ) {
          headerRowIndex = i;
          break;
        }
      }

      // Nếu không tìm thấy header, thử tìm dòng có từ "STT"
      if (headerRowIndex === -1) {
        for (let i = 0; i < Math.min(5, rows.length); i++) {
          const cells = rows[i].querySelectorAll('td, th');
          const firstCellText = this.cleanText(
            cells[0]?.textContent || '',
          ).toLowerCase();

          if (firstCellText === 'stt' && cells.length >= 5) {
            headerRowIndex = i;
            break;
          }
        }
      }

      if (headerRowIndex === -1) {
        continue; // Bỏ qua bảng này nếu không tìm thấy header
      }

      // Map columns
      const headerCells = Array.from(
        rows[headerRowIndex].querySelectorAll('td, th'),
      );
      const headerTexts = headerCells.map(
        (cell) => cell.textContent?.trim() || '',
      );
      const columnMap = this.mapColumns(headerTexts);

      // Parse data rows
      for (let i = headerRowIndex + 1; i < rows.length; i++) {
        const cells = Array.from(rows[i].querySelectorAll('td, th'));

        if (cells.length === 0) continue;

        const rowData = cells.map((cell) => cell.textContent?.trim() || '');

        const studentName = this.cleanText(
          rowData[columnMap.studentName] || '',
        );
        const studentCode = this.cleanText(
          rowData[columnMap.studentCode] || '',
        );
        const topicName = this.cleanText(rowData[columnMap.topicName] || '');
        const instructorName = this.cleanText(
          rowData[columnMap.instructorName] || '',
        );
        const workUnit = this.cleanText(rowData[columnMap.workUnit] || '');

        // Bỏ qua các dòng không có dữ liệu đầy đủ
        if (!studentName || !studentCode || !topicName) {
          continue;
        }

        result.push({
          studentName,
          studentCode,
          topicName,
          instructorName:
            this.splitNames(instructorName).join('; ') || 'Chưa có giảng viên',
          workUnit: workUnit || 'Chưa xác định',
        });
      }
    }

    return result;
  }

  private splitNames(input: string): string[] {
    if (!input) return [];
    // Tìm các vị trí bắt đầu bằng số thứ tự + dấu chấm
    const parts = input.split(/(?=\d+\.\s*)/).map((s) => s.trim());
    return parts.filter((p) => p);
  }

  private mapColumns(headerRow: string[]): Record<string, number> {
    const columnMap: Record<string, number> = {
      studentName: -1,
      studentCode: -1,
      topicName: -1,
      instructorName: -1,
      workUnit: -1,
    };

    for (let i = 0; i < headerRow.length; i++) {
      const header = this.cleanText(headerRow[i]).toLowerCase();

      if (header.includes('sinh viên') && !header.includes('mã')) {
        columnMap.studentName = i;
      } else if (header.includes('mã sv') || header.includes('mã sinh viên')) {
        columnMap.studentCode = i;
      } else if (
        header.includes('tên đề tài') ||
        header.includes('đề tài') ||
        header.includes('ten de tai')
      ) {
        columnMap.topicName = i;
      } else if (
        header.includes('giảng viên') ||
        header.includes('cán bộ') ||
        header.includes('hướng dẫn')
      ) {
        columnMap.instructorName = i;
      } else if (
        header.includes('đơn vị') ||
        header.includes('cơ quan') ||
        header.includes('công tác')
      ) {
        columnMap.workUnit = i;
      }
    }

    return columnMap;
  }

  private cleanText(text: string): string {
    return text
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .trim();
  }
}
