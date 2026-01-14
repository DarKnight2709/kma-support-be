import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { RoleEntity } from 'src/database/entities/role.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { Gender } from 'src/shared/enums/gender.enum';
import { SystemRole } from 'src/shared/enums/system-role';
import { HashingService } from 'src/shared/services/hashing.service';
import { ILike, In, IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import { FilesService } from '../files/files.service';
import {
  CreateUserDto,
  QueryUserDeletedDto,
  QueryUserDto,
  UpdateUserDto,
} from './user.dto';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(SubjectEntity)
    private readonly subjectRepository: Repository<SubjectEntity>,
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
    @InjectRepository(ExemptionPercentageEntity)
    private readonly exemptionPercentageRepository: Repository<ExemptionPercentageEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepository: Repository<RoleEntity>,
    private readonly hashingService: HashingService,
    @Inject(forwardRef(() => FilesService))
    private readonly filesService: FilesService,
  ) {}

  // Generate mã nhân viên dựa trên khoa
  async generateUserCode(facultyDepartmentId: string): Promise<string> {
    const facultyDepartment = await this.facultyDepartmentRepository.findOne({
      where: { id: facultyDepartmentId },
      select: { id: true, code: true },
    });

    if (!facultyDepartment) {
      throw new NotFoundException('Không tìm thấy khoa');
    }

    // Lấy tất cả nhân viên cùng khoa, sắp xếp theo tên tăng dần
    const existingUser = await this.userRepository.findOne({
      where: { facultyDepartmentId },
      order: { code: 'DESC' },
      select: { code: true, facultyDepartmentId: true, id: true },
    });

    // Extract the numeric part from the end of the code
    // Format: {facultyCode}_{number} (e.g., KH_MT_001)
    // Use last element of split to handle faculty codes with underscores
    const codeParts = existingUser?.code?.split('_') || [];
    const maxNumber =
      codeParts.length > 0 ? codeParts[codeParts.length - 1] : '0';
    const nextNumber = Number(maxNumber) + 1;

    // Tạo mã mới
    const newCode = `${facultyDepartment.code}_${nextNumber.toString().padStart(3, '0')}`;
    return newCode;
  }

  async create(createUserDto: CreateUserDto) {
    try {
      // Kiểm tra facultyDepartmentId có tồn tại không
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: createUserDto.facultyDepartmentId },
      });

      if (!facultyDepartment) {
        throw new NotFoundException('Không tìm thấy phòng ban/khoa');
      }

      // Kiểm tra academicCredentialId có tồn tại không
      const academicCredential =
        await this.academicCredentialRepository.findOne({
          where: { id: createUserDto.academicCredentialId },
        });

      if (!academicCredential) {
        throw new NotFoundException('Không tìm thấy học hàm/học vị');
      }

      // Kiểm tra exemptionPercentageId có tồn tại không (nếu có)
      if (createUserDto.exemptionPercentageId) {
        const exemptionPercentage =
          await this.exemptionPercentageRepository.findOne({
            where: { id: createUserDto.exemptionPercentageId },
          });

        if (!exemptionPercentage) {
          throw new NotFoundException('Không tìm thấy phần trăm miễn giảm');
        }
      }

      // Logic đặc biệt: Nếu thuộc khoa (isFaculty = true) thì bắt buộc phải có subjectId
      if (facultyDepartment.isFaculty) {
        if (!createUserDto.subjectId) {
          throw new BadRequestException(
            'Nhân viên thuộc khoa phải chọn bộ môn',
          );
        }

        // Kiểm tra subjectId có tồn tại và thuộc về khoa được chọn không
        const subject = await this.subjectRepository.findOne({
          where: {
            id: createUserDto.subjectId,
            facultyDepartmentId: createUserDto.facultyDepartmentId,
          },
        });

        if (!subject) {
          throw new BadRequestException(
            'Bộ môn không tồn tại hoặc không thuộc khoa được chọn',
          );
        }
      } else {
        // Nếu thuộc phòng ban (không phải khoa) thì không được có subjectId
        if (createUserDto.subjectId) {
          throw new BadRequestException(
            'Nhân viên thuộc phòng ban không được chọn bộ môn',
          );
        }
      }

      // Generate mã nhân viên tự động
      const generatedCode = await this.generateUserCode(
        createUserDto.facultyDepartmentId,
      );

      const user = this.userRepository.create({
        ...createUserDto,
        code: generatedCode,
        password: this.hashingService.hash(createUserDto.password),
      });

      // Xử lý roles nếu có
      const roleIdsSet = new Set(createUserDto.roleIds);
      if (roleIdsSet.size > 0) {
        const roles = await this.roleRepository.find({
          where: {
            id: In(Array.from(roleIdsSet)),
          },
        });
        if (roles.length !== roleIdsSet.size) {
          throw new NotFoundException('Một số vai trò không tồn tại');
        }
        user.roles = roles;
      }

      const newUser = await this.userRepository.save(user);

      return newUser;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi tạo nhân viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Nhân viên đã tồn tại (username hoặc code đã được sử dụng)',
        );
      }
      throw new BadRequestException('Không thể tạo nhân viên');
    }
  }

  async findAll(queryDto: QueryUserDto) {
    try {
      const {
        page = 1,
        limit = 24,
        search,
        facultyDepartmentId,
        subjectId,
        academicCredentialId,
        gender,
        areTeaching,
        includeDeleted = false,
        standardClassName,
        userIds,
      } = queryDto;
      const skip = (page - 1) * limit;

      // Khởi tạo query builder
      const queryBuilder = this.userRepository
        .createQueryBuilder('user')
        .leftJoinAndSelect('user.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect('user.subject', 'subject')
        .leftJoinAndSelect('user.academicCredential', 'academicCredential')
        .select([
          'user.id',
          'user.fullName',
          'user.code',
          'user.academyCode',
          'user.email',
          'user.phone',
          'user.createdAt',
          'user.gender',
          'user.areTeaching',
          'facultyDepartment.id',
          'facultyDepartment.name',
          'facultyDepartment.code',
          'subject.id',
          'subject.code',
          'subject.name',
          'academicCredential.id',
          'academicCredential.name',
        ]);

      // Thêm withDeleted nếu cần
      if (includeDeleted) {
        queryBuilder.withDeleted();
      }

      // Áp dụng các điều kiện where cơ bản
      if (facultyDepartmentId) {
        queryBuilder.andWhere(
          'user.facultyDepartmentId = :facultyDepartmentId',
          {
            facultyDepartmentId,
          },
        );
      }

      if (subjectId) {
        queryBuilder.andWhere('user.subjectId = :subjectId', { subjectId });
      }

      if (academicCredentialId) {
        queryBuilder.andWhere(
          'user.academicCredentialId = :academicCredentialId',
          {
            academicCredentialId,
          },
        );
      }

      if (gender) {
        queryBuilder.andWhere('user.gender = :gender', { gender });
      }

      if (areTeaching !== undefined) {
        queryBuilder.andWhere('user.areTeaching = :areTeaching', {
          areTeaching,
        });
      }

      // Lọc theo className của Standard nếu có
      if (standardClassName) {
        const ids =
          await this.findUserIdsByLecturersOnTimetable(standardClassName);
        if (ids.length === 0) {
          return {
            data: [],
            meta: { page, limit, total: 0, totalPages: 0 },
          };
        }
        queryBuilder.andWhere('user.id IN (:...standardUserIds)', {
          standardUserIds: ids,
        });
      }

      // Áp dụng search với OR conditions
      if (search) {
        queryBuilder.andWhere(
          '(LOWER(user.fullName) LIKE LOWER(:search) OR LOWER(user.code) LIKE LOWER(:search) OR LOWER(user.username) LIKE LOWER(:search))',
          { search: `%${search}%` },
        );
      }

      // Lọc theo userIds
      if (userIds && userIds.length > 0) {
        queryBuilder.addSelect(
          `CASE WHEN user.id IN (:...userIds) THEN 0 ELSE 1 END`,
          'priority',
        );
        queryBuilder.setParameter('userIds', userIds);

        // Sắp xếp theo priority trước, sau đó mới đến code
        queryBuilder.orderBy('priority', 'ASC');
        queryBuilder.addOrderBy('user.code', 'ASC');
      } else {
        // Nếu không có userIds, chỉ sắp xếp theo code
        queryBuilder.orderBy('user.code', 'ASC');
      }

      // Đếm tổng số
      const total = await queryBuilder.getCount();

      // Áp dụng pagination
      queryBuilder.skip(skip).take(limit);

      // Lấy dữ liệu
      const data = await queryBuilder.getMany();

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách nhân viên', error);
      throw new BadRequestException('Không thể lấy danh sách nhân viên');
    }
  }

  /**
   * Từ Standard.lecturerName => suy ra danh sách User IDs bằng cách parse lecturerName (loại GVM)
   */
  private async findUserIdsByLecturersOnTimetable(
    lecturerName: string,
  ): Promise<string[]> {
    const names = new Set<string>();
    const parsed = this.parseLecturerNames(lecturerName);
    for (const p of parsed) if (!p.isVisiting && p.name) names.add(p.name);
    if (names.size === 0) return [];

    const users = await this.userRepository.find({
      select: { id: true, fullName: true },
    });
    const ids: string[] = [];
    for (const u of users) {
      const nu = this.normalizeLecturerName(u.fullName);
      for (const name of names) {
        if (
          this.isAbbrevNameMatch(name, nu) ||
          this.isAbbrevNameMatch(nu, name)
        ) {
          ids.push(u.id);
          break;
        }
      }
    }
    return [...new Set(ids)];
  }

  private parseLecturerNames(
    lecturerName: string,
  ): Array<{ name: string; isVisiting: boolean }> {
    if (!lecturerName || lecturerName.trim() === '') return [];
    const parts = lecturerName.split(/[;,+]/);
    const result: Array<{ name: string; isVisiting: boolean }> = [];
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed === '' || trimmed.toLowerCase() === 'giảng viên mời')
        continue;
      const isVisiting = trimmed.endsWith('(GVM)');
      let name = isVisiting
        ? trimmed.substring(0, trimmed.length - 5).trim()
        : trimmed;
      name = this.removeNumberPrefix(name);
      name = this.removeAcademicTitles(name);
      name = this.normalizeLecturerName(name);
      if (name) result.push({ name, isVisiting });
    }
    return result;
  }

  /**
   * Loại bỏ số thứ tự ở đầu tên
   * VD: "1. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "10. Trần Thị B" => "Trần Thị B"
   *     "1) Lê Văn C" => "Lê Văn C"
   */
  private removeNumberPrefix(name: string): string {
    if (!name) return name;

    // Pattern: số (có thể nhiều chữ số) + dấu chấm hoặc dấu ngoặc đóng + khoảng trắng (tùy chọn)
    const numberPrefixPattern = /^\d+[.)]\s*/;

    return name.replace(numberPrefixPattern, '').trim();
  }

  private removeAcademicTitles(name: string): string {
    if (!name) return name;
    const titlePattern =
      /^(GS\.TS\.|PGS\.TS\.|GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|BS\.|BSCKII\.|BSCKI\.|Ths\.|Ts\.|Gs\.|Pgs\.)\s*/i;
    let cleaned = name;
    let prev = '';
    while (cleaned !== prev) {
      prev = cleaned;
      cleaned = cleaned.replace(titlePattern, '').trim();
    }
    return cleaned;
  }

  private normalizeLecturerName(name: string): string {
    if (!name) return name;
    let normalized = name.trim().replace(/^[.,\s]+|[.,\s]+$/g, '');
    normalized = normalized.replace(/\s+/g, ' ');
    return normalized;
  }

  private isAbbrevNameMatch(
    abbreviatedName: string,
    fullName: string,
  ): boolean {
    const abbr = abbreviatedName.toLowerCase().trim();
    const full = fullName.toLowerCase().trim();
    if (abbr === full) return true;
    let abbrParts: string[];
    if (abbr.includes('.')) {
      const normalized = abbr
        .replace(/\.\s*/g, '.')
        .replace(/\./g, ' ')
        .replace(/\s+/g, ' ');
      abbrParts = normalized.split(/\s+/).filter((p) => p.length > 0);
    } else {
      abbrParts = abbr.split(/\s+/);
    }
    const fullParts = full.split(/\s+/);
    if (abbrParts.length !== fullParts.length) return false;
    for (let i = 0; i < abbrParts.length; i++) {
      const aw = abbrParts[i];
      const fw = fullParts[i];
      if (aw.length === 1) {
        if (fw[0] !== aw[0]) return false;
      } else {
        if (aw !== fw) return false;
      }
    }
    return true;
  }

  async findOne(id: string, includeDeleted = false) {
    try {
      const user = await this.userRepository.findOne({
        where: {
          id,
        },
        withDeleted: includeDeleted,
        relations: {
          facultyDepartment: true,
          subject: true,
          academicCredential: true,
          exemptionPercentage: true,
          roles: true,
        },
      });

      if (!user) {
        throw new NotFoundException('Không tìm thấy nhân viên');
      }

      return user;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi lấy thông tin nhân viên', error);
      throw new BadRequestException('Không thể lấy thông tin nhân viên');
    }
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    try {
      const user = await this.userRepository.findOne({
        where: { id },
      });

      if (!user) {
        throw new NotFoundException('Không tìm thấy nhân viên');
      }

      const oldCode = user.code;
      const oldFullName = user.fullName;

      const {
        facultyDepartmentId,
        subjectId,
        academicCredentialId,
        exemptionPercentageId,
        roleIds,
        password,
        ...rest
      } = updateUserDto;

      /** =========================
       *  BATCH CHECK - Thực hiện tất cả các query cùng lúc
       * ========================= */
      const [
        facultyDepartment,
        subject,
        academicCredential,
        exemptionPercentage,
        roles,
      ] = await Promise.all([
        // 1. Kiểm tra facultyDepartmentId
        facultyDepartmentId
          ? this.facultyDepartmentRepository.findOne({
              where: { id: facultyDepartmentId },
              select: { id: true, isFaculty: true, name: true },
            })
          : Promise.resolve(null),

        // 2. Kiểm tra subjectId (chỉ khi có facultyDepartmentId và subjectId)
        facultyDepartmentId && subjectId
          ? this.subjectRepository.findOne({
              where: { id: subjectId, facultyDepartmentId },
              select: { id: true },
            })
          : Promise.resolve(null),

        // 3. Kiểm tra academicCredentialId
        academicCredentialId
          ? this.academicCredentialRepository.findOne({
              where: { id: academicCredentialId },
              select: { id: true },
            })
          : Promise.resolve(null),

        // 4. Kiểm tra exemptionPercentageId
        exemptionPercentageId
          ? this.exemptionPercentageRepository.findOne({
              where: { id: exemptionPercentageId },
              select: { id: true },
            })
          : Promise.resolve(null),

        // 5. Kiểm tra roleIds
        roleIds?.length
          ? this.roleRepository.find({
              where: { id: In([...new Set(roleIds)]) },
              select: { id: true },
            })
          : Promise.resolve([]),
      ]);

      /** =========================
       *  Validate kết quả batch check
       * ========================= */
      // Validate facultyDepartment
      if (facultyDepartmentId) {
        if (!facultyDepartment) {
          throw new NotFoundException('Không tìm thấy phòng ban/khoa');
        }

        user.facultyDepartmentId = facultyDepartment.id;
        user.facultyDepartment = facultyDepartment;

        if (facultyDepartment.isFaculty) {
          if (!subjectId) {
            throw new BadRequestException(
              'Nhân viên thuộc khoa phải chọn bộ môn',
            );
          }
          if (!subject) {
            throw new BadRequestException(
              'Bộ môn không tồn tại hoặc không thuộc khoa được chọn',
            );
          }
          user.subjectId = subject.id;
        } else {
          if (subjectId) {
            throw new BadRequestException(
              'Nhân viên thuộc phòng ban không được chọn bộ môn',
            );
          }
          user.subjectId = null;
        }
      }

      // Validate academicCredential
      if (academicCredentialId) {
        if (!academicCredential) {
          throw new NotFoundException('Không tìm thấy học hàm/học vị');
        }
        user.academicCredentialId = academicCredential.id;
      }

      // Validate exemptionPercentage
      if (exemptionPercentageId) {
        if (!exemptionPercentage) {
          throw new NotFoundException('Không tìm thấy phần trăm miễn giảm');
        }
        user.exemptionPercentageId = exemptionPercentage.id;
      } else if (exemptionPercentageId === null) {
        user.exemptionPercentageId = null;
      }

      // Validate roles
      if (roleIds?.length) {
        const roleIdsSet = new Set(roleIds);
        if (roles.length !== roleIdsSet.size) {
          throw new NotFoundException('Một số vai trò không tồn tại');
        }
        user.roles = roles;
      } else if (roleIds !== undefined) {
        user.roles = [];
      }

      /** =========================
       *  Gán các field còn lại
       * ========================= */
      Object.assign(user, rest);

      /** =========================
       *  Kiểm tra password (nếu thay đổi)
       * ========================= */
      if (password) {
        const isSamePassword = this.hashingService.compare(
          password,
          user.password,
        );
        if (!isSamePassword) {
          user.password = this.hashingService.hash(password);
        }
      }

      const updatedUser = await this.userRepository.save(user);

      /** =========================
       *  Xử lý đổi tên folder trên MinIO nếu code hoặc fullName thay đổi
       * ========================= */
      const codeChanged = oldCode !== user.code;
      const fullNameChanged = oldFullName !== user.fullName;
      if (codeChanged || fullNameChanged) {
        await this.filesService.handleUserInfoChange(
          updatedUser,
          oldCode,
          oldFullName,
        );
      }

      return updatedUser;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      )
        throw error;

      this.logger.error('Lỗi cập nhật nhân viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Nhân viên đã tồn tại (username hoặc code đã được sử dụng)',
        );
      }
      throw new BadRequestException('Không thể cập nhật nhân viên');
    }
  }

  async softRemove(id: string) {
    try {
      const user = await this.findOne(id);

      await this.userRepository.softRemove(user);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa mềm nhân viên', error);
      throw new BadRequestException('Không thể xóa mềm nhân viên');
    }
  }

  async hardRemove(id: string) {
    try {
      const user = await this.findOne(id, true);

      await this.userRepository.remove(user);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa vĩnh viễn nhân viên', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn nhân viên');
    }
  }

  async restore(id: string) {
    this.logger.debug(`Khôi phục nhân viên ${id}`);
    try {
      const user = await this.findOne(id, true);

      await this.userRepository.restore(id);

      return user;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khôi phục nhân viên', error);
      throw new BadRequestException('Không thể khôi phục nhân viên');
    }
  }

  async getDeletedRecords(queryDto: QueryUserDeletedDto) {
    try {
      const {
        page = 1,
        limit = 24,
        search,
        facultyDepartmentId,
        subjectId,
        academicCredentialId,
        gender,
        areTeaching,
      } = queryDto;
      const skip = (page - 1) * limit;

      const [data, total] = await this.userRepository.findAndCount({
        where: {
          facultyDepartmentId: facultyDepartmentId || undefined,
          subjectId: subjectId || undefined,
          academicCredentialId: academicCredentialId || undefined,
          gender: gender || undefined,
          areTeaching: areTeaching !== undefined ? areTeaching : undefined,
          deletedAt: Not(IsNull()),
          fullName: search ? ILike(`%${search}%`) : undefined,
        },
        skip,
        take: limit,
        order: {
          deletedAt: 'DESC',
        },
        withDeleted: true,
        relations: {
          facultyDepartment: true,
          subject: true,
          academicCredential: true,
          exemptionPercentage: true,
          roles: true,
        },
      });

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách nhân viên đã xóa', error);
      throw new BadRequestException('Không thể lấy danh sách nhân viên đã xóa');
    }
  }

  async syncAdminUser() {
    try {
      // Tạo exemption percentage mặc định
      let exemptionPercentage =
        await this.exemptionPercentageRepository.findOne({
          where: { percentage: 0, reason: 'Không có miễn giảm' },
        });

      if (!exemptionPercentage) {
        exemptionPercentage = this.exemptionPercentageRepository.create({
          percentage: 0,
          reason: 'Không có miễn giảm',
        });
        await this.exemptionPercentageRepository.save(exemptionPercentage);
        console.log('Đã tạo exemption percentage mặc định');
      }

      // Tạo academic credential mặc định
      let academicCredential = await this.academicCredentialRepository.findOne({
        where: {
          name: 'Không có học hàm/học vị',
          description: 'Mặc định cho admin',
        },
      });

      if (!academicCredential) {
        academicCredential = this.academicCredentialRepository.create({
          name: 'Không có học hàm/học vị',
          description: 'Mặc định cho admin',
        });
        await this.academicCredentialRepository.save(academicCredential);
        console.log('Đã tạo academic credential mặc định');
      }

      // Tạo faculty department mặc định
      let facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: {
          code: 'ADMIN',
          name: 'Administration',
          description: 'Phòng quản trị hệ thống',
          isFaculty: false,
        },
      });

      if (!facultyDepartment) {
        facultyDepartment = this.facultyDepartmentRepository.create({
          code: 'ADMIN',
          name: 'Administration',
          description: 'Phòng quản trị hệ thống',
          isFaculty: false,
        });
        await this.facultyDepartmentRepository.save(facultyDepartment);
        console.log('Đã tạo faculty department mặc định');
      }

      // Tạo role admin nếu chưa có
      let adminRole = await this.roleRepository.findOne({
        where: { name: SystemRole.ADMIN },
      });

      if (!adminRole) {
        adminRole = this.roleRepository.create({
          name: SystemRole.ADMIN,
          description: 'Administrator',
        });
        await this.roleRepository.save(adminRole);
        console.log('Đã tạo role admin');
      }

      // Kiểm tra user admin đã tồn tại chưa
      const existingAdmin = await this.userRepository.findOne({
        where: { username: SystemRole.ADMIN },
      });

      if (existingAdmin) {
        console.log('User admin đã tồn tại');
        return;
      }

      // Tạo user admin
      const hashedPassword = this.hashingService.hash('Admin@123');

      const adminUser = this.userRepository.create({
        username: SystemRole.ADMIN,
        password: hashedPassword,
        fullName: 'Administrator',
        code: 'ADMIN001',
        gender: Gender.OTHER,
        areTeaching: true,
        salaryCoefficient: 0,
        salary: 0,
        position: 'Administrator',
        citizenId: '000000000000',
        exemptionPercentageId: exemptionPercentage.id,
        academicCredentialId: academicCredential.id,
        facultyDepartmentId: facultyDepartment.id,
        roles: [adminRole],
      });

      await this.userRepository.save(adminUser);
      console.log('Đã tạo user admin thành công');
      console.log('Username: admin');
      console.log('Password: Admin@123');
    } catch (error) {
      console.error('Lỗi khi tạo user admin:', error);
    }
  }
}
