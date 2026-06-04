import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { WordFileValidator } from '../standard/word-file.validator';
import { ContractFormService } from './contract-form.service';
import { UploadContractFormDto } from './contract.dto';

@ApiTags('Hợp đồng')
@Controller('contract')
export class ContractController {
  constructor(private readonly contractFormService: ContractFormService) {}

  // Danh sách mẫu hợp đồng
  @Get('contract-form')
  @ApiOperation({ summary: PERMISSIONS.CONTRACT_FORM.LIST.description })
  @Permissions(PERMISSIONS.CONTRACT_FORM.LIST.value)
  getContractForm() {
    return this.contractFormService.getAllContractForm();
  }

  // Chỉnh sửa mẫu hợp đồng
  @Post('upload-contract-form')
  @ApiOperation({ summary: PERMISSIONS.CONTRACT_FORM.UPLOAD.description })
  @Permissions(PERMISSIONS.CONTRACT_FORM.UPLOAD.value)
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  uploadContractForm(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), new WordFileValidator()],
      }),
    )
    file: Express.Multer.File,
    @Body() uploadContractFormDto: UploadContractFormDto,
  ) {
    if (!file) {
      throw new BadRequestException('Không có file nào được upload');
    }

    return this.contractFormService.uploadContractForm(uploadContractFormDto.educationSystemId, file);
  }

  // MARK: Callback from OnlyOffice dùng để tự động lưu file sau khi người dùng chỉnh sửa trên OnlyOffice
  @Public()
  @HttpCode(200)
  @Post('callback')
  async handleCallback(@Body() body: any, @Headers() headers: Headers) {
    console.log('body', body);
    console.log('headers', headers);
    // Status 2: Tài liệu đã được chỉnh sửa và sẵn sàng để lưu
    // (Người dùng đã đóng trình soạn thảo)
    if (body.status === 2 || body.status === 6) {
      if (!body.url) {
        throw new Error('Callback status 2 nhưng không có URL file');
      }
      try {
        // ⚠️ QUAN TRỌNG:
        // key có dạng 'document_<educationalSystemId>_<objectName>'
        const key = body.key.split('_');
        const objectName = key[2];

        // Gọi service để tải file từ URL và thay thế trên MinIO
        await this.contractFormService.replaceFileFromUrl(objectName, body.url);

        // Trả về { "error": 0 } để báo cho OnlyOffice là đã lưu thành công
        return { error: 0 };
      } catch (error) {
        // Báo cho OnlyOffice biết đã có lỗi xảy ra
        return {
          error: 1,
          message: 'Lỗi khi lưu file vui lòng tải file xuống rồi upload lên để cập nhật',
        };
      }
    }

    // Đối với các status khác (ví dụ: 1 - đang sửa, 4 - đóng không thay đổi)
    // Chúng ta không cần làm gì, chỉ cần báo cho OnlyOffice là đã nhận.
    return { error: 0 };
  }
}
