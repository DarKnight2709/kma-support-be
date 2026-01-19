import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RoleEntity } from 'src/database/entities/role.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { HashingService } from 'src/shared/services/hashing.service';
import {
  FindOptionsSelect,
  FindOptionsWhere,
  ILike,
  In,
  Repository,
} from 'typeorm';
import { QueryAccountDto, UpdateAccountDto } from './account.dto';
import resolveFacultyScope from '../../shared/utils/resolveFacultyScope';

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepository: Repository<RoleEntity>,
    private readonly hashingService: HashingService,
  ) {}

  async findAll(
    queryDto: QueryAccountDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const { page, limit, search, facultyDepartmentId } = queryDto;
    const skip = (page - 1) * limit;

    const whereConditions: FindOptionsWhere<UserEntity> = {
      facultyDepartmentId: resolveFacultyScope(
        isAdmin,
        permission.scope,
        facultyDepartmentId,
      ),
    };

    try {
      // Chỉ select các thông tin cơ bản liên quan đến tài khoản
      const [data, total] = await this.userRepository.findAndCount({
        select: this.selectFields(),
        where: [
          {
            ...whereConditions,
            fullName: search ? ILike(`%${search}%`) : undefined,
          },
          {
            ...whereConditions,
            username: search ? ILike(`%${search}%`) : undefined,
          },
          {
            ...whereConditions,
            code: search ? ILike(`%${search}%`) : undefined,
          },
        ].filter((condition) =>
          Object.values(condition).some((value) => value !== undefined),
        ),
        skip,
        take: limit,
        order: {
          createdAt: 'DESC',
        },
        relations: {
          facultyDepartment: true,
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
      this.logger.error('Lỗi lấy danh sách tài khoản', error);
      throw new BadRequestException('Không thể lấy danh sách tài khoản');
    }
  }

  async findOne(id: string) {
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

  async update(
    id: string,
    updateAccountDto: UpdateAccountDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const user = await this.userRepository.findOne({
      where: {
        id,
        facultyDepartmentId: resolveFacultyScope(isAdmin, permission.scope),
      },
      relations: {
        facultyDepartment: true,
        roles: true,
      },
    });

    if (!user) {
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Không tìm thấy tài khoản',
      });
    }

    // Kiểm tra roleIds có tồn tại không (nếu có cập nhật)
    const roleIdsSet = new Set(updateAccountDto.roleIds);
    if (roleIdsSet.size > 0) {
      const roles = await this.roleRepository.find({
        where: {
          id: In(Array.from(roleIdsSet)),
        },
        select: {
          id: true,
        },
      });
      if (roles.length !== roleIdsSet.size) {
        throw new NotFoundException('Một số vai trò không tồn tại');
      }
      user.roles = roles;
    } else {
      user.roles = [];
    }

    // Chỉ cập nhật các thông tin được phép
    if (updateAccountDto.fullName !== undefined) {
      user.fullName = updateAccountDto.fullName;
    }

    // Xử lý password nếu có cập nhật
    if (updateAccountDto.password && updateAccountDto.password.length > 0) {
      const isPasswordChanged = this.hashingService.compare(
        updateAccountDto.password,
        user.password,
      );
      if (!isPasswordChanged) {
        user.password = this.hashingService.hash(updateAccountDto.password);
      }
    }
    try {
      const updatedUser = await this.userRepository.save(user);
      return await this.findOne(updatedUser.id);
    } catch (error) {
      this.logger.error('Lỗi cập nhật tài khoản', error);
      throw new BadRequestException('Không thể cập nhật tài khoản');
    }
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
