import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RoleEntity } from 'src/database/entities/role.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { HashingService } from 'src/shared/services/hashing.service';
import { And, FindOptionsSelect, FindOptionsWhere, ILike, In, Not, Repository } from 'typeorm';
import resolveFacultyScope from '../../shared/utils/resolveFacultyScope';
import { AccountQueryDto, UpdateAccountDto } from './account.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';

@Injectable()
export class AccountService {
  private readonly ADMIN_USERNAME: string = 'admin';

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepository: Repository<RoleEntity>,
    private readonly hashingService: HashingService,
  ) {}

  async findAll(queryDto: AccountQueryDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const { search, facultyDepartmentId } = queryDto;

    const baseWhere: FindOptionsWhere<UserEntity> = {
      facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope, facultyDepartmentId),
      username: Not(this.ADMIN_USERNAME),
    };

    return paginate(this.userRepository, queryDto, {
      select: this.selectFields(),
      where: buildSearchWhere(
        baseWhere,
        search
          ? [
              { field: 'fullName', condition: ILike(`%${search}%`) },
              { field: 'username', condition: And(ILike(`%${search}%`), Not(this.ADMIN_USERNAME)) },
              { field: 'code', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      order: { createdAt: 'DESC' },
      relations: {
        facultyDepartment: true,
        roles: true,
      },
    });
  }

  async update(id: string, dto: UpdateAccountDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const user = await this.userRepository.findOne({
      where: {
        id,
        username: Not(this.ADMIN_USERNAME),
        facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope),
      },
      relations: { facultyDepartment: true, roles: true },
    });

    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');

    // ── Roles ──────────────────────────────────────────────────────────────
    user.roles = await this.resolveRoles(dto.roleIds);

    // ── Scalar fields ──────────────────────────────────────────────────────
    if (dto.fullName !== undefined) user.fullName = dto.fullName;

    // ── Password ───────────────────────────────────────────────────────────
    if (dto.password && dto.password.length > 0) {
      const isSamePassword = this.hashingService.compare(dto.password, user.password);
      if (!isSamePassword) {
        user.password = this.hashingService.hash(dto.password);
      }
    }

    await this.userRepository.save(user);
    return this.findOne(id);
  }

  // ── Helper tách riêng, dễ test ──────────────────────────────────────────────
  private async resolveRoles(roleIds?: string[]): Promise<RoleEntity[]> {
    const ids = [...new Set(roleIds ?? [])]; // dedup

    if (ids.length === 0) return [];

    const roles = await this.roleRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (roles.length !== ids.length) {
      throw new NotFoundException('Một số vai trò không tồn tại');
    }

    return roles;
  }

  private async findOne(id: string) {
    const user = await this.userRepository.findOne({
      select: this.selectFields(),
      where: {
        id,
      },
      relations: {
        facultyDepartment: true,
        roles: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    return user;
  }

  private selectFields(): FindOptionsSelect<UserEntity> {
    return {
      id: true,
      fullName: true,
      username: true,
      code: true,
      createdAt: true,
      facultyDepartment: {
        id: true,
        name: true,
        code: true,
        isFaculty: true,
      },
      roles: {
        id: true,
        name: true,
        description: true,
      },
    };
  }
}
