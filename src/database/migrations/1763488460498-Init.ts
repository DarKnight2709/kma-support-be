import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1763488460498 implements MigrationInterface {
  name = 'Init1763488460498';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "tb_academic_credentials" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "name" character varying NOT NULL, "description" character varying DEFAULT '', CONSTRAINT "UQ_fbd8d53e504611af251d1911178" UNIQUE ("name"), CONSTRAINT "PK_f2a5b108cc91b14984762efbfb3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_academic_years" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "year_code" character varying(20) NOT NULL, CONSTRAINT "UQ_524e1bda8b11e7f97e92c7ad5e9" UNIQUE ("year_code"), CONSTRAINT "PK_eecec28c888660c09ec86d6a504" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_academic_years"."year_code" IS 'Mã năm học (VD: 2023-2024)'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_educational_systems_education_levels_enum" AS ENUM('Nghiên cứu sinh', 'Đại học', 'Cao học')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_educational_systems_tuitions_enum" AS ENUM('Đóng học phí', 'Mật mã')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_educational_systems" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "code" text NOT NULL, "name_class" character varying NOT NULL, "education_levels" "public"."tbl_educational_systems_education_levels_enum" NOT NULL, "tuitions" "public"."tbl_educational_systems_tuitions_enum" NOT NULL, "student_category" character varying NOT NULL, "contract_form" jsonb, CONSTRAINT "PK_01b8c157e5803a427c8a08b03fd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_b697423323d825ce75e1e97286" ON "tbl_educational_systems" ("education_levels", "tuitions") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_contract_numbers_semester_enum" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_contract_numbers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "contract_number" integer NOT NULL, "liquidation_number" integer NOT NULL, "visiting_lecturer_id" uuid, "semester" "public"."tbl_contract_numbers_semester_enum" NOT NULL, "academic_year_id" uuid NOT NULL, "educational_system_id" uuid NOT NULL, CONSTRAINT "PK_213296ae20a1c5bdd6f64e2784d" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_contract_numbers"."contract_number" IS 'Số hợp đồng'; COMMENT ON COLUMN "tbl_contract_numbers"."liquidation_number" IS 'Số thanh lý'; COMMENT ON COLUMN "tbl_contract_numbers"."semester" IS 'Kỳ học trong chương trình'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_faculty_departments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "code" character varying NOT NULL, "name" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', "is_faculty" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_8e8c82b2ece8a2bca58a5476123" UNIQUE ("code"), CONSTRAINT "PK_5270b7c9705feca913afa7f2e8a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_exemption_percentage" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "percentage" numeric NOT NULL, "reason" character varying NOT NULL, CONSTRAINT "PK_c3d3b10b78994bb6927827d57ab" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_exemption_percentage"."percentage" IS 'Phần trăm miễn giảm'; COMMENT ON COLUMN "tbl_exemption_percentage"."reason" IS 'Lý do miễn giảm'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_permissions_method_enum" AS ENUM('GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_permissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "name" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', "path" character varying NOT NULL, "method" "public"."tbl_permissions_method_enum" NOT NULL, "module" character varying NOT NULL, CONSTRAINT "PK_5a13bf078da14cd3e1a02c18f1f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_5af21a2639df2a7c9f5c8c16d9" ON "tbl_permissions" ("path", "method") `,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "name" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', "is_active" boolean NOT NULL DEFAULT true, "is_system_role" boolean NOT NULL DEFAULT false, "scope_faculty_department_id" uuid, CONSTRAINT "UQ_c66ad9b66e745c38759de5273b0" UNIQUE ("name"), CONSTRAINT "PK_4c23f8d37e9156cf5d86321c105" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_users_gender_enum" AS ENUM('MALE', 'FEMALE', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "full_name" character varying NOT NULL, "username" character varying NOT NULL, "code" character varying(50) NOT NULL, "password" character varying NOT NULL, "gender" "public"."tbl_users_gender_enum" NOT NULL DEFAULT 'OTHER', "date_of_birth" TIMESTAMP WITH TIME ZONE, "phone" character varying(20), "email" character varying(255), "work_place" text, "citizen_id" character varying(50), "citizen_id_issue_date" TIMESTAMP WITH TIME ZONE, "citizen_id_issue_place" character varying(255), "citizen_id_front" jsonb, "citizen_id_back" jsonb, "citizen_id_address" text, "current_address" text, "are_teaching" boolean NOT NULL DEFAULT true, "salary_coefficient" numeric NOT NULL DEFAULT '0', "salary" numeric NOT NULL DEFAULT '0', "position" character varying NOT NULL DEFAULT '', "bank_account" character varying, "bank_name" character varying, "bank_branch" character varying, "tax_code" character varying, "profile_file" jsonb, "highest_degree" jsonb, "qr_code" jsonb, "exemption_percentage_id" uuid, "subject_id" uuid, "academic_credential_id" uuid NOT NULL, "faculty_department_id" uuid NOT NULL, CONSTRAINT "UQ_22e9c745c648bad6b39c5d5b58e" UNIQUE ("username"), CONSTRAINT "UQ_126e4a15a440d900efa12780311" UNIQUE ("code"), CONSTRAINT "PK_bb1d884179b3e42514b36c01e4e" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_users"."full_name" IS 'Họ và tên'; COMMENT ON COLUMN "tbl_users"."username" IS 'Tên đăng nhập'; COMMENT ON COLUMN "tbl_users"."code" IS 'Mã nhân viên duy nhất'; COMMENT ON COLUMN "tbl_users"."password" IS 'Mật khẩu'; COMMENT ON COLUMN "tbl_users"."gender" IS 'Giới tính'; COMMENT ON COLUMN "tbl_users"."date_of_birth" IS 'Ngày sinh'; COMMENT ON COLUMN "tbl_users"."phone" IS 'Số điện thoại'; COMMENT ON COLUMN "tbl_users"."email" IS 'Địa chỉ email'; COMMENT ON COLUMN "tbl_users"."work_place" IS 'Nơi công tác'; COMMENT ON COLUMN "tbl_users"."citizen_id" IS 'Căn cước công dân'; COMMENT ON COLUMN "tbl_users"."citizen_id_issue_date" IS 'Ngày cấp CCCD'; COMMENT ON COLUMN "tbl_users"."citizen_id_issue_place" IS 'Nơi cấp CCCD'; COMMENT ON COLUMN "tbl_users"."citizen_id_front" IS 'Tệp hình ảnh CCCD trước'; COMMENT ON COLUMN "tbl_users"."citizen_id_back" IS 'Tệp hình ảnh CCCD sau'; COMMENT ON COLUMN "tbl_users"."citizen_id_address" IS 'Địa chỉ trên CCCD'; COMMENT ON COLUMN "tbl_users"."current_address" IS 'Địa chỉ hiện tại'; COMMENT ON COLUMN "tbl_users"."are_teaching" IS 'Tình trạng giảng dạy'; COMMENT ON COLUMN "tbl_users"."salary_coefficient" IS 'Hệ số lương'; COMMENT ON COLUMN "tbl_users"."salary" IS 'Lương'; COMMENT ON COLUMN "tbl_users"."position" IS 'Chức vụ'; COMMENT ON COLUMN "tbl_users"."bank_account" IS 'Số tài khoản'; COMMENT ON COLUMN "tbl_users"."bank_name" IS 'Tên ngân hàng'; COMMENT ON COLUMN "tbl_users"."bank_branch" IS 'Chi nhánh'; COMMENT ON COLUMN "tbl_users"."tax_code" IS 'Mã số thuế'; COMMENT ON COLUMN "tbl_users"."profile_file" IS 'Tệp lí lịch cá nhân'; COMMENT ON COLUMN "tbl_users"."highest_degree" IS 'Bằng cấp cao nhất'; COMMENT ON COLUMN "tbl_users"."qr_code" IS 'Mã QR code chuyển khoản ngân hàng'; COMMENT ON COLUMN "tbl_users"."exemption_percentage_id" IS 'Phần trăm miễn giảm'; COMMENT ON COLUMN "tbl_users"."subject_id" IS 'Bộ môn (null nếu nhân viên thuộc khoa)'; COMMENT ON COLUMN "tbl_users"."academic_credential_id" IS 'Học hàm/học vị'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_subjects" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "code" character varying NOT NULL, "name" character varying NOT NULL, "description" character varying NOT NULL DEFAULT '', "faculty_department_id" uuid NOT NULL, "head_of_department_id" uuid, CONSTRAINT "UQ_849d2e5bf4784e6044765d51ef3" UNIQUE ("code"), CONSTRAINT "PK_9a5904fb59181d67dba4a8057b9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_courses_semester_enum" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_courses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "course_code" character varying NOT NULL, "course_name" character varying NOT NULL, "credits" integer NOT NULL, "semester" "public"."tbl_courses_semester_enum", "description" text, "faculty_department_id" uuid, "subject_id" uuid, CONSTRAINT "UQ_eb73f4f1e26d2d48e9879fde02b" UNIQUE ("course_code"), CONSTRAINT "PK_9481d2c4e251d3fe9f4f42ac261" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_courses"."course_code" IS 'Mã học phần (duy nhất)'; COMMENT ON COLUMN "tbl_courses"."course_name" IS 'Tên học phần'; COMMENT ON COLUMN "tbl_courses"."credits" IS 'Đơn vị học tín (số tín chỉ)'; COMMENT ON COLUMN "tbl_courses"."semester" IS 'Kỳ học trong chương trình'; COMMENT ON COLUMN "tbl_courses"."description" IS 'Mô tả môn học'; COMMENT ON COLUMN "tbl_courses"."faculty_department_id" IS 'ID khoa phụ trách học phần này'; COMMENT ON COLUMN "tbl_courses"."subject_id" IS 'ID bộ môn phụ trách học phần này'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_standards_semester_enum" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_standards" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "class_name" character varying(500) NOT NULL, "semester" "public"."tbl_standards_semester_enum" NOT NULL, "class_type" character varying(100), "student_count" integer DEFAULT '0', "theory_hours" integer DEFAULT '0', "crowd_class_coefficient" numeric(3,2) DEFAULT '1', "actual_hours" integer DEFAULT '0', "overtime_coefficient" numeric(3,2) DEFAULT '0', "standard_hours" numeric(6,2) DEFAULT '0', "start_date" date, "end_date" date, "lecturer_name" character varying(255), "is_official_standard" boolean NOT NULL DEFAULT false, "faculty_approved" boolean NOT NULL DEFAULT false, "training_approved" boolean NOT NULL DEFAULT false, "office_approved" boolean NOT NULL DEFAULT false, "notes" text, "course_id" uuid, "is_first_visiting_lecturer" boolean NOT NULL DEFAULT false, "first_visiting_lecturer_id" uuid, "is_second_visiting_lecturer" boolean NOT NULL DEFAULT false, "second_visiting_lecturer_id" uuid, "first_lecturer_id" uuid, "second_lecturer_id" uuid, "educational_system_id" uuid, "academic_year_id" uuid, "faculty_department_id" uuid, CONSTRAINT "UQ_7c4676ff63ef5833cad54386803" UNIQUE ("class_name", "semester", "academic_year_id"), CONSTRAINT "PK_1e610e8cf1c7e8efd9beeade973" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_standards"."class_name" IS 'Tên lớp học phần cụ thể (VD: Chuyên đề chuyên ngành chuyên sâu-1-25 (A1801))'; COMMENT ON COLUMN "tbl_standards"."semester" IS 'Kỳ học'; COMMENT ON COLUMN "tbl_standards"."class_type" IS 'Hình thức học (LT, TH, BT...)'; COMMENT ON COLUMN "tbl_standards"."student_count" IS 'Số sinh viên đăng ký'; COMMENT ON COLUMN "tbl_standards"."theory_hours" IS 'LL'; COMMENT ON COLUMN "tbl_standards"."crowd_class_coefficient" IS 'Hệ số lớp đông'; COMMENT ON COLUMN "tbl_standards"."actual_hours" IS 'LL thực'; COMMENT ON COLUMN "tbl_standards"."overtime_coefficient" IS 'Hệ số ngoài giờ'; COMMENT ON COLUMN "tbl_standards"."standard_hours" IS 'Số tiết quy chuẩn'; COMMENT ON COLUMN "tbl_standards"."start_date" IS 'Ngày bắt đầu'; COMMENT ON COLUMN "tbl_standards"."end_date" IS 'Ngày kết thúc'; COMMENT ON COLUMN "tbl_standards"."lecturer_name" IS 'Tên giảng viên trên thời khóa biểu'; COMMENT ON COLUMN "tbl_standards"."is_official_standard" IS 'Đã được thêm vào bảng quy chuẩn chính thức'; COMMENT ON COLUMN "tbl_standards"."faculty_approved" IS 'Khoa duyệt'; COMMENT ON COLUMN "tbl_standards"."training_approved" IS 'Đào tạo duyệt'; COMMENT ON COLUMN "tbl_standards"."office_approved" IS 'Văn phòng duyệt'; COMMENT ON COLUMN "tbl_standards"."notes" IS 'Ghi chú'; COMMENT ON COLUMN "tbl_standards"."course_id" IS 'ID học phần'; COMMENT ON COLUMN "tbl_standards"."is_first_visiting_lecturer" IS 'Là giảng viên chính, true nếu là giảng viên mời'; COMMENT ON COLUMN "tbl_standards"."is_second_visiting_lecturer" IS 'Là giảng viên phụ, true nếu là giảng viên mời'; COMMENT ON COLUMN "tbl_standards"."academic_year_id" IS 'ID năm học'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_visiting_lecturers_gender_enum" AS ENUM('MALE', 'FEMALE', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_visiting_lecturers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "full_name" character varying NOT NULL, "code" character varying(50) NOT NULL, "gender" "public"."tbl_visiting_lecturers_gender_enum" NOT NULL DEFAULT 'OTHER', "date_of_birth" TIMESTAMP WITH TIME ZONE, "phone" character varying(20), "email" character varying(255), "work_place" text, "citizen_id" character varying(50), "citizen_id_issue_date" TIMESTAMP WITH TIME ZONE, "citizen_id_issue_place" character varying(255), "citizen_id_front" jsonb, "citizen_id_back" jsonb, "citizen_id_address" text, "current_address" text, "are_teaching" boolean NOT NULL DEFAULT true, "salary_coefficient" numeric NOT NULL DEFAULT '0', "salary" numeric NOT NULL DEFAULT '0', "position" character varying NOT NULL DEFAULT '', "bank_account" character varying, "bank_name" character varying, "bank_branch" character varying, "tax_code" character varying, "profile_file" jsonb, "highest_degree" jsonb, "qr_code" jsonb, "training_approved" boolean NOT NULL DEFAULT false, "faculty_approved" boolean NOT NULL DEFAULT false, "academy_approved" boolean NOT NULL DEFAULT false, "notes" text, "subject_id" uuid, "academic_credential_id" uuid NOT NULL, "faculty_department_id" uuid NOT NULL, CONSTRAINT "UQ_09a10bef575f2cbcf37750abccc" UNIQUE ("code"), CONSTRAINT "PK_1f6c81b26b9ffac223c79f24a85" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_visiting_lecturers"."full_name" IS 'Họ và tên'; COMMENT ON COLUMN "tbl_visiting_lecturers"."code" IS 'Mã giảng viên mời duy nhất'; COMMENT ON COLUMN "tbl_visiting_lecturers"."gender" IS 'Giới tính'; COMMENT ON COLUMN "tbl_visiting_lecturers"."date_of_birth" IS 'Ngày sinh'; COMMENT ON COLUMN "tbl_visiting_lecturers"."phone" IS 'Số điện thoại'; COMMENT ON COLUMN "tbl_visiting_lecturers"."email" IS 'Địa chỉ email'; COMMENT ON COLUMN "tbl_visiting_lecturers"."work_place" IS 'Nơi công tác'; COMMENT ON COLUMN "tbl_visiting_lecturers"."citizen_id" IS 'Căn cước công dân'; COMMENT ON COLUMN "tbl_visiting_lecturers"."citizen_id_issue_date" IS 'Ngày cấp CCCD'; COMMENT ON COLUMN "tbl_visiting_lecturers"."citizen_id_issue_place" IS 'Nơi cấp CCCD'; COMMENT ON COLUMN "tbl_visiting_lecturers"."citizen_id_front" IS 'Tệp hình ảnh CCCD trước'; COMMENT ON COLUMN "tbl_visiting_lecturers"."citizen_id_back" IS 'Tệp hình ảnh CCCD sau'; COMMENT ON COLUMN "tbl_visiting_lecturers"."citizen_id_address" IS 'Địa chỉ trên CCCD'; COMMENT ON COLUMN "tbl_visiting_lecturers"."current_address" IS 'Địa chỉ hiện tại'; COMMENT ON COLUMN "tbl_visiting_lecturers"."are_teaching" IS 'Tình trạng giảng dạy'; COMMENT ON COLUMN "tbl_visiting_lecturers"."salary_coefficient" IS 'Hệ số lương'; COMMENT ON COLUMN "tbl_visiting_lecturers"."salary" IS 'Lương'; COMMENT ON COLUMN "tbl_visiting_lecturers"."position" IS 'Chức vụ'; COMMENT ON COLUMN "tbl_visiting_lecturers"."bank_account" IS 'Số tài khoản'; COMMENT ON COLUMN "tbl_visiting_lecturers"."bank_name" IS 'Tên ngân hàng'; COMMENT ON COLUMN "tbl_visiting_lecturers"."bank_branch" IS 'Chi nhánh'; COMMENT ON COLUMN "tbl_visiting_lecturers"."tax_code" IS 'Mã số thuế'; COMMENT ON COLUMN "tbl_visiting_lecturers"."profile_file" IS 'Tệp lí lịch cá nhân'; COMMENT ON COLUMN "tbl_visiting_lecturers"."highest_degree" IS 'Bằng cấp cao nhất'; COMMENT ON COLUMN "tbl_visiting_lecturers"."qr_code" IS 'Mã QR code chuyển khoản ngân hàng'; COMMENT ON COLUMN "tbl_visiting_lecturers"."training_approved" IS 'Đào tạo duyệt'; COMMENT ON COLUMN "tbl_visiting_lecturers"."faculty_approved" IS 'Khoa duyệt'; COMMENT ON COLUMN "tbl_visiting_lecturers"."academy_approved" IS 'Học viện duyệt'; COMMENT ON COLUMN "tbl_visiting_lecturers"."notes" IS 'Ghi chú'; COMMENT ON COLUMN "tbl_visiting_lecturers"."subject_id" IS 'Bộ môn (null nếu thuộc khoa)'; COMMENT ON COLUMN "tbl_visiting_lecturers"."academic_credential_id" IS 'Học hàm/học vị'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_buildings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "name" character varying NOT NULL, "description" text, CONSTRAINT "UQ_089aea517206a2b54cf5d31cd5f" UNIQUE ("name"), CONSTRAINT "PK_893dac131e4b856ba7867e791d8" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_buildings"."name" IS 'Tên tòa nhà'; COMMENT ON COLUMN "tbl_buildings"."description" IS 'Mô tả'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_classrooms" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "name" character varying NOT NULL, "type" character varying NOT NULL, "description" text, "building_id" uuid NOT NULL, CONSTRAINT "UQ_8bff11bc04b84637ff591eb66ee" UNIQUE ("name", "building_id"), CONSTRAINT "PK_62552b9d1d15ea3324821e27adc" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_classrooms"."name" IS 'Tên phòng học'; COMMENT ON COLUMN "tbl_classrooms"."type" IS 'Loại phòng học'; COMMENT ON COLUMN "tbl_classrooms"."description" IS 'Mô tả'; COMMENT ON COLUMN "tbl_classrooms"."building_id" IS 'ID tòa nhà'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_timeslots_day_of_week_enum" AS ENUM('2', '3', '4', '5', '6', '7', '1')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_timeslots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "end_date" date NOT NULL, "start_date" date NOT NULL, "day_of_week" "public"."tbl_timeslots_day_of_week_enum" NOT NULL, "time_slot" character varying NOT NULL, "classroom_id" uuid NOT NULL, "timetable_id" uuid NOT NULL, CONSTRAINT "PK_b679c967fb2fa318b5282ee933b" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_timeslots"."end_date" IS 'Ngày kết thúc'; COMMENT ON COLUMN "tbl_timeslots"."start_date" IS 'Ngày bắt đầu'; COMMENT ON COLUMN "tbl_timeslots"."day_of_week" IS 'Ngày trong tuần'; COMMENT ON COLUMN "tbl_timeslots"."time_slot" IS 'Tiết học'; COMMENT ON COLUMN "tbl_timeslots"."timetable_id" IS 'ID thời khóa biểu'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_timetables_semester_enum" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_timetables" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "class_name" character varying(500) NOT NULL, "semester" "public"."tbl_timetables_semester_enum" NOT NULL, "class_type" character varying NOT NULL, "student_count" integer NOT NULL DEFAULT '0', "theory_hours" integer NOT NULL DEFAULT '0', "crowd_class_coefficient" numeric(3,2) NOT NULL DEFAULT '1', "actual_hours" integer NOT NULL DEFAULT '0', "overtime_coefficient" numeric(3,2) NOT NULL DEFAULT '0', "standard_hours" numeric(6,2) NOT NULL DEFAULT '0', "start_date" date NOT NULL, "end_date" date NOT NULL, "lecturer_name" character varying(255), "is_standard" boolean NOT NULL DEFAULT false, "course_id" uuid NOT NULL, "academic_year_id" uuid NOT NULL, "faculty_department_id" uuid, CONSTRAINT "UQ_882065a876f5d6fe52edaf86415" UNIQUE ("class_name", "semester", "academic_year_id"), CONSTRAINT "PK_906423570a0a3f52fc56d127836" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_timetables"."class_name" IS 'Tên lớp học phần cụ thể (VD: Chuyên đề chuyên ngành chuyên sâu-1-25 (A1801))'; COMMENT ON COLUMN "tbl_timetables"."semester" IS 'Kỳ học'; COMMENT ON COLUMN "tbl_timetables"."class_type" IS 'Hình thức học (LT, TH, BT...)'; COMMENT ON COLUMN "tbl_timetables"."student_count" IS 'Số sinh viên đăng ký'; COMMENT ON COLUMN "tbl_timetables"."theory_hours" IS 'LL'; COMMENT ON COLUMN "tbl_timetables"."crowd_class_coefficient" IS 'Hệ số lớp đông'; COMMENT ON COLUMN "tbl_timetables"."actual_hours" IS 'LL thực'; COMMENT ON COLUMN "tbl_timetables"."overtime_coefficient" IS 'Hệ số ngoài giờ'; COMMENT ON COLUMN "tbl_timetables"."standard_hours" IS 'Số tiết quy chuẩn'; COMMENT ON COLUMN "tbl_timetables"."start_date" IS 'Ngày bắt đầu'; COMMENT ON COLUMN "tbl_timetables"."end_date" IS 'Ngày kết thúc'; COMMENT ON COLUMN "tbl_timetables"."lecturer_name" IS 'Tên giảng viên trên thời khóa biểu'; COMMENT ON COLUMN "tbl_timetables"."is_standard" IS 'Đã được thêm vào bảng quy chuẩn dự kiến'; COMMENT ON COLUMN "tbl_timetables"."course_id" IS 'ID học phần'; COMMENT ON COLUMN "tbl_timetables"."academic_year_id" IS 'ID năm học'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_standard_lecture_hours" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "lecture_hours" numeric NOT NULL, "excess_hours" numeric NOT NULL, "research_hours" numeric NOT NULL, CONSTRAINT "PK_c4e80f95a37586e0c0f781eb27e" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_standard_lecture_hours"."lecture_hours" IS 'Số tiết giảng dạy'; COMMENT ON COLUMN "tbl_standard_lecture_hours"."excess_hours" IS 'Số tiết vượt giờ'; COMMENT ON COLUMN "tbl_standard_lecture_hours"."research_hours" IS 'Số tiết NCKH'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_request_to_change_lecturer_info_in_standard" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "new_lecturer_name" character varying(255) NOT NULL, "old_lecturer_name" character varying(255) NOT NULL, "standard_id" uuid NOT NULL, "notes" text, "training_approved" boolean NOT NULL DEFAULT false, "faculty_approved" boolean NOT NULL DEFAULT false, "education_approved" boolean NOT NULL DEFAULT false, "is_published" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_9efef9b82a39b0a6662bc9a17ef" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."new_lecturer_name" IS 'Tên giảng viên mới'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."old_lecturer_name" IS 'Tên giảng viên cũ'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."standard_id" IS 'ID của quy chuẩn'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."notes" IS 'Ghi chú'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."training_approved" IS 'Đào tạo duyệt'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."faculty_approved" IS 'Khoa duyệt'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."education_approved" IS 'Bộ giáo dục duyệt'; COMMENT ON COLUMN "tbl_request_to_change_lecturer_info_in_standard"."is_published" IS 'Trạng thái ban hành'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "token" text NOT NULL, "user_id" uuid NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "is_revoked" boolean NOT NULL DEFAULT false, "ip_address" character varying, "user_agent" text, CONSTRAINT "UQ_502aaeb84e6d1c58ddec68105c1" UNIQUE ("token"), CONSTRAINT "PK_80ecf9d3d7a1af92c155d9e412b" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_refresh_tokens"."token" IS 'Refresh token hash'; COMMENT ON COLUMN "tbl_refresh_tokens"."user_id" IS 'ID của user'; COMMENT ON COLUMN "tbl_refresh_tokens"."expires_at" IS 'Thời gian hết hạn'; COMMENT ON COLUMN "tbl_refresh_tokens"."is_revoked" IS 'Token đã bị thu hồi chưa'; COMMENT ON COLUMN "tbl_refresh_tokens"."ip_address" IS 'IP address khi tạo token'; COMMENT ON COLUMN "tbl_refresh_tokens"."user_agent" IS 'User agent khi tạo token'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_lecture_invitation_money" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "money" numeric NOT NULL, "educational_system_id" uuid, "academic_credential_id" uuid NOT NULL, CONSTRAINT "UQ_877fa802d02e9eb796d09d92780" UNIQUE ("academic_credential_id", "educational_system_id"), CONSTRAINT "PK_ddf4e86933e5ce0aca3969fa45f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_audit_logs_action_enum" AS ENUM('CREATE', 'UPDATE', 'DELETE', 'SOFT_DELETE', 'RESTORE', 'LOGIN', 'LOGOUT', 'FAILED_LOGIN', 'PASSWORD_CHANGE', 'PERMISSION_CHANGE', 'EXPORT', 'IMPORT', 'VIEW', 'DOWNLOAD', 'UPLOAD', 'CUSTOM')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_audit_logs_status_enum" AS ENUM('SUCCESS', 'FAILED', 'PENDING', 'PARTIAL')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "version" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "created_by_id" uuid, "updated_by_id" uuid, "action" "public"."tbl_audit_logs_action_enum" NOT NULL, "entity_name" character varying(100) NOT NULL, "entity_id" character varying(50), "user_id" uuid, "ip_address" inet, "user_agent" text, "old_values" jsonb, "new_values" jsonb, "changed_fields" jsonb, "httpMethod" character varying(10), "endpoint" text, "request_params" jsonb, "request_body" jsonb, "response_status" integer, "response_time" integer, "status" "public"."tbl_audit_logs_status_enum" NOT NULL DEFAULT 'SUCCESS', "description" text, "error_message" text, "error_stack" text, "metadata" jsonb, CONSTRAINT "PK_6471f388a97fc27120ad4675bce" PRIMARY KEY ("id")); COMMENT ON COLUMN "tbl_audit_logs"."action" IS 'Loại hành động được thực hiện'; COMMENT ON COLUMN "tbl_audit_logs"."entity_name" IS 'Tên entity/table bị tác động'; COMMENT ON COLUMN "tbl_audit_logs"."entity_id" IS 'ID của record bị tác động'; COMMENT ON COLUMN "tbl_audit_logs"."user_id" IS 'ID của user thực hiện hành động'; COMMENT ON COLUMN "tbl_audit_logs"."ip_address" IS 'Địa chỉ IP của người thực hiện'; COMMENT ON COLUMN "tbl_audit_logs"."user_agent" IS 'User Agent string'; COMMENT ON COLUMN "tbl_audit_logs"."old_values" IS 'Giá trị cũ trước khi thay đổi'; COMMENT ON COLUMN "tbl_audit_logs"."new_values" IS 'Giá trị mới sau khi thay đổi'; COMMENT ON COLUMN "tbl_audit_logs"."changed_fields" IS 'Các trường bị thay đổi'; COMMENT ON COLUMN "tbl_audit_logs"."httpMethod" IS 'HTTP method (GET, POST, PUT, DELETE, etc.)'; COMMENT ON COLUMN "tbl_audit_logs"."endpoint" IS 'URL endpoint được gọi'; COMMENT ON COLUMN "tbl_audit_logs"."request_params" IS 'Request parameters'; COMMENT ON COLUMN "tbl_audit_logs"."request_body" IS 'Request body (đã được sanitize)'; COMMENT ON COLUMN "tbl_audit_logs"."response_status" IS 'HTTP status code'; COMMENT ON COLUMN "tbl_audit_logs"."response_time" IS 'Thời gian xử lý request (ms)'; COMMENT ON COLUMN "tbl_audit_logs"."status" IS 'Trạng thái của hành động'; COMMENT ON COLUMN "tbl_audit_logs"."description" IS 'Mô tả chi tiết về hành động'; COMMENT ON COLUMN "tbl_audit_logs"."error_message" IS 'Thông báo lỗi nếu có'; COMMENT ON COLUMN "tbl_audit_logs"."error_stack" IS 'Stack trace của lỗi'; COMMENT ON COLUMN "tbl_audit_logs"."metadata" IS 'Metadata bổ sung (browser, device, location, etc.)'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_role_permissions" ("tblRolesId" uuid NOT NULL, "tblPermissionsId" uuid NOT NULL, CONSTRAINT "PK_b66f3fec0d16e290a8fbc7c59e1" PRIMARY KEY ("tblRolesId", "tblPermissionsId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1de16fb938063cc91cd38e4455" ON "tbl_role_permissions" ("tblRolesId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bd81c5128fa25321202da22494" ON "tbl_role_permissions" ("tblPermissionsId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "tbl_user_roles" ("tblUsersId" uuid NOT NULL, "tblRolesId" uuid NOT NULL, CONSTRAINT "PK_4616571c550f0c7178e86ffa22a" PRIMARY KEY ("tblUsersId", "tblRolesId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_59fafae82c4f990f0814749114" ON "tbl_user_roles" ("tblUsersId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4dec238642e32e7aee91e4d2a2" ON "tbl_user_roles" ("tblRolesId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ADD CONSTRAINT "FK_aabd519aea3cf049331ee16251e" FOREIGN KEY ("visiting_lecturer_id") REFERENCES "tbl_visiting_lecturers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ADD CONSTRAINT "FK_953dd1b1f72ac2482282b0bd72e" FOREIGN KEY ("academic_year_id") REFERENCES "tbl_academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ADD CONSTRAINT "FK_e342b4bbd4fb15b89520ccfd9b8" FOREIGN KEY ("educational_system_id") REFERENCES "tbl_educational_systems"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_roles" ADD CONSTRAINT "FK_962fe1e7b851cf705492720c443" FOREIGN KEY ("scope_faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ADD CONSTRAINT "FK_cfb64169f5e2aafa80a1f4e38bd" FOREIGN KEY ("exemption_percentage_id") REFERENCES "tbl_exemption_percentage"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ADD CONSTRAINT "FK_ae54cce37d4707af3d7ac1a6921" FOREIGN KEY ("subject_id") REFERENCES "tbl_subjects"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ADD CONSTRAINT "FK_2387384fb8b61aaaa86c21802e4" FOREIGN KEY ("academic_credential_id") REFERENCES "tb_academic_credentials"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ADD CONSTRAINT "FK_076d1005b0e0c34f5a6c2031a7d" FOREIGN KEY ("faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ADD CONSTRAINT "FK_a427c26e89fed48f9c7c16ab93d" FOREIGN KEY ("created_by_id") REFERENCES "tbl_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ADD CONSTRAINT "FK_9848d3e2427f6c28e48048e6ca8" FOREIGN KEY ("updated_by_id") REFERENCES "tbl_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_subjects" ADD CONSTRAINT "FK_0e4bf363aaf06ecde033905f10d" FOREIGN KEY ("faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_subjects" ADD CONSTRAINT "FK_5ace5d8f6ff553cded796f4542a" FOREIGN KEY ("head_of_department_id") REFERENCES "tbl_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_courses" ADD CONSTRAINT "FK_87aa1918b34ea9c31bfc79cf0bd" FOREIGN KEY ("faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_courses" ADD CONSTRAINT "FK_f75fe392d9e2d38015ed697a558" FOREIGN KEY ("subject_id") REFERENCES "tbl_subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_d072eb8709ff56d873ef10e8948" FOREIGN KEY ("course_id") REFERENCES "tbl_courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_e71b7c1eccb9cba26d730527685" FOREIGN KEY ("first_visiting_lecturer_id") REFERENCES "tbl_visiting_lecturers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_f8435aa92bf5edaff95127a17c9" FOREIGN KEY ("second_visiting_lecturer_id") REFERENCES "tbl_visiting_lecturers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_9f066a1f7d4301324dcb3572421" FOREIGN KEY ("first_lecturer_id") REFERENCES "tbl_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_db37b06912cde2160cc71474f06" FOREIGN KEY ("second_lecturer_id") REFERENCES "tbl_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_b3aa9fa6de23a518e76e3a55d19" FOREIGN KEY ("educational_system_id") REFERENCES "tbl_educational_systems"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_3aa5a4b479e7ce8626013b933c6" FOREIGN KEY ("academic_year_id") REFERENCES "tbl_academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "FK_fb4e749965a1f644b8accdf78f5" FOREIGN KEY ("faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ADD CONSTRAINT "FK_97ae1e8ae1de6bd412fc5708133" FOREIGN KEY ("subject_id") REFERENCES "tbl_subjects"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ADD CONSTRAINT "FK_21082a3e060065649c027a3f45c" FOREIGN KEY ("academic_credential_id") REFERENCES "tb_academic_credentials"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ADD CONSTRAINT "FK_63796f564095d19542d7acd7e7a" FOREIGN KEY ("faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ADD CONSTRAINT "FK_0c21d4eeec3f31bfb0381a9a4cc" FOREIGN KEY ("created_by_id") REFERENCES "tbl_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ADD CONSTRAINT "FK_2451650f33ec01f66031b67f8f1" FOREIGN KEY ("updated_by_id") REFERENCES "tbl_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_classrooms" ADD CONSTRAINT "FK_3587a665c0256170b7a18cbc0a6" FOREIGN KEY ("building_id") REFERENCES "tbl_buildings"("id") ON DELETE NO ACTION ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timeslots" ADD CONSTRAINT "FK_9afe23cce9e18e45f76c04b03bb" FOREIGN KEY ("classroom_id") REFERENCES "tbl_classrooms"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timeslots" ADD CONSTRAINT "FK_9d82ecb7e9cb91d65d237c30f41" FOREIGN KEY ("timetable_id") REFERENCES "tbl_timetables"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ADD CONSTRAINT "FK_68a049ffb8fa2d8d621c7a40cb3" FOREIGN KEY ("course_id") REFERENCES "tbl_courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ADD CONSTRAINT "FK_d3e8cfbc098fce516b87d5102b0" FOREIGN KEY ("academic_year_id") REFERENCES "tbl_academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ADD CONSTRAINT "FK_2199b582c70d2a8cec96297aac6" FOREIGN KEY ("faculty_department_id") REFERENCES "tbl_faculty_departments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_request_to_change_lecturer_info_in_standard" ADD CONSTRAINT "FK_7f37caf39d94a16de7086209843" FOREIGN KEY ("standard_id") REFERENCES "tbl_standards"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_refresh_tokens" ADD CONSTRAINT "FK_cdc9043779337a9447b5f93f0cb" FOREIGN KEY ("user_id") REFERENCES "tbl_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_lecture_invitation_money" ADD CONSTRAINT "FK_a0dc9cd80970e06341be0e63ed4" FOREIGN KEY ("educational_system_id") REFERENCES "tbl_educational_systems"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_lecture_invitation_money" ADD CONSTRAINT "FK_ee9dc1d639695c90715feaeb036" FOREIGN KEY ("academic_credential_id") REFERENCES "tb_academic_credentials"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ADD CONSTRAINT "FK_14538a3d39a171b7a7e7025cb8b" FOREIGN KEY ("user_id") REFERENCES "tbl_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_role_permissions" ADD CONSTRAINT "FK_1de16fb938063cc91cd38e4455e" FOREIGN KEY ("tblRolesId") REFERENCES "tbl_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_role_permissions" ADD CONSTRAINT "FK_bd81c5128fa25321202da22494f" FOREIGN KEY ("tblPermissionsId") REFERENCES "tbl_permissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_user_roles" ADD CONSTRAINT "FK_59fafae82c4f990f0814749114d" FOREIGN KEY ("tblUsersId") REFERENCES "tbl_users"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_user_roles" ADD CONSTRAINT "FK_4dec238642e32e7aee91e4d2a26" FOREIGN KEY ("tblRolesId") REFERENCES "tbl_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tbl_user_roles" DROP CONSTRAINT "FK_4dec238642e32e7aee91e4d2a26"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_user_roles" DROP CONSTRAINT "FK_59fafae82c4f990f0814749114d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_role_permissions" DROP CONSTRAINT "FK_bd81c5128fa25321202da22494f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_role_permissions" DROP CONSTRAINT "FK_1de16fb938063cc91cd38e4455e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" DROP CONSTRAINT "FK_14538a3d39a171b7a7e7025cb8b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_lecture_invitation_money" DROP CONSTRAINT "FK_ee9dc1d639695c90715feaeb036"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_lecture_invitation_money" DROP CONSTRAINT "FK_a0dc9cd80970e06341be0e63ed4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_refresh_tokens" DROP CONSTRAINT "FK_cdc9043779337a9447b5f93f0cb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_request_to_change_lecturer_info_in_standard" DROP CONSTRAINT "FK_7f37caf39d94a16de7086209843"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" DROP CONSTRAINT "FK_2199b582c70d2a8cec96297aac6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" DROP CONSTRAINT "FK_d3e8cfbc098fce516b87d5102b0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" DROP CONSTRAINT "FK_68a049ffb8fa2d8d621c7a40cb3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timeslots" DROP CONSTRAINT "FK_9d82ecb7e9cb91d65d237c30f41"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timeslots" DROP CONSTRAINT "FK_9afe23cce9e18e45f76c04b03bb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_classrooms" DROP CONSTRAINT "FK_3587a665c0256170b7a18cbc0a6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" DROP CONSTRAINT "FK_2451650f33ec01f66031b67f8f1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" DROP CONSTRAINT "FK_0c21d4eeec3f31bfb0381a9a4cc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" DROP CONSTRAINT "FK_63796f564095d19542d7acd7e7a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" DROP CONSTRAINT "FK_21082a3e060065649c027a3f45c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" DROP CONSTRAINT "FK_97ae1e8ae1de6bd412fc5708133"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_fb4e749965a1f644b8accdf78f5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_3aa5a4b479e7ce8626013b933c6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_b3aa9fa6de23a518e76e3a55d19"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_db37b06912cde2160cc71474f06"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_9f066a1f7d4301324dcb3572421"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_f8435aa92bf5edaff95127a17c9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_e71b7c1eccb9cba26d730527685"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "FK_d072eb8709ff56d873ef10e8948"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_courses" DROP CONSTRAINT "FK_f75fe392d9e2d38015ed697a558"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_courses" DROP CONSTRAINT "FK_87aa1918b34ea9c31bfc79cf0bd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_subjects" DROP CONSTRAINT "FK_5ace5d8f6ff553cded796f4542a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_subjects" DROP CONSTRAINT "FK_0e4bf363aaf06ecde033905f10d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" DROP CONSTRAINT "FK_9848d3e2427f6c28e48048e6ca8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" DROP CONSTRAINT "FK_a427c26e89fed48f9c7c16ab93d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" DROP CONSTRAINT "FK_076d1005b0e0c34f5a6c2031a7d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" DROP CONSTRAINT "FK_2387384fb8b61aaaa86c21802e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" DROP CONSTRAINT "FK_ae54cce37d4707af3d7ac1a6921"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" DROP CONSTRAINT "FK_cfb64169f5e2aafa80a1f4e38bd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_roles" DROP CONSTRAINT "FK_962fe1e7b851cf705492720c443"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" DROP CONSTRAINT "FK_e342b4bbd4fb15b89520ccfd9b8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" DROP CONSTRAINT "FK_953dd1b1f72ac2482282b0bd72e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" DROP CONSTRAINT "FK_aabd519aea3cf049331ee16251e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_4dec238642e32e7aee91e4d2a2"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_59fafae82c4f990f0814749114"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_user_roles"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bd81c5128fa25321202da22494"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1de16fb938063cc91cd38e4455"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_role_permissions"`);
    await queryRunner.query(`DROP TABLE "tbl_audit_logs"`);
    await queryRunner.query(`DROP TYPE "public"."tbl_audit_logs_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."tbl_audit_logs_action_enum"`);
    await queryRunner.query(`DROP TABLE "tbl_lecture_invitation_money"`);
    await queryRunner.query(`DROP TABLE "tbl_refresh_tokens"`);
    await queryRunner.query(
      `DROP TABLE "tbl_request_to_change_lecturer_info_in_standard"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_standard_lecture_hours"`);
    await queryRunner.query(`DROP TABLE "tbl_timetables"`);
    await queryRunner.query(
      `DROP TYPE "public"."tbl_timetables_semester_enum"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_timeslots"`);
    await queryRunner.query(
      `DROP TYPE "public"."tbl_timeslots_day_of_week_enum"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_classrooms"`);
    await queryRunner.query(`DROP TABLE "tbl_buildings"`);
    await queryRunner.query(`DROP TABLE "tbl_visiting_lecturers"`);
    await queryRunner.query(
      `DROP TYPE "public"."tbl_visiting_lecturers_gender_enum"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_standards"`);
    await queryRunner.query(`DROP TYPE "public"."tbl_standards_semester_enum"`);
    await queryRunner.query(`DROP TABLE "tbl_courses"`);
    await queryRunner.query(`DROP TYPE "public"."tbl_courses_semester_enum"`);
    await queryRunner.query(`DROP TABLE "tbl_subjects"`);
    await queryRunner.query(`DROP TABLE "tbl_users"`);
    await queryRunner.query(`DROP TYPE "public"."tbl_users_gender_enum"`);
    await queryRunner.query(`DROP TABLE "tbl_roles"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5af21a2639df2a7c9f5c8c16d9"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_permissions"`);
    await queryRunner.query(`DROP TYPE "public"."tbl_permissions_method_enum"`);
    await queryRunner.query(`DROP TABLE "tbl_exemption_percentage"`);
    await queryRunner.query(`DROP TABLE "tbl_faculty_departments"`);
    await queryRunner.query(`DROP TABLE "tbl_contract_numbers"`);
    await queryRunner.query(
      `DROP TYPE "public"."tbl_contract_numbers_semester_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b697423323d825ce75e1e97286"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_educational_systems"`);
    await queryRunner.query(
      `DROP TYPE "public"."tbl_educational_systems_tuitions_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_educational_systems_education_levels_enum"`,
    );
    await queryRunner.query(`DROP TABLE "tbl_academic_years"`);
    await queryRunner.query(`DROP TABLE "tb_academic_credentials"`);
  }
}
