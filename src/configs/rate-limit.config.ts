export interface RateLimitRule {
  pattern: RegExp;
  capacity: number;
  refillRate: number;
}

export const RateLimitTiers = {
  DEFAULT: { capacity: 100, refillRate: 10 }, // CRUD thông thường
  EXPENSIVE: { capacity: 5, refillRate: 0.5 }, // Backup DB, Export/Import Excel (5 reqs burst, 2s nạp 1 token)
  UPLOAD: { capacity: 10, refillRate: 1 }, // Upload/Download file MinIO
  MODERATE: { capacity: 30, refillRate: 5 }, // Thống kê, Báo cáo, Thời khóa biểu
  AUTH: { capacity: 10, refillRate: 1 }, // Đăng nhập, Đổi mật khẩu
};

export const rateLimitConfig = {
  default: RateLimitTiers.DEFAULT,

  rules: [
    // 1. Ngoại lệ: Lấy thông tin tài khoản hiện tại cho frontend
    {
      pattern: /^\/api\/v1\/auth\/me$/,
      ...RateLimitTiers.DEFAULT,
    },

    // 2. Chống Brute-force đăng nhập
    {
      pattern: /^\/api\/v1\/auth\//,
      ...RateLimitTiers.AUTH,
    },

    // 3. Xử lý tác vụ nặng: Xuất/Nhập Excel, Sao lưu hệ thống (Backup)
    {
      pattern: /^\/api\/v1\/(backup|excel)\//,
      ...RateLimitTiers.EXPENSIVE,
    },

    // 4. File uploads/downloads (MinIO storage)
    {
      pattern: /^\/api\/v1\/files\//,
      ...RateLimitTiers.UPLOAD,
    },

    // 5. Thống kê dữ liệu & Thời khóa biểu (truy vấn DB phức tạp)
    {
      pattern: /^\/api\/v1\/(statistics|timetables)\//,
      ...RateLimitTiers.MODERATE,
    },

    // Tất cả các CRUD khác tự động rơi vào DEFAULT tier (100 reqs, 10 req/s)
  ] as RateLimitRule[],
};
