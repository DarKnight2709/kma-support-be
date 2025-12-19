import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { RefreshTokenEntity } from 'src/database/entities/refresh-token.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { CurrentUserType } from 'src/shared/decorators/current-user.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { HashingService } from 'src/shared/services/hashing.service';
import { RsaKeyManager } from 'src/shared/utils/RsaKeyManager';
import { QueryFailedError, Repository } from 'typeorm';
import {
  ChangePasswordDto,
  LoginDto,
  RefreshTokenDto,
  UpdatePersonalInfoDto,
} from './auth.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepository: Repository<RefreshTokenEntity>,
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialsRepository: Repository<AcademicCredentialsEntity>,
    @InjectRepository(ExemptionPercentageEntity)
    private readonly exemptionPercentageRepository: Repository<ExemptionPercentageEntity>,
    private readonly keyManager: RsaKeyManager,
    private readonly hashingService: HashingService,
    private readonly configService: ConfigService,
  ) {}

  async getMe(user: CurrentUserType) {
    const res = await this.userRepository.findOne({
      where: { id: user.id },
      select: {
        id: true,
        fullName: true,
        username: true,
        code: true,
        facultyDepartmentId: true,
        roles: {
          id: true,
          name: true,
          isActive: true,
          isSystemRole: true,
          scopeFacultyDepartmentId: true,
          scopeFacultyDepartment: {
            id: true,
            name: true,
          },
          permissions: {
            id: true,
            name: true,
            path: true,
            method: true,
            module: true,
          },
        },
        salaryCoefficient: true,
        salary: true,
        position: true,
        dateOfBirth: true,
        exemptionPercentageId: true,
        academicCredentialId: true,
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
          isFaculty: true,
        },
        academicCredential: {
          id: true,
          name: true,
        },
        exemptionPercentage: {
          id: true,
          reason: true,
          percentage: true,
        },
      },
      relations: {
        roles: {
          scopeFacultyDepartment: true,
          permissions: true,
        },
        facultyDepartment: true,
        academicCredential: true,
        exemptionPercentage: true,
      },
    });
    return res;
  }

  async login(loginDto: LoginDto, ipAddress?: string, userAgent?: string) {
    const { username, password } = loginDto;

    // Tìm user theo username
    const user = await this.userRepository.findOne({
      where: { username },
      relations: {
        roles: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng');
    }

    // Kiểm tra mật khẩu
    const isPasswordValid = this.hashingService.compare(
      password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng');
    }

    // Tạo access token và refresh token
    const accessToken = this.generateAccessToken(user);
    const refreshToken = await this.generateRefreshToken(
      user,
      ipAddress,
      userAgent,
    );

    return {
      accessToken,
      refreshToken,
    };
  }

  async refreshToken(
    refreshTokenDto: RefreshTokenDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const { refreshToken } = refreshTokenDto;

    try {
      // Verify refresh token
      jwt.verify(refreshToken, this.keyManager.getPublicKeyRefresh(), {
        algorithms: ['RS256'],
      });

      // Kiểm tra refresh token trong database
      const storedToken = await this.refreshTokenRepository.findOne({
        where: {
          token: this.hashToken(refreshToken),
        },
        relations: {
          user: {
            roles: true,
          },
        },
      });

      if (
        !storedToken ||
        storedToken.isRevoked ||
        storedToken.expiresAt < new Date()
      ) {
        throw new UnauthorizedException(
          'Refresh token không hợp lệ hoặc đã hết hạn',
        );
      }

      // Thu hồi refresh token cũ
      await this.refreshTokenRepository.update(
        { token: this.hashToken(refreshToken) },
        { isRevoked: true },
      );

      // Tạo cặp token mới
      const newAccessToken = this.generateAccessToken(storedToken.user);
      const newRefreshToken = await this.generateRefreshToken(
        storedToken.user,
        ipAddress,
        userAgent,
      );

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      };
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedException(
          'Refresh token đã hết hạn, vui lòng đăng nhập lại',
        );
      }

      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedException(
          'Refresh token không hợp lệ, vui lòng đăng nhập lại',
        );
      }

      if (error instanceof UnauthorizedException) {
        throw error;
      }

      this.logger.error('Refresh token verification failed:', error);
      throw new UnauthorizedException('Refresh token không hợp lệ');
    }
  }

  async logout(refreshToken: string) {
    try {
      // Verify refresh token
      jwt.verify(refreshToken, this.keyManager.getPublicKeyRefresh(), {
        algorithms: ['RS256'],
      });

      // Đánh dấu refresh token là đã thu hồi
      await this.refreshTokenRepository.update(
        { token: this.hashToken(refreshToken) },
        { isRevoked: true },
      );

      return { message: 'Đăng xuất thành công' };
    } catch (error) {
      this.logger.error('Logout failed:', error);
      // Vẫn trả về thành công để không leak thông tin
      return { message: 'Đăng xuất thành công' };
    }
  }

  private generateAccessToken(user: UserEntity): string {
    const payload = {
      sub: user.id,
      username: user.username,
      roles: user.roles.map((role) => role.name),
    };

    return jwt.sign(payload, this.keyManager.getPrivateKeyAccess(), {
      algorithm: 'RS256',
      expiresIn: this.configService.get('ACCESS_TOKEN_EXPIRES_IN'),
    });
  }

  private async generateRefreshToken(
    user: UserEntity,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<string> {
    const jti = crypto.randomUUID();
    const payload = {
      sub: user.id,
      jti,
    };

    const refreshToken = jwt.sign(
      payload,
      this.keyManager.getPrivateKeyRefresh(),
      {
        algorithm: 'RS256',
        expiresIn: this.configService.get('REFRESH_TOKEN_EXPIRES_IN'),
      },
    );

    // Lưu refresh token vào database
    const refreshTokenEntity = this.refreshTokenRepository.create({
      token: this.hashToken(refreshToken),
      userId: user.id,
      expiresAt: new Date(
        Date.now() + this.configService.get('REFRESH_TOKEN_EXPIRES_IN') * 1000,
      ),
      ipAddress,
      userAgent,
    });

    await this.refreshTokenRepository.save(refreshTokenEntity);

    return refreshToken;
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  // Dọn dẹp refresh token hết hạn
  async cleanupExpiredTokens() {
    const result = await this.refreshTokenRepository.delete({
      expiresAt: new Date(),
    });

    this.logger.log(`Đã xóa ${result.affected} refresh token hết hạn`);
  }

  async updatePersonalInfo(
    userId: string,
    updateDto: UpdatePersonalInfoDto,
  ): Promise<{ message: string }> {
    try {
      // Tìm user
      const user = await this.userRepository.findOne({
        where: { id: userId },
      });

      if (!user) {
        throw new NotFoundException('Không tìm thấy người dùng');
      }

      // Validate academic credential nếu có
      if (updateDto.academicCredentialId) {
        const academicCredential =
          await this.academicCredentialsRepository.findOne({
            where: { id: updateDto.academicCredentialId },
          });

        if (!academicCredential) {
          throw new BadRequestException('Học hàm/học vị không tồn tại');
        }
      }

      // Validate exemption percentage nếu có
      if (updateDto.exemptionPercentageId !== undefined) {
        if (updateDto.exemptionPercentageId !== null) {
          const exemptionPercentage =
            await this.exemptionPercentageRepository.findOne({
              where: { id: updateDto.exemptionPercentageId },
            });

          if (!exemptionPercentage) {
            throw new BadRequestException('Phần trăm miễn giảm không tồn tại');
          }
        }
      }

      // Cập nhật các trường được phép
      if (updateDto.dateOfBirth !== undefined) {
        user.dateOfBirth = updateDto.dateOfBirth;
      }
      if (updateDto.academicCredentialId !== undefined) {
        user.academicCredentialId = updateDto.academicCredentialId;
      }
      if (updateDto.position !== undefined) {
        user.position = updateDto.position;
      }
      if (updateDto.exemptionPercentageId !== undefined) {
        user.exemptionPercentageId = updateDto.exemptionPercentageId;
      }
      if (updateDto.salaryCoefficient !== undefined) {
        user.salaryCoefficient = updateDto.salaryCoefficient;
      }
      if (updateDto.salary !== undefined) {
        user.salary = updateDto.salary;
      }

      await this.userRepository.save(user);

      return { message: 'Cập nhật thông tin cá nhân thành công' };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('Lỗi cập nhật thông tin cá nhân', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Không thể cập nhật thông tin cá nhân',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể cập nhật thông tin cá nhân',
      });
    }
  }

  async changePassword(
    userId: string,
    changePasswordDto: ChangePasswordDto,
  ): Promise<{ message: string; forceLogout: boolean }> {
    try {
      const { oldPassword, newPassword, forceLogout } = changePasswordDto;

      // Tìm user
      const user = await this.userRepository.findOne({
        where: { id: userId },
        select: {
          id: true,
          password: true,
        },
      });

      if (!user) {
        throw new NotFoundException('Không tìm thấy người dùng');
      }

      // Kiểm tra mật khẩu cũ
      const isOldPasswordValid = this.hashingService.compare(
        oldPassword,
        user.password,
      );

      if (!isOldPasswordValid) {
        throw new BadRequestException('Mật khẩu cũ không đúng');
      }

      // Kiểm tra mật khẩu mới không được trùng với mật khẩu cũ
      const isSamePassword = this.hashingService.compare(
        newPassword,
        user.password,
      );

      if (isSamePassword) {
        throw new BadRequestException('Mật khẩu mới phải khác với mật khẩu cũ');
      }

      // Hash mật khẩu mới
      const hashedNewPassword = this.hashingService.hash(newPassword);

      // Cập nhật mật khẩu
      user.password = hashedNewPassword;
      await this.userRepository.save(user);

      if (forceLogout) {
        // Xóa tất cả refresh token của user
        await this.refreshTokenRepository.delete({
          userId: user.id,
        });

        this.logger.log(
          `Đã xóa tất cả refresh token của user ${userId} sau khi đổi mật khẩu`,
        );
      }

      return {
        message: 'Đổi mật khẩu thành công',
        forceLogout: forceLogout === true,
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('Lỗi đổi mật khẩu', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Không thể đổi mật khẩu',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể đổi mật khẩu',
      });
    }
  }
}
