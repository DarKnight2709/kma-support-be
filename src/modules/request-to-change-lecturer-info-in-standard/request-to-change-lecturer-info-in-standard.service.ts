import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  RequestToChangeLecturerInfoInStandardEntity
} from 'src/database/entities/request-to-change-lecturer-info-in-standard.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import { DataSource, FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import {
  BatchRequestToChangeLecturerInfoInStandardDto,
  BatchUpdateRequestToChangeLecturerInfoInStandardDto,
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
} from './request-to-change-lecturer-info-in-standard.dto';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';

@Injectable()
export class RequestToChangeLecturerInfoInStandardService {
  private readonly logger = new Logger(RequestToChangeLecturerInfoInStandardService.name);

  constructor(
    @InjectRepository(RequestToChangeLecturerInfoInStandardEntity)
    private readonly requestRepository: Repository<RequestToChangeLecturerInfoInStandardEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async create(createDto: CreateRequestToChangeLecturerInfoInStandardDto) {
    return this.dataSource.transaction(async (manager) => {
      const standardIds = new Set(createDto.data.map((item) => item.standardId));
      const standards = await manager.find(StandardEntity, {
        where: { id: In([...standardIds]) },
        select: {
          id: true,
          lecturerName: true,
          approvalWorkflowInstance: true,
          semester: {
            id: true,
            name: true,
            status: true,
            academicYear: {
              id: true,
              status: true,
              yearCode: true,
            },
          },
        },
        relations: {
          semester: {
            academicYear: true,
          },
          approvalWorkflowInstance: true,
        },
      });

      if (standards.length !== standardIds.size) {
        throw new NotFoundException('Không tìm thấy quy chuẩn nào');
      }

      const requests: RequestToChangeLecturerInfoInStandardEntity[] = [];

      for (const request of createDto.data) {
        const standard = standards.find((s) => s.id === request.standardId);

        if (!standard) {
          throw new NotFoundException(`Không tìm thấy quy chuẩn`);
        }

        if (
          standard.semester.status === EntityStatus.LOCKED ||
          standard.semester.academicYear.status === EntityStatus.LOCKED
        ) {
          throw new BadRequestException('Có quy chuẩn thuộc kỳ học năm học đã khoá.');
        }

        if (standard.approvalWorkflowInstance && standard.approvalWorkflowInstance.fullyApproved) {
          throw new BadRequestException('Có quy chuẩn đã được học viện duyệt, không thể cập nhật thông tin.');
        }

        if (standard.lecturerName.toLowerCase().trim() === request.newLecturerName.toLowerCase().trim()) {
          continue;
        }

        requests.push(
          manager.create(RequestToChangeLecturerInfoInStandardEntity, {
            ...request,
            oldLecturerName: standard.lecturerName,
            notes: request.notes || '',
          }),
        );
      }

      await manager.save(RequestToChangeLecturerInfoInStandardEntity, requests);
    });
  }

  async batchUpdate(updateDto: BatchUpdateRequestToChangeLecturerInfoInStandardDto) {
    return this.dataSource.transaction(async (manager) => {
      const idSet = new Set(updateDto.data.map((item) => item.id));

      const requests = await manager.find(RequestToChangeLecturerInfoInStandardEntity, {
        where: { id: In(Array.from(idSet)) },
        relations: {
          standard: {
            approvalWorkflowInstance: true,
            semester: {
              academicYear: true,
            },
          },
          approvalWorkflowInstance: true,
        },
      });

      if (requests.length !== idSet.size) {
        throw new BadRequestException('Một số yêu cầu không tồn tại');
      }

      const requestsMap = new Map(requests.map((r) => [r.id, r]));

      const updateRequests: RequestToChangeLecturerInfoInStandardEntity[] = [];

      for (const item of updateDto.data) {
        const request = requestsMap.get(item.id);

        if (!request) {
          throw new BadRequestException('Không tìm thấy yêu cầu');
        }

        if (
          request.approvalWorkflowInstance?.fullyApproved ||
          request.standard.approvalWorkflowInstance?.fullyApproved ||
          request.isPublished
        ) {
          throw new BadRequestException(
            'Quy chuẩn hoặc yêu cầu này đã được phê duyệt hoặc ban hành, không thể thay đổi',
          );
        }

        if (
          request.standard.semester.status === EntityStatus.LOCKED ||
          request.standard.semester.academicYear.status === EntityStatus.LOCKED
        ) {
          throw new BadRequestException('Quy chuẩn thuộc kỳ học hoặc năm học đã bị khoá');
        }

        if (request.newLecturerName.toLowerCase().trim() === item.newLecturerName.toLowerCase().trim()) {
          continue;
        }

        updateRequests.push(
          manager.create(RequestToChangeLecturerInfoInStandardEntity, {
            id: request.id,
            newLecturerName: item.newLecturerName,
          }),
        );
      }

      await manager.save(RequestToChangeLecturerInfoInStandardEntity, updateRequests);
    });
  }

  async findAll(queryDto: QueryRequestToChangeLecturerInfoInStandardDto) {
    const { search, semesterId, isPublished } = queryDto;

    const whereConditions: FindOptionsWhere<RequestToChangeLecturerInfoInStandardEntity> = {
      isPublished: isPublished !== undefined ? isPublished : undefined,
      standard: {
        semesterId: semesterId !== undefined ? semesterId : undefined,
      },
    };

    return paginate(this.requestRepository, queryDto, {
      where: buildSearchWhere(
        whereConditions,
        search
          ? [
              { field: 'oldLecturerName', condition: ILike(`%${search}%`) },
              { field: 'newLecturerName', condition: ILike(`%${search}%`) },
              { field: 'standard.className', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      order: {
        createdAt: 'DESC',
        newLecturerName: 'ASC',
      },
      relations: {
        approvalWorkflowInstance: true,
        standard: {
          facultyDepartment: true,
          semester: {
            academicYear: true,
          },
        },
      },
      select: {
        id: true,
        newLecturerName: true,
        oldLecturerName: true,
        notes: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
        approvalWorkflowInstance: {
          id: true,
          resourceType: true,
          currentLevel: true,
          approvalStatus: true,
          status: true,
        },
        standard: {
          id: true,
          className: true,
          semester: {
            id: true,
            name: true,
            status: true,
            academicYear: {
              id: true,
              status: true,
              yearCode: true,
            },
          },
          lecturerName: true,
          facultyDepartment: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });
  }

  async batchUpdateNotes(dto: BatchUpdateNotesDto) {
    return this.dataSource.transaction(async (manager) => {
      const ids = dto.data.map((item) => item.id);
      const requests = await manager.find(RequestToChangeLecturerInfoInStandardEntity, {
        where: { id: In(ids) },
        select: {
          id: true,
          notes: true,
        },
      });

      if (requests.length !== ids.length) {
        throw new BadRequestException('Danh sách yêu cầu thay đổi thông tin giảng viên không hợp lệ');
      }

      const notesById = new Map(dto.data.map((item) => [item.id, item.notes ?? '']));
      for (const request of requests) {
        request.notes = notesById.get(request.id) ?? '';
      }

      await manager.save(RequestToChangeLecturerInfoInStandardEntity, requests);
    });
  }

  async batchDelete(ids: string[]) {
    await this.dataSource.transaction(async (manager) => {
      const requests = await manager.find(RequestToChangeLecturerInfoInStandardEntity, {
        where: { id: In(Array.from(new Set(ids))) },
        relations: {
          approvalWorkflowInstance: true,
        },
      });

      if (requests.length === 0) {
        throw new NotFoundException('Không tìm thấy yêu cầu nào');
      }

      requests.map((request) => {
        if (request.isPublished || request.approvalWorkflowInstance?.fullyApproved) {
          throw new BadRequestException('Không thể xoá các yêu cầu đã được duyệt hoặc đã được ban hành');
        }
      });

      await manager.remove(RequestToChangeLecturerInfoInStandardEntity, requests);
    });
  }

  // === APPROVAL WORKFLOW METHODS ===

  // Khoa chỉ có thể duyệt khi quy chuẩn chưa được duyệt
  async batchFacultyApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
        stepCode: ApprovalStepCode.Faculty,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInStandardEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          standard: {
            id: true,
            className: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          standard: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.standard?.facultyDepartmentId &&
              !permission.scope.includes(request.standard.facultyDepartmentId)
            ) {
              throw new ForbiddenException(`Không có quyền truy cập yêu cầu: ${request.id}`);
            }
          }
        },
        beforeSave: (request, item, isApprove) => {
          request.notes = isApprove ? '' : item.notes || request.notes;
        },
      });
    });
  }

  // Đào tạo có thể duyệt đào tạo khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
        stepCode: ApprovalStepCode.Training,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInStandardEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          notes: true,
          standard: {
            id: true,
            className: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          standard: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.standard?.facultyDepartmentId &&
              !permission.scope.includes(request.standard.facultyDepartmentId)
            ) {
              throw new ForbiddenException(`Không có quyền truy cập yêu cầu: ${request.id}`);
            }
          }
        },
        beforeSave: (request, item, isApprove) => {
          request.notes = isApprove ? '' : item.notes || request.notes;
        },
      });
    });
  }

  // Văn phòng có thể bỏ duyệt đào tạo khi đào tạo đã duyệt trước đó
  async batchOfficeApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.RequestChangeLecturerInStandard,
        stepCode: ApprovalStepCode.Office,
        items: dto.items,
        entityTarget: RequestToChangeLecturerInfoInStandardEntity,
        where: {
          isPublished: false,
        },
        select: {
          id: true,
          isPublished: true,
          notes: true,
          standard: {
            id: true,
            className: true,
            facultyDepartmentId: true,
          },
        },
        relations: {
          standard: true,
        },
        emptyMessage: 'Không tìm thấy yêu cầu nào',
        invalidMessage: 'Danh sách ID yêu cầu không hợp lệ',
        validateEntities: (requests) => {
          for (const request of requests) {
            if (
              !isAdmin &&
              request?.standard?.facultyDepartmentId &&
              !permission.scope.includes(request.standard.facultyDepartmentId)
            ) {
              throw new ForbiddenException(`Không có quyền truy cập yêu cầu: ${request.id}`);
            }
          }
        },
        beforeSave: (request, item, isApprove) => {
          request.notes = isApprove ? '' : item.notes || request.notes;
        },
      });
    });
  }

  // === PUBLISH FUNCTIONALITY ===

  async publish({ ids }: BatchRequestToChangeLecturerInfoInStandardDto) {
    return await this.dataSource.transaction(async (manager) => {
      const idSet = new Set(ids);

      const requests = await manager.find(RequestToChangeLecturerInfoInStandardEntity, {
        where: { id: In(Array.from(idSet)), isPublished: false },
        relations: {
          standard: {
            semester: {
              academicYear: true,
            },
            approvalWorkflowInstance: true,
            educationalSystem: true,
          },
          approvalWorkflowInstance: true,
        },
      });

      if (idSet.size !== requests.length) {
        throw new BadRequestException('Không tìm thấy yêu cầu');
      }

      requests.map((request) => {
        if (!request.approvalWorkflowInstance?.fullyApproved) {
          throw new BadRequestException('Yêu cầu chưa được duyệt toàn bộ: ' + request.standard.className);
        }
        if (
          request.standard.semester.status === EntityStatus.LOCKED ||
          request.standard.semester.academicYear.status === EntityStatus.LOCKED
        ) {
          throw new BadRequestException(
            'Quy chuẩn thuộc kỳ học hoặc năm học đã bị khoá: ' + request.standard.className,
          );
        }
        if (request.standard.approvalWorkflowInstance?.fullyApproved) {
          throw new BadRequestException('Quy chuẩn đã được duyệt không thể thay đổi: ' + request.standard.className);
        }
      });

      const standards = requests.map((r) =>
        manager.create(StandardEntity, {
          id: r.standardId,
          lecturerName: r.newLecturerName,
          educationalSystem: r.standard.educationalSystem,
        }),
      );

      const lecturerData = await this.assignLecturerService.assign(
        standards.map((s) => ({
          lecturerName: s.lecturerName,
          educationalSystem: s.educationalSystem || undefined,
        })),
      );

      for (const standard of standards) {
        const lecturerInfo = lecturerData.get(standard.lecturerName || '')!;

        if (lecturerInfo.firstLecturer || lecturerInfo.firstVisitingLecturer) {
          const mainTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
            manager.create(TeachingAssignmentsEntity, {
              type: TeachingAssignmentType.STANDARD,
              role: TeachingRole.MAIN,
            }),
            {
              lecturerId: lecturerInfo.isFirstVisitingLecturer ? null : (lecturerInfo.firstLecturer?.id ?? null),
              visitingLecturerId: lecturerInfo.isFirstVisitingLecturer
                ? (lecturerInfo.firstVisitingLecturer?.id ?? null)
                : null,
            },
          );
          standard.teachingAssignments = [mainTeachingAssignment];
        }

        if (lecturerInfo.secondLecturer || lecturerInfo.secondVisitingLecturer) {
          const assistantTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
            manager.create(TeachingAssignmentsEntity, {
              type: TeachingAssignmentType.STANDARD,
              role: TeachingRole.ASSISTANT,
            }),
            {
              lecturerId: lecturerInfo.isSecondVisitingLecturer ? null : (lecturerInfo.secondLecturer?.id ?? null),
              visitingLecturerId: lecturerInfo.isSecondVisitingLecturer
                ? (lecturerInfo.secondVisitingLecturer?.id ?? null)
                : null,
            },
          );
          standard.teachingAssignments.push(assistantTeachingAssignment);
        }
      }

      await Promise.all([
        manager.update(
          RequestToChangeLecturerInfoInStandardEntity,
          { id: In(Array.from(idSet)) },
          { isPublished: true },
        ),
        manager.save(StandardEntity, standards),
      ]);
    });
  }
}
