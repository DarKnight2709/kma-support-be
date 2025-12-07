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
import { PermissionEntity } from 'src/database/entities/permission.entity';
import { RoleEntity } from 'src/database/entities/role.entity';
import { UserEntity } from 'src/database/entities/user.entity';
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
    @InjectRepository(PermissionEntity)
    private readonly permissionRepository: Repository<PermissionEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async create(
    createRoleDto: CreateRoleDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
    user: CurrentUserType,
  ) {
    if (!isAdmin) {
      if (!createRoleDto.scopeFacultyDepartmentId) {
        throw new BadRequestException('Khoa/phòng ban không được để trống');
      }

      if (!permission.scope.includes(createRoleDto.scopeFacultyDepartmentId)) {
        throw new ForbiddenException(
          'Bạn không có quyền tạo vai trò cho khoa/phòng ban này',
        );
      }
    }

    // Kiểm tra danh sách permissionIds có nằm trong danh sách permissions của user
    const permissionUserIds = new Set(
      user.roles.flatMap((role) =>
        role.permissions.map((permission) => permission.id),
      ),
    );
    const permissionIdsSet = new Set(createRoleDto.permissionIds);

    if (permissionIdsSet.size > 0 && !isAdmin) {
      for (const permissionId of permissionIdsSet) {
        if (!permissionUserIds.has(permissionId)) {
          throw new ForbiddenException(
            'Bạn không có quyền tạo vai trò cho quyền hạn này. Vai trò chứa quyền hạn không được phép sử dụng.',
          );
        }
      }
    }

    // Kiểm tra tên role đã tồn tại
    const existingRole = await this.roleRepository.findOne({
      where: { name: createRoleDto.name },
    });

    if (existingRole) {
      throw new BadRequestException('Vai trò đã tồn tại');
    }

    // Kiểm tra faculty department nếu có
    if (createRoleDto.scopeFacultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: createRoleDto.scopeFacultyDepartmentId },
      });

      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }
    }

    const role = this.roleRepository.create({
      name: createRoleDto.name,
      description: createRoleDto.description || '',
      isActive:
        createRoleDto.isActive !== undefined ? createRoleDto.isActive : true,
      isSystemRole: false, // Mặc định không phải system role
      scopeFacultyDepartmentId: createRoleDto.scopeFacultyDepartmentId,
    });

    // Gán permissions nếu có

    if (permissionIdsSet.size > 0) {
      const permissions = await this.permissionRepository.findBy({
        id: In(Array.from(permissionIdsSet)),
      });

      if (permissions.length !== permissionIdsSet.size) {
        throw new BadRequestException('Một số quyền hạn không tồn tại');
      }

      role.permissions = permissions;
    }

    const savedRole = await this.roleRepository.save(role);

    return await this.findOne(savedRole.id, user, permission, isAdmin);
  }

  async findAll(
    queryDto: GetRolesQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const {
      page = 1,
      limit = 10,
      search,
      isSystemRole,
      isActive,
      scopeFacultyDepartmentId,
    } = queryDto;

    if (
      scopeFacultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(scopeFacultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    const [data, total] = await this.roleRepository.findAndCount({
      where: {
        name: search ? ILike(`%${search}%`) : undefined,
        description: search ? ILike(`%${search}%`) : undefined,
        isSystemRole: isSystemRole !== undefined ? isSystemRole : undefined,
        isActive: isActive !== undefined ? isActive : undefined,
        scopeFacultyDepartmentId:
          scopeFacultyDepartmentId !== undefined
            ? scopeFacultyDepartmentId
            : !isAdmin
              ? In(permission.scope)
              : undefined,
      },
      skip: (page - 1) * limit,
      take: limit,
      order: {
        createdAt: 'DESC',
      },
      relations: {
        scopeFacultyDepartment: true,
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
  }

  async findOne(
    id: string,
    user: CurrentUserType,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const role = await this.roleRepository.findOne({
      where: { id },
      relations: {
        scopeFacultyDepartment: true,
        permissions: true,
        users: true,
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
        permissions: {
          id: true,
          name: true,
          path: true,
          method: true,
          module: true,
        },
        users: {
          id: true,
          fullName: true,
          username: true,
          code: true,
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Vai trò không tồn tại');
    }

    if (
      !isAdmin &&
      role.scopeFacultyDepartmentId &&
      !permission.scope.includes(role.scopeFacultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    if (!isAdmin && !role.scopeFacultyDepartmentId) {
      if (!user.roles.some((r) => r.id === role.id)) {
        throw new ForbiddenException(
          'Bạn không có quyền thực hiện hành động này',
        );
      }
    }

    return role;
  }

  async update(
    id: string,
    updateRoleDto: UpdateRoleDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
    user: CurrentUserType,
  ) {
    if (
      !isAdmin &&
      updateRoleDto.scopeFacultyDepartmentId &&
      !permission.scope.includes(updateRoleDto.scopeFacultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    const permissionIdsSet = new Set(updateRoleDto.permissionIds);

    const role = await this.findOne(id, user, permission, isAdmin);
    role.permissions = [];

    if (!isAdmin) {
      if (!role.scopeFacultyDepartmentId) {
        throw new ForbiddenException('Bạn không có quyền sửa đổi vai trò này');
      }

      const acceptRoles = user.roles.filter(
        (role) =>
          role.isActive &&
          (!role.scopeFacultyDepartmentId ||
            role.scopeFacultyDepartmentId === user.facultyDepartmentId),
      );

      const permissionUserIds = new Set(
        acceptRoles.flatMap((role) =>
          role.permissions.map((permission) => permission.id),
        ),
      );

      if (permissionIdsSet.size > 0) {
        const permissions = await this.permissionRepository.findBy({
          id: In(Array.from(permissionIdsSet)),
        });

        if (permissions.length !== permissionIdsSet.size) {
          throw new BadRequestException('Một số quyền hạn không tồn tại');
        }

        for (const permissionId of permissionIdsSet) {
          if (!permissionUserIds.has(permissionId)) {
            throw new ForbiddenException(
              `Bạn không có quyền sửa đổi vai trò cho quyền hạn này. Vai trò chứa quyền hạn không được phép sử dụng. (${permissions.find((p) => p.id === permissionId)?.name})`,
            );
          }
        }
        role.permissions = permissions;
      }
    } else {
      if (permissionIdsSet.size > 0) {
        const permissions = await this.permissionRepository.findBy({
          id: In(Array.from(permissionIdsSet)),
        });

        if (permissions.length !== permissionIdsSet.size) {
          throw new BadRequestException('Một số quyền hạn không tồn tại');
        }
        role.permissions = permissions;
      }
    }

    if (role.isSystemRole && !isAdmin) {
      throw new ForbiddenException('Chỉ admin có thể sửa đổi vai trò hệ thống');
    }

    if (updateRoleDto.name && updateRoleDto.name !== role.name) {
      const existingRole = await this.roleRepository.findOne({
        where: { name: updateRoleDto.name },
      });

      if (existingRole) {
        throw new BadRequestException('Tên vai trò đã tồn tại');
      }
    }

    if (updateRoleDto.scopeFacultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: updateRoleDto.scopeFacultyDepartmentId },
      });

      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }

      role.scopeFacultyDepartment = facultyDepartment;
    } else {
      role.scopeFacultyDepartmentId = null;
      role.scopeFacultyDepartment = null;
    }

    const userIdsSet = new Set(updateRoleDto.userIds);
    if (userIdsSet.size > 0) {
      const users = await this.userRepository.findBy({
        id: In(Array.from(userIdsSet)),
      });

      if (users.length !== userIdsSet.size) {
        throw new BadRequestException('Một số nhân viên không tồn tại');
      }

      role.users = users;
    } else {
      role.users = [];
    }

    Object.assign(role, {
      name: role.isSystemRole ? role.name : updateRoleDto.name || role.name,
      description:
        updateRoleDto.description !== undefined
          ? updateRoleDto.description
          : role.description,
      isActive:
        updateRoleDto.isActive !== undefined
          ? updateRoleDto.isActive
          : role.isActive,
    });

    const savedRole = await this.roleRepository.save(role);

    return await this.findOne(savedRole.id, user, permission, isAdmin);
  }

  async remove(
    id: string,
    user: CurrentUserType,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const role = await this.findOne(id, user, permission, isAdmin);

    if (role.isSystemRole && !isAdmin) {
      throw new ForbiddenException('Chỉ admin có thể xóa vai trò hệ thống');
    }

    if (!isAdmin && !role.scopeFacultyDepartmentId) {
      throw new ForbiddenException('Bạn không có quyền xóa vai trò này');
    }

    if (
      !isAdmin &&
      role.scopeFacultyDepartmentId &&
      !permission.scope.includes(role.scopeFacultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    await this.roleRepository.remove(role);
    return { message: 'Vai trò đã được xóa thành công' };
  }

  async syncSystemRole() {
    try {
      let systemRole = await this.roleRepository.findOne({
        where: { name: SystemRole.ADMIN, isSystemRole: true },
      });

      let subAdminRole = await this.roleRepository.findOne({
        where: { name: SystemRole.SUB_ADMIN, isSystemRole: true },
      });

      const permissions = await this.permissionRepository.find();

      if (systemRole) {
        systemRole.isActive = true;
        systemRole.description = 'Admin role';
        systemRole.permissions = permissions;
      } else {
        systemRole = this.roleRepository.create({
          name: SystemRole.ADMIN,
          description: 'Admin role',
          isActive: true,
          isSystemRole: true,
          permissions,
        });
      }

      if (!subAdminRole) {
        subAdminRole = this.roleRepository.create({
          name: SystemRole.SUB_ADMIN,
          description: 'Sub admin role',
          isActive: true,
          isSystemRole: true,
          permissions: [],
        });
        await this.roleRepository.save(subAdminRole);
      }

      await this.roleRepository.save(systemRole);

      return true;
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException('Lỗi khi tạo vai trò hệ thống');
    }
  }
}
