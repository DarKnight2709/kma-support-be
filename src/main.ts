import { INestApplication, Logger, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { corsConfig } from './configs/cors.config';
import { configSwagger } from './configs/swagger.config';
import { PermissionService } from './modules/permission/permission.service';
import { RoleService } from './modules/role/role.service';
import { UserService } from './modules/user/user.service';
import { WebsocketAdapter } from './modules/websocket/websocket.adapter';
import { ConfigService } from './shared/services/config.service';
import { getRoutesInfo } from './shared/utils/utils';

async function initPermissions(app: INestApplication) {
  Logger.log('Init permissions...', 'Bootstrap');

  const permissionService = app.get(PermissionService);

  // Lấy thông tin routes
  const routes = getRoutesInfo(app);

  if (routes.length === 0) {
    Logger.log('No routes found', 'Bootstrap');
  } else {
    Logger.log(`Syncing ${routes.length} permissions...`, 'Bootstrap');
    await permissionService.syncPermissions(routes);
  }

  Logger.log('Permissions synced successfully', 'Bootstrap');
}

async function initSystemRole(app: INestApplication) {
  Logger.log('Init system role...', 'Bootstrap');

  const roleService = app.get(RoleService);

  await roleService.syncSystemRole();

  Logger.log('System role synced successfully', 'Bootstrap');
}

async function initAdminUser(app: INestApplication) {
  Logger.log('Init admin user...', 'Bootstrap');

  const userService = app.get(UserService);

  await userService.syncAdminUser();

  Logger.log('Admin user synced successfully', 'Bootstrap');
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);

  // Get config
  const API_PREFIX = configService.get('API_PREFIX');
  const API_DEFAULT_VERSION = configService.get('API_DEFAULT_VERSION');
  const PORT = configService.get('PORT');
  const API_URL = configService.get('API_URL');

  // Body limit
  app.useBodyParser('json', { limit: '10mb' });

  // Setup base trust proxy
  app.set('trust proxy', 1);

  // Set global prefix and versioning
  app.setGlobalPrefix(API_PREFIX);
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: String(API_DEFAULT_VERSION),
  });

  // Setup CORS
  const corsCfg = corsConfig(configService);
  app.enableCors(corsCfg);

  // Setup Websocket
  app.useWebSocketAdapter(new WebsocketAdapter(app, configService, corsCfg));

  // Setup Swagger
  const { swaggerEnabled, swaggerUrl } = configSwagger(app, configService);

  // if (configService.isProduction) {
  //   // Init permissions
  //   await initPermissions(app);
  //   // Init system role
  //   await initSystemRole(app);
  //   // Init admin user
  //   await initAdminUser(app);
  // }

  // Start server
  try {
    await app.listen(PORT);
    Logger.log(`Server is running on ${API_URL}`, 'Bootstrap');
    if (swaggerEnabled) {
      Logger.log(`Swagger is running on ${swaggerUrl}`, 'Bootstrap');
    }
  } catch (error) {
    Logger.error(error, 'Bootstrap');
    process.exit(1);
  }
}
bootstrap();
