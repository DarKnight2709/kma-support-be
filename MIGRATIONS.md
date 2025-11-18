# Hướng dẫn sử dụng TypeORM Migrations

## Giới thiệu

TypeORM Migrations giúp bạn quản lý các thay đổi database một cách có tổ chức và có thể theo dõi được.

## Cấu hình

Dự án đã được cấu hình với:

- **Development**: `synchronize: true` - Tự động đồng bộ schema (KHÔNG nên dùng migrations)
- **Production**: `synchronize: false`, `migrationsRun: true` - Tự động chạy migrations khi start app

## Các lệnh Migration

### 1. Tạo migration mới (rỗng)

```bash
npm run migration:create src/database/migrations/TenMigration
```

Ví dụ:

```bash
npm run migration:create src/database/migrations/AddUserTable
```

Lệnh này tạo một file migration rỗng mà bạn phải tự viết code.

### 2. Generate migration từ thay đổi entities (KHUYẾN NGHỊ)

```bash
npm run migration:generate src/database/migrations/TenMigration
```

Ví dụ:

```bash
npm run migration:generate src/database/migrations/AddEmailColumnToUser
```

**Lưu ý quan trọng:**

- Lệnh này tự động so sánh entities hiện tại với database và tạo migration code
- Chỉ chạy lệnh này khi bạn đã thay đổi entities (thêm/sửa/xóa field, table, v.v.)
- TypeORM sẽ tự động generate code `up()` và `down()` cho bạn

### 3. Chạy migrations

```bash
npm run migration:run
```

Lệnh này sẽ chạy tất cả các migrations chưa được thực thi.

### 4. Hoàn tác migration gần nhất

```bash
npm run migration:revert
```

Lệnh này sẽ rollback migration được thực thi gần nhất.

### 5. Xem trạng thái migrations

```bash
npm run migration:show
```

Lệnh này hiển thị:

- Các migrations đã chạy
- Các migrations chưa chạy

## Quy trình làm việc

### Trong môi trường Development

1. **Thay đổi entity** (ví dụ: thêm column mới)

   ```typescript
   // user.entity.ts
   @Column({ nullable: true })
   phoneNumber: string;
   ```

2. **Generate migration từ thay đổi**

   ```bash
   npm run migration:generate src/database/migrations/AddPhoneNumberToUser
   ```

3. **Kiểm tra file migration được tạo**

   Xem file trong `src/database/migrations/` để đảm bảo code đúng

4. **Chạy migration (nếu cần test)**

   ```bash
   npm run migration:run
   ```

5. **Commit code và migration vào git**

   ```bash
   git add src/database/entities/user.entity.ts
   git add src/database/migrations/[timestamp]-AddPhoneNumberToUser.ts
   git commit -m "feat: add phone number to user"
   ```

### Trong môi trường Production

Migrations sẽ **tự động chạy** khi bạn start ứng dụng nhờ cấu hình `migrationsRun: true`.

Nếu bạn muốn chạy migrations thủ công trước khi start app:

```bash
npm run migration:run
npm run start:prod
```

## Cấu trúc file Migration

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPhoneNumberToUser1234567890 implements MigrationInterface {
  name = 'AddPhoneNumberToUser1234567890';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Code để thực hiện migration (thêm column, table, etc.)
    await queryRunner.query(`
            ALTER TABLE "user" 
            ADD "phoneNumber" character varying
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Code để rollback migration
    await queryRunner.query(`
            ALTER TABLE "user" 
            DROP COLUMN "phoneNumber"
        `);
  }
}
```

## Best Practices

### 1. Luôn generate migration thay vì tạo thủ công

✅ **ĐÚNG:**

```bash
npm run migration:generate src/database/migrations/AddEmailColumn
```

❌ **SAI:**

```bash
npm run migration:create src/database/migrations/AddEmailColumn
# Sau đó phải tự viết SQL
```

### 2. Đặt tên migration rõ ràng

✅ **ĐÚNG:**

- `AddEmailColumnToUser`
- `CreateProductTable`
- `RemoveDeprecatedFieldFromOrder`

❌ **SAI:**

- `Update`
- `Changes`
- `Fix`

### 3. Test migration trước khi deploy

```bash
# Chạy migration
npm run migration:run

# Test app
npm run start:dev

# Nếu có lỗi, rollback
npm run migration:revert
```

### 4. Backup database trước khi chạy migration trên production

```bash
# Backup database
pg_dump -h localhost -U username -d database_name > backup.sql

# Chạy migration
npm run migration:run
```

### 5. Không sửa migration đã commit

- Khi migration đã được commit và chạy trên production, **KHÔNG BAO GIỜ** sửa file migration đó
- Thay vào đó, tạo migration mới để sửa lỗi

### 6. Review migration code trước khi chạy

- Luôn mở và đọc file migration TypeORM generate
- Đảm bảo code SQL đúng với ý định của bạn
- Kiểm tra cả hàm `up()` và `down()`

## Xử lý sự cố

### Migration không được tạo

**Nguyên nhân:** Không có thay đổi nào giữa entities và database

**Giải pháp:**

1. Đảm bảo bạn đã thay đổi entity
2. Đảm bảo database đang chạy và kết nối được
3. Kiểm tra file `.env` có đúng thông tin database

### Migration bị lỗi khi chạy

**Giải pháp:**

1. Kiểm tra log lỗi
2. Rollback migration: `npm run migration:revert`
3. Sửa code migration
4. Chạy lại: `npm run migration:run`

### Muốn xóa tất cả migrations và bắt đầu lại

**Cảnh báo:** Chỉ làm trong development!

```sql
-- Xóa bảng migrations
DROP TABLE "migrations";

-- Xóa tất cả data (nếu cần)
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
```

Sau đó tạo migration mới từ đầu:

```bash
npm run migration:generate src/database/migrations/InitialSchema
```

## Ví dụ thực tế

### Thêm column mới

```typescript
// 1. Thay đổi entity
@Entity()
export class User {
  @Column({ nullable: true })
  avatarUrl: string;
}

// 2. Generate migration
// npm run migration:generate src/database/migrations/AddAvatarUrlToUser

// 3. Migration tự động tạo:
export class AddAvatarUrlToUser1234567890 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "user" 
            ADD "avatarUrl" character varying
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "user" 
            DROP COLUMN "avatarUrl"
        `);
  }
}
```

### Tạo bảng mới

```typescript
// 1. Tạo entity mới
@Entity()
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column('decimal')
  price: number;
}

// 2. Generate migration
// npm run migration:generate src/database/migrations/CreateProductTable

// 3. Migration tự động tạo code CREATE TABLE
```

## Tổng kết

- **Development**: Dùng `synchronize: true`, không cần chạy migrations
- **Production**: Dùng migrations, tắt `synchronize`
- Luôn dùng `migration:generate` thay vì `migration:create`
- Test kỹ trước khi deploy
- Backup database trước khi chạy migration trên production
