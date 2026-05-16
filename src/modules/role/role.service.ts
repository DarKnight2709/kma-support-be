import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { RoleEntity } from 'src/database/entities/role.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { getAllPermissions, PermissionValue } from 'src/shared/constants/permissions';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { CurrentUserType } from 'src/shared/decorators/current-user.decorator';
import { SystemRole } from 'src/shared/enums/system-role';
import { ILike, In, Repository } from 'typeorm';
import { CreateRoleDto, GetRolesQueryDto, UpdateRoleDto } from './role.dto';

@Injectable()
export class RoleService {
  private readonly logger = new Logger(RoleService.name);

  constructor(
    @InjectRepository(RoleEntity)
    private readonly roleRepository: Repository<RoleEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  // Validate permissions value có tồn tại trong PERMISSIONS constant
  private validatePermissionValues(values: string[]): void {
    const validValues = new Set(getAllPermissions().map((p) => p.value));
    const invalid = values.filter((v) => !validValues.has(v as unknown as PermissionValue));
    if (invalid.length > 0) {
      throw new BadRequestException(`Quyền hạn không hợp lệ: ${invalid.join(', ')}`);
    }
  }

  async create(dto: CreateRoleDto, permission: CurrentPermissionType, isAdmin: boolean, user: CurrentUserType) {
    if (!isAdmin) {
      if (!dto.scopeFacultyDepartmentId) {
        throw new BadRequestException('Khoa/phòng ban không được để trống');
      }

      if (!permission.scope.includes(dto.scopeFacultyDepartmentId)) {
        throw new ForbiddenException('Bạn không có quyền tạo vai trò cho khoa/phòng ban này');
      }
    }

    // Validate permissions tồn tại trong hệ thống
    if (dto.permissions.length > 0) {
      this.validatePermissionValues(dto.permissions);
    }

    // Non-admin chỉ được gán permissions mà họ đang có
    if (!isAdmin && dto.permissions.length > 0) {
      const userPermissions = new Set(
        user.roles.flatMap((r) =>
          r.scopeFacultyDepartmentId
            ? permission.scope.includes(r.scopeFacultyDepartmentId)
              ? r.permissions
              : []
            : r.permissions,
        ),
      );
      const unauthorized = dto.permissions.filter((p) => !userPermissions.has(p));
      if (unauthorized.length > 0) {
        throw new ForbiddenException('Vai trò chứa quyền hạn không được phép sử dụng.');
      }
    }

    const existingRole = await this.roleRepository.findOne({
      where: { name: dto.name },
    });
    if (existingRole) {
      throw new BadRequestException('Tên vai trò đã tồn tại');
    }

    if (dto.scopeFacultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: dto.scopeFacultyDepartmentId },
      });
      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }
    }

    const role = this.roleRepository.create({
      name: dto.name,
      description: dto.description ?? '',
      isActive: dto.isActive ?? true,
      isSystemRole: false,
      scopeFacultyDepartmentId: dto.scopeFacultyDepartmentId,
      permissions: dto.permissions,
    });

    const saved = await this.roleRepository.save(role);
    return this.findOne(saved.id, user, permission, isAdmin);
  }

  async findAll(queryDto: GetRolesQueryDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { page, limit, search, isSystemRole, isActive, scopeFacultyDepartmentId } = queryDto;

    if (scopeFacultyDepartmentId && !isAdmin && !permission.scope.includes(scopeFacultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    // Tính scope filter
    const scopeFilter =
      scopeFacultyDepartmentId !== undefined ? scopeFacultyDepartmentId : !isAdmin ? In(permission.scope) : undefined;

    // Search trên name OR description
    const whereBase = {
      isSystemRole: isSystemRole !== undefined ? isSystemRole : undefined,
      isActive: isActive !== undefined ? isActive : undefined,
      scopeFacultyDepartmentId: scopeFilter,
    };

    const where = search
      ? [
          { ...whereBase, name: ILike(`%${search}%`) },
          { ...whereBase, description: ILike(`%${search}%`) },
        ]
      : whereBase;

    const [data, total] = await this.roleRepository.findAndCount({
      where,
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
      relations: { scopeFacultyDepartment: true },
    });

    return {
      data: data.filter((role) => role.name !== SystemRole.ADMIN), // Luôn loại bỏ role Admin khỏi kết quả trả về
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, user: CurrentUserType, permission: CurrentPermissionType, isAdmin: boolean) {
    const role = await this.roleRepository.findOne({
      where: { id },
      relations: {
        scopeFacultyDepartment: true,
        users: {
          facultyDepartment: true,
        },
      },
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        isSystemRole: true,
        scopeFacultyDepartmentId: true,
        scopeFacultyDepartment: {
          id: true,
          name: true,
          code: true,
          isFaculty: true,
        },
        permissions: true,
        users: {
          id: true,
          fullName: true,
          username: true,
          code: true,
          facultyDepartment: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Vai trò không tồn tại');
    }

    if (!isAdmin) {
      if (role.scopeFacultyDepartmentId) {
        // Role có scope khoa → kiểm tra user có quyền trên khoa đó không
        if (!permission.scope.includes(role.scopeFacultyDepartmentId)) {
          throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
        }
      } else {
        // Role không có scope → chỉ xem được nếu user đang có role đó
        if (!user.roles.some((r) => r.id === role.id)) {
          throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
        }
      }
    }

    return role;
  }

  async update(
    id: string,
    dto: UpdateRoleDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
    user: CurrentUserType,
  ) {
    const role = await this.findOne(id, user, permission, isAdmin);

    if (role.isSystemRole && !isAdmin) {
      throw new ForbiddenException('Chỉ admin có thể sửa đổi vai trò hệ thống');
    }

    if (!isAdmin && !role.scopeFacultyDepartmentId) {
      throw new ForbiddenException('Bạn không có quyền sửa đổi vai trò này');
    }

    if (!isAdmin && dto.scopeFacultyDepartmentId && !permission.scope.includes(dto.scopeFacultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    // Xử lý permissions
    if (dto.permissions !== undefined) {
      if (dto.permissions.length > 0) {
        this.validatePermissionValues(dto.permissions);

        if (!isAdmin) {
          const userPermissions = new Set(
            user.roles.flatMap((r) =>
              r.scopeFacultyDepartmentId
                ? permission.scope.includes(r.scopeFacultyDepartmentId)
                  ? r.permissions
                  : []
                : r.permissions,
            ),
          );
          const unauthorized = dto.permissions.filter((p) => !userPermissions.has(p));
          if (unauthorized.length > 0) {
            throw new ForbiddenException('Vai trò chứa quyền hạn không được phép sử dụng.');
          }
        }
      }

      role.permissions = dto.permissions;
    }

    // Kiểm tra tên mới có bị trùng không
    if (dto.name && dto.name !== role.name) {
      const existingRole = await this.roleRepository.findOne({
        where: { name: dto.name },
      });
      if (existingRole) {
        throw new BadRequestException('Tên vai trò đã tồn tại');
      }
    }

    // Xử lý scopeFacultyDepartment
    if (dto.scopeFacultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: dto.scopeFacultyDepartmentId },
      });
      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }
      role.scopeFacultyDepartment = facultyDepartment;
      role.scopeFacultyDepartmentId = dto.scopeFacultyDepartmentId;
    } else {
      role.scopeFacultyDepartmentId = null;
      role.scopeFacultyDepartment = null;
    }

    // Xử lý users
    if (dto.userIds !== undefined) {
      if (dto.userIds.length > 0) {
        const users = await this.userRepository.findBy({
          id: In(dto.userIds),
        });
        if (users.length !== dto.userIds.length) {
          throw new BadRequestException('Một số nhân viên không tồn tại');
        }
        role.users = users;
      } else {
        role.users = [];
      }
    }

    Object.assign(role, {
      name: role.isSystemRole ? role.name : (dto.name ?? role.name),
      description: dto.description !== undefined ? dto.description : role.description,
      isActive: dto.isActive !== undefined ? dto.isActive : role.isActive,
    });

    const saved = await this.roleRepository.save(role);
    return this.findOne(saved.id, user, permission, isAdmin);
  }

  async remove(id: string, user: CurrentUserType, permission: CurrentPermissionType, isAdmin: boolean) {
    const role = await this.findOne(id, user, permission, isAdmin);

    if (role.isSystemRole) {
      throw new ForbiddenException('Không thể xóa vai trò hệ thống');
    }

    if (!isAdmin && !role.scopeFacultyDepartmentId) {
      throw new ForbiddenException('Bạn không có quyền xóa vai trò này');
    }

    if (!isAdmin && role.scopeFacultyDepartmentId && !permission.scope.includes(role.scopeFacultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    await this.roleRepository.remove(role);
    return { message: 'Vai trò đã được xóa thành công' };
  }

  async syncSystemRole() {
    try {
      const allPermissionValues = getAllPermissions().map((p) => p.value);

      let adminRole = await this.roleRepository.findOne({
        where: { name: SystemRole.ADMIN, isSystemRole: true },
      });

      if (adminRole) {
        adminRole.isActive = true;
        adminRole.description = 'Admin role';
        adminRole.permissions = allPermissionValues;
      } else {
        adminRole = this.roleRepository.create({
          name: SystemRole.ADMIN,
          description: 'Admin role',
          isActive: true,
          isSystemRole: true,
          permissions: allPermissionValues,
        });
      }

      await this.roleRepository.save(adminRole);

      const subAdminRole = await this.roleRepository.findOne({
        where: { name: SystemRole.SUB_ADMIN, isSystemRole: true },
      });

      if (!subAdminRole) {
        await this.roleRepository.save(
          this.roleRepository.create({
            name: SystemRole.SUB_ADMIN,
            description: 'Sub admin role',
            isActive: true,
            isSystemRole: true,
            permissions: [],
          }),
        );
      }

      return true;
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException('Lỗi khi tạo vai trò hệ thống');
    }
  }
}
