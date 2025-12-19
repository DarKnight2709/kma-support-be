import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { WordFileValidator } from '../standard/word-file.validator';
import {
  ContractToApproveDto,
  ExpectedContractDto,
  ExportContractsDto,
  PreviewContractDto,
} from '../visiting-lecturer/visiting-lecturer.dto';
import { ContractFormService } from './contract-form.service';
import {
  BatchApproveDto,
  CreateContractNumberDto,
  PreviewContractNumberDto,
  UploadContractFormDto,
} from './contract.dto';
import { ContractService } from './contract.service';

@ApiTags('Hợp đồng')
@Controller('contract')
export class ContractController {
  constructor(
    private readonly contractService: ContractService,
    private readonly contractFormService: ContractFormService,
  ) {}

  @Get('expected')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng dự kiến' })
  getExpectedContract(
    @Query() queryDto: ExpectedContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.getExpectedContractRefactored(
      queryDto,
      permission,
      isAdmin,
    );
  }

  @Post('office-batch-approve')
  @ApiOperation({ summary: 'Duyệt hàng loạt hợp đồng giảng viên mời' })
  batchApproveContracts(@Body() batchApproveDto: BatchApproveDto) {
    return this.contractService.batchApproveContracts(batchApproveDto);
  }

  @Get('to-approve')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng cần phê duyệt' })
  getContractToApprove(
    @Query() queryDto: ContractToApproveDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.getContractToApproveRefactored(
      queryDto,
      permission,
      isAdmin,
    );
  }

  @Get('preview-contract-numbers')
  @ApiOperation({ summary: 'Xem trước số hợp đồng và số thanh lý' })
  previewContractNumbers(
    @Query() queryDto: PreviewContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.previewContractNumbers(
      queryDto,
      permission,
      isAdmin,
    );
  }

  @Post('create-contract-numbers')
  @ApiOperation({ summary: 'Tạo số hợp đồng và số thanh lý' })
  createContractNumbers(
    @Body() createDto: CreateContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.createContractNumbers(
      createDto,
      permission,
      isAdmin,
    );
  }

  @Get('contract-form')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng mẫu' })
  getContractForm() {
    return this.contractFormService.getAllContractForm();
  }

  @Post('upload-contract-form')
  @ApiOperation({ summary: 'Upload quy chuẩn từ file Word' })
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Word chứa dữ liệu quy chuẩn',
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1')
          .toString('utf8')
          .normalize('NFC');
        callback(null, true);
      },
    }),
  )
  uploadContractForm(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Body() uploadContractFormDto: UploadContractFormDto,
  ) {
    if (!file) {
      throw new BadRequestException('Không có file nào được upload');
    }

    return this.contractFormService.uploadContractForm(
      uploadContractFormDto.educationSystemId,
      file,
    );
  }

  @Public()
  @HttpCode(200)
  @Post('callback')
  async handleCallback(@Body() body: any, @Headers() headers: Headers) {
    console.log('body', body);
    console.log('headers', headers);
    // Status 2: Tài liệu đã được chỉnh sửa và sẵn sàng để lưu
    // (Người dùng đã đóng trình soạn thảo)
    if (body.status === 2 || body.status === 6) {
      try {
        if (!body.url) {
          throw new Error('Callback status 2 nhưng không có URL file');
        }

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
          message:
            'Lỗi khi lưu file vui lòng tải file xuống rồi upload lên để cập nhật',
        };
      }
    }

    // Đối với các status khác (ví dụ: 1 - đang sửa, 4 - đóng không thay đổi)
    // Chúng ta không cần làm gì, chỉ cần báo cho OnlyOffice là đã nhận.
    return { error: 0 };
  }

  @Get('export-contracts')
  @ApiOperation({ summary: 'Xuất hợp đồng' })
  async exportContracts(
    @Query() queryDto: ExportContractsDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const {
      archive,
      yearCode,
      semester,
      facultyDepartment,
      educationalSystem,
    } = await this.contractFormService.generateContractsZipRefactored(
      queryDto,
      permission,
      isAdmin,
    );

    if (!archive) {
      throw new BadRequestException('Không thể tạo file xuất hợp đồng');
    }

    // Tạo tên file zip
    const fileName =
      sanitizeFilename(
        `HopDong_GiangDay_${semester}_${yearCode}_${facultyDepartment || 'TatCaKhoa'}_${educationalSystem || 'TatCaHe'}`,
      ) + '.zip';

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
    });

    archive.pipe(res);
    await archive.finalize();
  }

  @Get('preview-contract')
  @ApiOperation({ summary: 'Xem trước hợp đồng' })
  async previewContracts(
    @Query() queryDto: PreviewContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const response =
      await this.contractFormService.generateAndUploadContractForLecturer(
        queryDto,
        permission,
        isAdmin,
      );
    return response;
  }
}
