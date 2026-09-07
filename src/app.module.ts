import { ClassSerializerInterceptor, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { BackupModule } from 'src/modules/backup/backup.module';
import { AuditableSubscriber } from 'src/shared/subscribers/auditable.subscriber';
import { DatabaseModule } from './database/database.module';
import { AcademicCredentialModule } from './modules/academic-credential/academic-credential.module';
import { AcademicYearsModule } from './modules/academic-years/academic-years.module';
import { AccountModule } from './modules/account/account.module';
import { AuthModule } from './modules/auth/auth.module';
import { BuildingModule } from './modules/building/building.module';
import { ClassroomModule } from './modules/classroom/classroom.module';
import { ContractModule } from './modules/contract/contract.module';
import { CourseModule } from './modules/course/course.module';
import { EducationalSystemModule } from './modules/educational-system/educational-system.module';
import { ExamManagementModule } from './modules/exam-management/exam-management.module';
import { ExemptionPercentageModule } from './modules/exemption-percentage/exemption-percentage.module';
import { ExtraClassesModule } from './modules/extra-classes/extra-classes.module';
import { FacultyDepartmentModule } from './modules/faculty-department/faculty-department.module';
import { FilesModule } from './modules/files/files.module';
import { LectureInvitationMoneyModule } from './modules/lecture-invitation-money/lecture-invitation-money.module';
import { ProfessionalRankModule } from './modules/professional-rank/professional-rank.module';
import { ProjectBatchModule } from './modules/project-batch/project-batch.module';
import { ProjectLecturerHoursModule } from './modules/project-lecturer-hours/project-lecturer-hours.module';
import { ProjectModule } from './modules/project/project.module';
import { RequestToChangeLecturerInfoInProjectModule } from './modules/request-to-change-lecturer-info-in-project/request-to-change-lecturer-info-in-project.module';
import { RequestToChangeLecturerInfoInStandardModule } from './modules/request-to-change-lecturer-info-in-standard/request-to-change-lecturer-info-in-standard.module';
import { RoleModule } from './modules/role/role.module';
import { ScientificResearchModule } from './modules/scientific-research/scientific-research.module';
import { SemesterModule } from './modules/semester/semester.module';
import { SettingsModule } from './modules/settings/settings.module';
import { StandardModule } from './modules/standard/standard.module';
import { StatisticsModule } from './modules/statistics/statistics.module';
import { SubjectModule } from './modules/subject/subject.module';
import { TeachingAssignmentsModule } from './modules/teaching-assignments/teaching-assignments.module';
import { TimeslotsModule } from './modules/timeslots/timeslots.module';
import { TimetableModule } from './modules/timetable/timetable.module';
import { UserModule } from './modules/user/user.module';
import { VisitingLecturerModule } from './modules/visiting-lecturer/visiting-lecturer.module';
import { WebsocketModule } from './modules/websocket/websocket.module';
import { JwtGuard } from './shared/guards/jwt.guard';
import { PermissionGuard } from './shared/guards/permission.guard';
import { AcademicYearStatusInterceptor } from './shared/interceptors/AcademicYearStatusInterceptor';
import { CompressionMiddleware } from './shared/middlewares/compression.middleware';
import { HelmetMiddleware } from './shared/middlewares/helmet.middleware';
import { MorganMiddleware } from './shared/middlewares/morgan.middleware';
import { SharedModule } from './shared/shared.module';
import { CommonsModule } from './modules/commons/commons.module';
import { CustomRateLimitGuard } from './shared/guards/custom-rate-limit.guard';

@Module({
  imports: [
    DatabaseModule,
    SharedModule,
    AcademicCredentialModule,
    FacultyDepartmentModule,
    SubjectModule,
    RoleModule,
    AcademicYearsModule,
    BuildingModule,
    ClassroomModule,
    CourseModule,
    EducationalSystemModule,
    LectureInvitationMoneyModule,
    ExemptionPercentageModule,
    UserModule,
    VisitingLecturerModule,
    AccountModule,
    AuthModule,
    FilesModule,
    TimetableModule,
    TimeslotsModule,
    WebsocketModule,
    StandardModule,
    StatisticsModule,
    RequestToChangeLecturerInfoInStandardModule,
    RequestToChangeLecturerInfoInProjectModule,
    ContractModule,
    ProjectModule,
    ProjectLecturerHoursModule,
    SettingsModule,
    ScientificResearchModule,
    ProfessionalRankModule,
    SemesterModule,
    ProjectBatchModule,
    BackupModule,
    ExamManagementModule,
    ExtraClassesModule,
    TeachingAssignmentsModule,
    CommonsModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ClassSerializerInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: JwtGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CustomRateLimitGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AcademicYearStatusInterceptor,
    },
    AuditableSubscriber,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(MorganMiddleware, HelmetMiddleware, CompressionMiddleware).forRoutes('*path');
  }
}
