import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import { Logger } from '@nestjs/common';
import { RoleService } from 'src/modules/role/role.service';
import { Repository } from 'typeorm';
import { UserEntity } from 'src/database/entities/user.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RoleEntity } from 'src/database/entities/role.entity';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SystemRole } from 'src/shared/enums/system-role';
import { Gender } from 'src/shared/enums/gender.enum';
import * as bcrypt from 'bcryptjs';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger(bootstrap.name);

  const roleService = app.get(RoleService);
  await roleService.syncSystemRole();
  logger.log('Vai trò hệ thống đã được tạo thành công');

  const userRepository = app.get<Repository<UserEntity>>(getRepositoryToken(UserEntity));
  const roleRepository = app.get<Repository<RoleEntity>>(getRepositoryToken(RoleEntity));
  const exemptionRepository = app.get<Repository<ExemptionPercentageEntity>>(
    getRepositoryToken(ExemptionPercentageEntity),
  );
  const academicRepository = app.get<Repository<AcademicCredentialsEntity>>(
    getRepositoryToken(AcademicCredentialsEntity),
  );
  const facultyRepository = app.get<Repository<FacultyDepartmentEntity>>(getRepositoryToken(FacultyDepartmentEntity));

  // ── Exemption percentage mặc định ───────────────────────
  let exemptionPercentage = await exemptionRepository.findOne({
    where: { percentage: 0, reason: 'Không có miễn giảm' },
  });
  if (!exemptionPercentage) {
    exemptionPercentage = await exemptionRepository.save(
      exemptionRepository.create({ percentage: 0, reason: 'Không có miễn giảm' }),
    );
    logger.log('Đã tạo exemption percentage mặc định');
  } else {
    logger.log('Exemption percentage mặc định đã tồn tại, bỏ qua');
  }
  if (!exemptionPercentage) throw new Error('Không thể tạo exemption percentage mặc định');

  // ── Academic credential mặc định ────────────────────────
  let academicCredential = await academicRepository.findOne({
    where: { name: 'Không có học hàm/học vị' },
  });
  if (!academicCredential) {
    academicCredential = await academicRepository.save(
      academicRepository.create({
        name: 'Không có học hàm/học vị',
        description: 'Mặc định cho admin',
      }),
    );
    logger.log('Đã tạo academic credential mặc định');
  } else {
    logger.log('Academic credential mặc định đã tồn tại, bỏ qua');
  }
  if (!academicCredential) throw new Error('Không thể tạo academic credential mặc định');

  // ── Faculty department mặc định ─────────────────────────
  let facultyDepartment = await facultyRepository.findOne({
    where: { code: 'ADMIN' },
  });
  if (!facultyDepartment) {
    facultyDepartment = await facultyRepository.save(
      facultyRepository.create({
        code: 'ADMIN',
        name: 'Administration',
        description: 'Phòng quản trị hệ thống',
        isFaculty: false,
      }),
    );
    logger.log('Đã tạo faculty department mặc định');
  } else {
    logger.log('Faculty department mặc định đã tồn tại, bỏ qua');
  }
  if (!facultyDepartment) throw new Error('Không thể tạo faculty department mặc định');

  // ── Role admin ───────────────────────────────────────────
  let adminRole = await roleRepository.findOne({
    where: { name: SystemRole.ADMIN },
  });
  if (!adminRole) {
    adminRole = await roleRepository.save(
      roleRepository.create({ name: SystemRole.ADMIN, description: 'Administrator' }),
    );
    logger.log('Đã tạo role admin');
  } else {
    logger.log('Role admin đã tồn tại, bỏ qua');
  }
  if (!adminRole) throw new Error('Không thể tạo role admin');

  // ── User admin ───────────────────────────────────────────
  const existingAdmin = await userRepository.findOne({
    where: { username: SystemRole.ADMIN },
  });

  if (existingAdmin) {
    logger.log('User admin đã tồn tại, bỏ qua');
  } else {
    // User không upsert được vì password cần hash mới mỗi lần tạo
    // và không muốn ghi đè password nếu admin đã đổi
    const hashedPassword = await bcrypt.hash('Admin@123', 10);

    const adminUser = userRepository.create({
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

    await userRepository.save(adminUser);
    logger.log('Đã tạo user admin thành công');
    logger.log('Username: admin');
    logger.log('Password: Admin@123');
  }

  await app.close();
  process.exit(0);
}
bootstrap();
