import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WordFileValidator } from '../standard/word-file.validator';
import {
  ContractToApproveDto,
  ExpectedContractDto,
} from '../visiting-lecturer/visiting-lecturer.dto';
import { ContractFormService } from './contract-form.service';
import {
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
  getExpectedContract(@Query() queryDto: ExpectedContractDto) {
    return this.contractService.getExpectedContract(queryDto);
  }

  @Get('to-approve')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng cần phê duyệt' })
  getContractToApprove(@Query() queryDto: ContractToApproveDto) {
    return this.contractService.getContractToApprove(queryDto);
  }

  @Get('preview-contract-numbers')
  @ApiOperation({ summary: 'Xem trước số hợp đồng và số thanh lý' })
  previewContractNumbers(@Query() queryDto: PreviewContractNumberDto) {
    return this.contractService.previewContractNumbers(queryDto);
  }

  @Post('create-contract-numbers')
  @ApiOperation({ summary: 'Tạo số hợp đồng và số thanh lý' })
  createContractNumbers(@Body() createDto: CreateContractNumberDto) {
    return this.contractService.createContractNumbers(createDto);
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
  @UseInterceptors(FileInterceptor('file'))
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
}
