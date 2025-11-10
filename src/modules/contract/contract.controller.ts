import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ContractToApproveDto,
  ExpectedContractDto,
} from '../visiting-lecturer/visiting-lecturer.dto';
import { ContractService } from './contract.service';

@ApiTags('Hợp đồng')
@Controller('contract')
export class ContractController {
  constructor(private readonly contractService: ContractService) {}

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
}
