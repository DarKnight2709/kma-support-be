// import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
// import { InjectRepository } from '@nestjs/typeorm';
// import { PermissionEntity } from 'src/database/entities/permission.entity';
// import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
// import { CurrentUserType } from 'src/shared/decorators/current-user.decorator';
// import { HttpMethod } from 'src/shared/enums/http-method.enum';
// import { IRouteInfo } from 'src/shared/types';
// import { Repository } from 'typeorm';
// import { UpdatePermissionDto } from './permission.dto';

// @Injectable()
// export class PermissionService {
//   private readonly logger = new Logger(PermissionService.name);

//   constructor(
//     @InjectRepository(PermissionEntity)
//     private readonly permissionRepository: Repository<PermissionEntity>,
//   ) {}

//   async update(id: string, updatePermissionDto: UpdatePermissionDto) {
//     const permission = await this.permissionRepository.findOne({
//       where: { id },
//     });

//     if (!permission) {
//       throw new NotFoundException('Quyền hạn không tồn tại');
//     }

//     permission.name = updatePermissionDto.name;
//     permission.description = updatePermissionDto.description || '';

//     return await this.permissionRepository.save(permission);
//   }

//   async getModules(user: CurrentUserType, permission: CurrentPermissionType, isAdmin: boolean) {
//     if (!isAdmin) {
//       const moduleSet = new Set<string>();
//       for (const role of user.roles) {
//         if (!role.scopeFacultyDepartmentId || permission.scope.includes(role.scopeFacultyDepartmentId)) {
//           for (const permission of role.permissions) {
//             moduleSet.add(permission.module);
//           }
//         }
//       }
//       return Array.from(moduleSet);
//     }

//     const modules = await this.permissionRepository
//       .createQueryBuilder('permission')
//       .select('DISTINCT permission.module', 'module')
//       .orderBy('permission.module', 'ASC')
//       .getRawMany();

//     return modules.map((item) => item.module);
//   }

//   async getPermissionsByModule(
//     module: string,
//     user: CurrentUserType,
//     permission: CurrentPermissionType,
//     isAdmin: boolean,
//   ) {
//     const modules = await this.getModules(user, permission, isAdmin);

//     if (!modules.includes(module)) {
//       throw new ForbiddenException('Bạn không có quyền truy cập module này');
//     }

//     if (!isAdmin) {
//       const permissionSet = new Set<PermissionEntity>();
//       for (const role of user.roles) {
//         if (!role.scopeFacultyDepartmentId || permission.scope.includes(role.scopeFacultyDepartmentId)) {
//           for (const permission of role.permissions) {
//             if (permission.module === module) {
//               permissionSet.add(permission);
//             }
//           }
//         }
//       }
//       return Array.from(permissionSet);
//     }

//     return await this.permissionRepository.find({
//       where: { module },
//       order: {
//         path: 'ASC',
//         method: 'ASC',
//       },
//     });
//   }

//   async syncPermissions(routes: IRouteInfo[]) {
//     this.logger.log(`Starting sync ${routes.length} permissions...`);

//     try {
//       // Bắt đầu transaction
//       await this.permissionRepository.manager.transaction(async (manager) => {
//         const permissionRepo = manager.getRepository(PermissionEntity);

//         // Lấy tất cả permissions hiện tại
//         const existingPermissions = await permissionRepo.find();
//         const existingRoutes = new Set(existingPermissions.map((p) => `${p.method}:${p.path}`));

//         // Tìm routes mới cần thêm
//         const newRoutes = routes.filter((route) => !existingRoutes.has(`${route.method}:${route.path}`));

//         // Tìm routes cũ cần xóa (không còn trong code)
//         const currentRoutes = new Set(routes.map((route) => `${route.method}:${route.path}`));
//         const routesToDelete = existingPermissions.filter((p) => !currentRoutes.has(`${p.method}:${p.path}`));

//         // Insert routes mới
//         if (newRoutes.length > 0) {
//           const permissionsToInsert = newRoutes.map((route) =>
//             permissionRepo.create({
//               name: `${route.method} ${route.path}`,
//               method: route.method as HttpMethod,
//               path: route.path,
//               module: route.module,
//             }),
//           );

//           await permissionRepo.insert(permissionsToInsert);
//           this.logger.log(`✅ Inserted ${newRoutes.length} new permissions`);
//         }

//         // Xóa routes cũ (optional - có thể comment nếu không muốn xóa)
//         if (routesToDelete.length > 0) {
//           const idsToDelete = routesToDelete.map((p) => p.id);
//           await permissionRepo.delete(idsToDelete);
//           this.logger.log(`🗑️  Deleted ${routesToDelete.length} old permissions`);
//         }

//         // Cập nhật thông tin cho routes đã tồn tại
//         // const routesToUpdate = routes.filter((route) =>
//         //   existingRoutes.has(`${route.method}:${route.path}`),
//         // );

//         // for (const route of routesToUpdate) {
//         //   await permissionRepo.update(
//         //     { method: route.method as HttpMethod, path: route.path },
//         //     {
//         //       module: route.module,
//         //     },
//         //   );
//         // }

//         // if (routesToUpdate.length > 0) {
//         //   this.logger.log(
//         //     `🔄 Updated ${routesToUpdate.length} existing permissions`,
//         //   );
//         // }
//       });

//       this.logger.log('✅ Permission sync completed successfully');
//     } catch (error) {
//       this.logger.error('❌ Permission sync failed:', error);
//       throw error;
//     }
//   }
// }
