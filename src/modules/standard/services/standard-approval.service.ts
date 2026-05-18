import { BadRequestException, Injectable } from '@nestjs/common';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { StandardType } from 'src/shared/enums/standard-type';
import { TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { DataSource, FindOptionsWhere, In } from 'typeorm';
import { StandardInfoLecturersQueryDto } from '../standard.dto';

@Injectable()
export class StandardApprovalService {
  constructor(
    private readonly approvalWorkflowService: ApprovalWorkflowService,
    private readonly dataSource: DataSource,
  ) {}

  async batchFacultyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
    type: StandardType,
  ) {
    return this.dataSource.transaction((manager) =>
      this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.Standard,
        stepCode: ApprovalStepCode.Faculty,
        items: dto.data,
        entityTarget: StandardEntity,
        where: this.getScopedOfficialWhere(permission, isAdmin, type),
        select: {
          id: true,
          isOfficial: true,
          facultyDepartmentId: true,
          className: true,
          notes: true,
          standardHours: true,
          teachingAssignments: {
            id: true,
            role: true,
            lecturerId: true,
            visitingLecturerId: true,
          },
        },
        relations: { teachingAssignments: true },
        emptyMessage: 'Không tìm thấy quy chuẩn nào hợp lệ',
        invalidMessage: 'Các quy chuẩn không tồn tại, không hợp lệ hoặc không có quyền duyệt.',
        defaultApproveWhenMissing: true,
        validateEntities: (standards) => {
          const incompleteStandards = standards.filter(
            (standard) => !this.hasMainLecturer(standard) || !standard.standardHours || standard.standardHours <= 0,
          );

          if (incompleteStandards.length > 0) {
            throw new BadRequestException(`Các quy chuẩn chưa đủ thông tin giảng viên hoặc số tiết chuẩn`);
          }
        },
      }),
    );
  }

  // Đào tạo có thể duyệt quy chuẩn chính thức khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(
    dto: BatchApprovalActionDto,
    query: StandardInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
    type: StandardType,
  ) {
    return this.dataSource.transaction((manager) =>
      this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.Standard,
        stepCode: ApprovalStepCode.Training,
        items: dto.data,
        entityTarget: StandardEntity,
        where: this.getScopedOfficialWhere(permission, isAdmin, type, query),
        select: {
          id: true,
          isOfficial: true,
          facultyDepartmentId: true,
          academicYearId: true,
          semesterId: true,
          className: true,
          notes: true,
        },
        emptyMessage: 'Không tìm thấy quy chuẩn nào hợp lệ hoặc khoa chưa duyệt trước đó',
        invalidMessage: 'Các quy chuẩn không tồn tại, chưa được khoa duyệt hoặc không có quyền thao tác',
      }),
    );
  }

  private getScopedOfficialWhere(
    permission: CurrentPermissionType,
    isAdmin: boolean,
    type: StandardType,
    query?: Pick<StandardInfoLecturersQueryDto, 'academicYearId' | 'semesterId'>,
  ): FindOptionsWhere<StandardEntity> {
    return {
      isOfficial: true,
      type,
      academicYearId: query?.academicYearId,
      semesterId: query?.semesterId,
      ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
    };
  }

  private hasMainLecturer(standard: Pick<StandardEntity, 'teachingAssignments'>) {
    return standard.teachingAssignments?.some(
      (assignment) => assignment.role === TeachingRole.MAIN && (assignment.lecturerId || assignment.visitingLecturerId),
    );
  }
}
