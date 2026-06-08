import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { round2 } from 'src/shared/utils/utils';
import { In, Repository } from 'typeorm';
import { QueryVisitingLecturerStatisticsDto } from './visiting-lecturer-statistics.dto';

type BreakdownItem = {
  id: string;
  name: string;
  code?: string;
  contractCount: number;
  lecturerIds: Set<string>;
  standardHours: number;
  projectHours: number;
  gross: number;
  tax: number;
  net: number;
};

type SnapshotAssignment = {
  id?: string;
  role?: string;
  standardHours?: number;
  standardId?: string | null;
  projectId?: string | null;
  standard?: Record<string, any> | null;
  project?: Record<string, any> | null;
};

@Injectable()
export class VisitingLecturerStatisticsService {
  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
  ) {}

  async getStatistics(query: QueryVisitingLecturerStatisticsDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (query.facultyDepartmentId && !isAdmin && !permission.scope.includes(query.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xem thống kê của khoa/phòng ban này');
    }

    const qb = this.contractRepository
      .createQueryBuilder('contract')
      .leftJoinAndSelect('contract.visitingLecturer', 'visitingLecturer')
      .leftJoinAndSelect('visitingLecturer.approvalWorkflowInstance', 'lecturerApprovalWorkflowInstance')
      .leftJoinAndSelect('contract.facultyDepartment', 'facultyDepartment')
      .leftJoinAndSelect('contract.educationalSystem', 'educationalSystem')
      .leftJoinAndSelect('contract.academicYear', 'academicYear')
      .leftJoinAndSelect('contract.semester', 'semester')
      .leftJoinAndSelect('contract.projectBatch', 'projectBatch')
      .where('contract.academicYearId = :academicYearId', { academicYearId: query.academicYearId });

    if (!isAdmin) {
      qb.andWhere('contract.facultyDepartmentId IN (:...facultyScope)', {
        facultyScope: permission.scope,
      });
    }

    if (query.facultyDepartmentId) {
      qb.andWhere('contract.facultyDepartmentId = :facultyDepartmentId', {
        facultyDepartmentId: query.facultyDepartmentId,
      });
    }

    if (query.educationalSystemId) {
      qb.andWhere('contract.educationalSystemId = :educationalSystemId', {
        educationalSystemId: query.educationalSystemId,
      });
    }

    if (query.visitingLecturerId) {
      qb.andWhere('contract.visitingLecturerId = :visitingLecturerId', {
        visitingLecturerId: query.visitingLecturerId,
      });
    }

    if (query.semesterId) {
      qb.andWhere('(contract.type != :invitationType OR contract.semesterId = :semesterId)', {
        invitationType: ContractType.INVITATION,
        semesterId: query.semesterId,
      });
    }

    if (query.projectBatchId) {
      qb.andWhere('(contract.type != :projectType OR contract.projectBatchId = :projectBatchId)', {
        projectType: ContractType.PROJECT,
        projectBatchId: query.projectBatchId,
      });
    }

    const contracts = await qb
      .orderBy('visitingLecturer.fullName', 'ASC')
      .addOrderBy('contract.startDate', 'ASC')
      .getMany();

    const { standards, projects } = await this.loadTeachingSources(contracts);

    return this.buildResponse(contracts, standards, projects);
  }

  private buildResponse(
    contracts: ContractEntity[],
    standards: Map<string, StandardEntity>,
    projects: Map<string, ProjectEntity>,
  ) {
    const lecturerMap = new Map<string, any>();
    const facultyMap = new Map<string, BreakdownItem>();
    const educationalSystemMap = new Map<string, BreakdownItem>();
    const semesterMap = new Map<string, BreakdownItem>();
    const projectBatchMap = new Map<string, BreakdownItem>();

    for (const contract of contracts) {
      const lecturerSnapshot = contract.lecturer ?? contract.visitingLecturer;
      const lecturerId = contract.visitingLecturerId;
      const standardHours = contract.type === ContractType.INVITATION ? Number(contract.standardHours) : 0;
      const projectHours = contract.type === ContractType.PROJECT ? Number(contract.standardHours) : 0;

      if (!lecturerMap.has(lecturerId)) {
        lecturerMap.set(lecturerId, {
          id: lecturerId,
          code: lecturerSnapshot?.code ?? contract.visitingLecturer?.code ?? '',
          fullName: lecturerSnapshot?.fullName ?? contract.visitingLecturer?.fullName ?? '',
          phone: lecturerSnapshot?.phone ?? '',
          email: lecturerSnapshot?.email ?? '',
          workPlace: lecturerSnapshot?.workPlace ?? '',
          approvalWorkflowInstance: contract.visitingLecturer?.approvalWorkflowInstance ?? null,
          academicCredential: lecturerSnapshot?.academicCredential ?? null,
          professionalRank: lecturerSnapshot?.professionalRank ?? null,
          facultyDepartment: contract.facultyDepartment,
          contractCount: 0,
          savedContractCount: 0,
          standardContractCount: 0,
          projectContractCount: 0,
          standardHours: 0,
          projectHours: 0,
          totalHours: 0,
          gross: 0,
          tax: 0,
          net: 0,
          semesters: new Map<string, { id: string; name: string }>(),
          projectBatches: new Map<string, { id: string; name: string }>(),
          contracts: [],
        });
      }

      const lecturer = lecturerMap.get(lecturerId);
      lecturer.contractCount++;
      lecturer.savedContractCount += contract.isSaved ? 1 : 0;
      lecturer.standardContractCount += contract.type === ContractType.INVITATION ? 1 : 0;
      lecturer.projectContractCount += contract.type === ContractType.PROJECT ? 1 : 0;
      lecturer.standardHours += standardHours;
      lecturer.projectHours += projectHours;
      lecturer.totalHours += Number(contract.standardHours);
      lecturer.gross += Number(contract.gross);
      lecturer.tax += Number(contract.tax);
      lecturer.net += Number(contract.net);

      if (contract.semester) {
        lecturer.semesters.set(contract.semester.id, {
          id: contract.semester.id,
          name: contract.semester.name,
        });
      }
      if (contract.projectBatch) {
        lecturer.projectBatches.set(contract.projectBatch.id, {
          id: contract.projectBatch.id,
          name: contract.projectBatch.name,
        });
      }

      lecturer.contracts.push(this.mapContract(contract, standards, projects));

      this.addBreakdown(
        facultyMap,
        contract.facultyDepartmentId,
        contract.facultyDepartment?.name ?? 'Chưa xác định',
        contract.facultyDepartment?.code,
        contract,
      );
      this.addBreakdown(
        educationalSystemMap,
        contract.educationalSystemId,
        this.getEducationalSystemName(contract.educationalSystem),
        contract.educationalSystem?.code?.join(', '),
        contract,
      );
      if (contract.semesterId && contract.semester) {
        this.addBreakdown(semesterMap, contract.semesterId, contract.semester.name, undefined, contract);
      }
      if (contract.projectBatchId && contract.projectBatch) {
        this.addBreakdown(projectBatchMap, contract.projectBatchId, contract.projectBatch.name, undefined, contract);
      }
    }

    const lecturers = Array.from(lecturerMap.values())
      .map((lecturer) => ({
        ...lecturer,
        standardHours: round2(lecturer.standardHours),
        projectHours: round2(lecturer.projectHours),
        totalHours: round2(lecturer.totalHours),
        semesters: Array.from(lecturer.semesters.values()),
        projectBatches: Array.from(lecturer.projectBatches.values()),
      }))
      .sort((a, b) => b.totalHours - a.totalHours || a.fullName.localeCompare(b.fullName));

    const standardContracts = contracts.filter((contract) => contract.type === ContractType.INVITATION);
    const projectContracts = contracts.filter((contract) => contract.type === ContractType.PROJECT);

    return {
      summary: {
        lecturerCount: lecturers.length,
        contractCount: contracts.length,
        savedContractCount: contracts.filter((contract) => contract.isSaved).length,
        standardContractCount: standardContracts.length,
        projectContractCount: projectContracts.length,
        standardHours: round2(standardContracts.reduce((sum, contract) => sum + Number(contract.standardHours), 0)),
        projectHours: round2(projectContracts.reduce((sum, contract) => sum + Number(contract.standardHours), 0)),
        totalHours: round2(contracts.reduce((sum, contract) => sum + Number(contract.standardHours), 0)),
        gross: contracts.reduce((sum, contract) => sum + Number(contract.gross), 0),
        tax: contracts.reduce((sum, contract) => sum + Number(contract.tax), 0),
        net: contracts.reduce((sum, contract) => sum + Number(contract.net), 0),
      },
      breakdowns: {
        faculties: this.finalizeBreakdown(facultyMap),
        educationalSystems: this.finalizeBreakdown(educationalSystemMap),
        semesters: this.finalizeBreakdown(semesterMap),
        projectBatches: this.finalizeBreakdown(projectBatchMap),
      },
      lecturers,
    };
  }

  private mapContract(
    contract: ContractEntity,
    standards: Map<string, StandardEntity>,
    projects: Map<string, ProjectEntity>,
  ) {
    return {
      id: contract.id,
      type: contract.type,
      contractNumber: contract.contractNumber,
      liquidationNumber: contract.liquidationNumber,
      isSaved: contract.isSaved,
      standardHours: Number(contract.standardHours),
      gross: Number(contract.gross),
      tax: Number(contract.tax),
      net: Number(contract.net),
      startDate: contract.startDate,
      endDate: contract.endDate,
      facultyDepartment: contract.facultyDepartment,
      educationalSystem: contract.educationalSystem,
      semester: contract.semester,
      projectBatch: contract.projectBatch,
      teachingDetails: this.extractTeachingDetails(contract, standards, projects),
    };
  }

  private extractTeachingDetails(
    contract: ContractEntity,
    standards: Map<string, StandardEntity>,
    projects: Map<string, ProjectEntity>,
  ) {
    const assignments = contract.lecturer?.teachingAssignments ?? [];

    return assignments
      .filter((assignment) => {
        if (contract.type === ContractType.INVITATION) {
          const standard = standards.get(assignment.standardId ?? '') ?? assignment.standard;
          return (
            standard &&
            standard.educationalSystemId === contract.educationalSystemId &&
            standard.semesterId === contract.semesterId
          );
        }
        const project = projects.get(assignment.projectId ?? '') ?? assignment.project;
        return (
          project &&
          project.educationalSystemId === contract.educationalSystemId &&
          project.projectBatchId === contract.projectBatchId
        );
      })
      .map((assignment) => {
        if (contract.type === ContractType.INVITATION) {
          const standard = standards.get(assignment.standardId ?? '') ?? assignment.standard;
          return {
            id: assignment.id ?? assignment.standardId,
            kind: 'standard',
            role: assignment.role,
            title: standard?.className ?? '',
            subtitle: standard?.course
              ? `${standard.course.courseCode ?? ''} - ${standard.course.courseName ?? ''}`.trim()
              : '',
            startDate: standard?.startDate,
            endDate: standard?.endDate,
            sourceStandardHours: Number(standard?.standardHours ?? 0),
            calculatedStandardHours: null,
            studentCount: standard?.studentCount,
            course: standard?.course ?? null,
          };
        }

        const project = projects.get(assignment.projectId ?? '') ?? assignment.project;
        return {
          id: assignment.id ?? assignment.projectId,
          kind: 'project',
          role: assignment.role,
          title: project?.topicName ?? '',
          subtitle: [project?.studentCode, project?.studentName].filter(Boolean).join(' - '),
          startDate: project?.startDate,
          endDate: project?.endDate,
          sourceStandardHours: null,
          calculatedStandardHours: null,
          studentCode: project?.studentCode,
          studentName: project?.studentName,
          decisionNumber: project?.decisionNumber,
        };
      });
  }

  private async loadTeachingSources(contracts: ContractEntity[]) {
    const standardIds = new Set<string>();
    const projectIds = new Set<string>();

    for (const contract of contracts) {
      const assignments = ((contract.lecturer as any)?.teachingAssignments ?? []) as SnapshotAssignment[];
      for (const assignment of assignments) {
        if (assignment.standardId) standardIds.add(assignment.standardId);
        if (assignment.projectId) projectIds.add(assignment.projectId);
      }
    }

    const [standards, projects]: [StandardEntity[], ProjectEntity[]] = await Promise.all([
      standardIds.size
        ? this.standardRepository.find({
            where: { id: In(Array.from(standardIds)) },
            relations: {
              course: true,
              semester: true,
              educationalSystem: true,
              facultyDepartment: true,
            },
          })
        : [],
      projectIds.size
        ? this.projectRepository.find({
            where: { id: In(Array.from(projectIds)) },
            relations: {
              projectBatch: true,
              educationalSystem: true,
              facultyDepartment: true,
            },
          })
        : [],
    ]);

    return {
      standards: new Map<string, StandardEntity>(standards.map((standard) => [standard.id, standard] as const)),
      projects: new Map<string, ProjectEntity>(projects.map((project) => [project.id, project] as const)),
    };
  }

  private addBreakdown(
    map: Map<string, BreakdownItem>,
    id: string,
    name: string,
    code: string | undefined,
    contract: ContractEntity,
  ) {
    const item = map.get(id) ?? {
      id,
      name,
      code,
      contractCount: 0,
      lecturerIds: new Set<string>(),
      standardHours: 0,
      projectHours: 0,
      gross: 0,
      tax: 0,
      net: 0,
    };

    item.contractCount++;
    item.lecturerIds.add(contract.visitingLecturerId);
    item.standardHours += contract.type === ContractType.INVITATION ? Number(contract.standardHours) : 0;
    item.projectHours += contract.type === ContractType.PROJECT ? Number(contract.standardHours) : 0;
    item.gross += Number(contract.gross);
    item.tax += Number(contract.tax);
    item.net += Number(contract.net);
    map.set(id, item);
  }

  private finalizeBreakdown(map: Map<string, BreakdownItem>) {
    return Array.from(map.values())
      .map(({ lecturerIds, ...item }) => ({
        ...item,
        lecturerCount: lecturerIds.size,
        standardHours: round2(item.standardHours),
        projectHours: round2(item.projectHours),
        totalHours: round2(item.standardHours + item.projectHours),
      }))
      .sort((a, b) => b.totalHours - a.totalHours || a.name.localeCompare(b.name));
  }

  private getEducationalSystemName(educationalSystem: ContractEntity['educationalSystem']) {
    if (!educationalSystem) return 'Chưa xác định';
    return [educationalSystem.educationLevels, educationalSystem.studentCategory, educationalSystem.tuitions]
      .filter(Boolean)
      .join(' - ');
  }
}
