type PermissionValue = string & { readonly __brand: 'PermissionValue' };
type PermissionDescription = string & { readonly __brand: 'PermissionDescription' };

type Permission = {
  readonly value: PermissionValue;
  readonly description: PermissionDescription;
};

const p = (value: string, description: string): Permission => ({
  value: value as PermissionValue,
  description: description as PermissionDescription,
});

const PERMISSIONS_DEF = {
  ACADEMIC_CREDENTIAL: {
    LIST: p('academic-credential:list', 'Xem danh sách học hàm/học vị'),
    CREATE: p('academic-credential:create', 'Tạo học hàm/học vị mới'),
    UPDATE: p('academic-credential:update', 'Cập nhật học hàm/học vị'),
    DELETE: p('academic-credential:delete', 'Xóa học hàm/học vị'),
  },
  ACADEMIC_YEAR: {
    LIST: p('academic-year:list', 'Xem danh sách năm học'),
    CREATE: p('academic-year:create', 'Tạo năm học mới'),
    UPDATE: p('academic-year:update', 'Cập nhật năm học'),
    DELETE: p('academic-year:delete', 'Xóa năm học'),
  },
  ACCOUNT: {
    LIST: p('account:list', 'Xem danh sách tài khoản'),
    UPDATE: p('account:update', 'Cập nhật tài khoản'),
  },
  BUILDING: {
    LIST: p('building:list', 'Xem danh sách tòa nhà'),
    CREATE: p('building:create', 'Tạo tòa nhà mới'),
    UPDATE: p('building:update', 'Cập nhật tòa nhà'),
    DELETE: p('building:delete', 'Xóa tòa nhà'),
  },
  CLASSROOM: {
    LIST: p('classroom:list', 'Xem danh sách phòng học'),
    CREATE: p('classroom:create', 'Tạo phòng học mới'),
    UPDATE: p('classroom:update', 'Cập nhật phòng học'),
    DELETE: p('classroom:delete', 'Xóa phòng học'),
    AVAILABILITY: p('classroom:availability', 'Kiểm tra tình trạng phòng học của tòa nhà theo ngày và ca học'),
  },
  CONTRACT_FORM: {
    LIST: p('contract-form:list', 'Xem danh sách hợp đồng mẫu'),
    UPLOAD: p('contract-form:upload', 'Upload hợp đồng mẫu'),
  },
  STANDARD_CONTRACT: {
    EXPECTED_LIST: p('standard-contract:expected-list', 'Xem danh sách hợp đồng quy chuẩn dự kiến'),
    TO_APPROVE_LIST: p('standard-contract:to-approve-list', 'Xem danh sách hợp đồng quy chuẩn cần phê duyệt'),
    BATCH_APPROVE: p('standard-contract:batch-approve', 'Duyệt hàng loạt hợp đồng quy chuẩn'),
    PREVIEW_CONTRACT_NUMBERS: p('standard-contract:preview-contract-numbers', 'Xem trước số hợp đồng và số thanh lý'),
    CREATE_CONTRACT_NUMBERS: p('standard-contract:create-contract-numbers', 'Tạo số hợp đồng và số thanh lý'),
    PREVIEW_CONTRACT: p('standard-contract:preview-contract', 'Xem trước hợp đồng quy chuẩn'),
    EXPORT_CONTRACTS: p('standard-contract:export-contracts', 'Xuất hợp đồng quy chuẩn'),
    EXPORT_APPENDIX: p('standard-contract:export-appendix', 'Xuất phụ lục hợp đồng quy chuẩn'),
    EXPORT_SUPPORTING_APPENDIX: p(
      'standard-contract:export-supporting-appendix',
      'Xuất phụ lục minh chứng hợp đồng quy chuẩn',
    ),
    SAVE_CONTRACTS: p('standard-contract:save-contract', 'Lưu hợp đồng mời giảng'),
    VISITING_LECTURER_CLASS_STATISTICS: p(
      'standard-contract:visiting-lecturer-class-statistics',
      'Thống kê lớp mời theo giảng viên mời trong hợp đồng quy chuẩn',
    ),
    CONVERT_STANDARD_TO_CONTRACT: p(
      'project-contract:convert-standard-to-contract',
      'Chuyển đổi tiêu chuẩn thành hợp đồng',
    ),
  },
  STATISTICS: {
    VISITING_LECTURER: p('statistics:visiting-lecturer', 'Xem thống kê tổng hợp giảng viên mời theo hợp đồng'),
  },
  PROJECT_CONTRACT: {
    EXPECTED_LIST: p('project-contract:expected-list', 'Xem danh sách hợp đồng đồ án dự kiến'),
    TO_APPROVE_LIST: p('project-contract:to-approve-list', 'Xem danh sách hợp đồng đồ án cần phê duyệt'),
    BATCH_APPROVE: p('project-contract:batch-approve', 'Duyệt hàng loạt hợp đồng đồ án'),
    PREVIEW_CONTRACT_NUMBERS: p('project-contract:preview-contract-numbers', 'Xem trước số hợp đồng và số thanh lý'),
    CREATE_CONTRACT_NUMBERS: p('project-contract:create-contract-numbers', 'Tạo số hợp đồng và số thanh lý'),
    PREVIEW_CONTRACT: p('project-contract:preview-contract', 'Xem trước hợp đồng đồ án'),
    EXPORT_CONTRACTS: p('project-contract:export-contracts', 'Xuất hợp đồng đồ án'),
    EXPORT_APPENDIX: p('project-contract:export-appendix', 'Xuất phụ lục hợp đồng đồ án'),
    EXPORT_SUPPORTING_APPENDIX: p(
      'project-contract:export-supporting-appendix',
      'Xuất phụ lục minh chứng hợp đồng đồ án',
    ),
    SAVE_CONTRACTS: p('project-contract:save-contract', 'Lưu hợp đồng đồ án'),
    VISITING_LECTURER_PROJECT_STATISTICS: p(
      'project-contract:visiting-lecturer-project-statistics',
      'Thống kê đồ án mời theo giảng viên mời trong hợp đồng đồ án',
    ),
    CONVERT_PROJECT_TO_CONTRACT: p('project-contract:convert-project-to-contract', 'Chuyển đổi đồ án thành hợp đồng'),
  },
  COURSE: {
    LIST: p('course:list', 'Xem danh sách học phần'),
    CREATE: p('course:create', 'Tạo học phần mới'),
    UPDATE: p('course:update', 'Cập nhật học phần'),
    DELETE: p('course:delete', 'Xóa học phần'),
  },
  EDUCATIONAL_SYSTEM: {
    LIST: p('educational-system:list', 'Xem danh sách hệ đào tạo'),
    CREATE: p('educational-system:create', 'Tạo hệ đào tạo mới'),
    UPDATE: p('educational-system:update', 'Cập nhật hệ đào tạo'),
    DELETE: p('educational-system:delete', 'Xóa hệ đào tạo'),
  },
  EXEMPTION_PERCENTAGE: {
    LIST: p('exemption-percentage:list', 'Xem danh sách phần trăm miễn giảm'),
    CREATE: p('exemption-percentage:create', 'Tạo phần trăm miễn giảm mới'),
    UPDATE: p('exemption-percentage:update', 'Cập nhật phần trăm miễn giảm'),
    DELETE: p('exemption-percentage:delete', 'Xóa phần trăm miễn giảm'),
  },
  FACULTY_DEPARTMENT: {
    LIST: p('faculty-department:list', 'Xem danh sách khoa/phòng ban'),
    CREATE: p('faculty-department:create', 'Tạo khoa/phòng ban mới'),
    UPDATE: p('faculty-department:update', 'Cập nhật khoa/phòng ban'),
    DELETE: p('faculty-department:delete', 'Xóa khoa/phòng ban'),
  },
  LECTURE_INVITATION_MONEY: {
    LIST: p('lecture-invitation-money:list', 'Xem danh sách tiền mời giảng'),
    CREATE: p('lecture-invitation-money:create', 'Tạo tiền mời giảng mới'),
    UPDATE: p('lecture-invitation-money:update', 'Cập nhật tiền mời giảng'),
    DELETE: p('lecture-invitation-money:delete', 'Xóa tiền mời giảng'),
  },
  PROFESSIONAL_RANK: {
    LIST: p('professional-rank:list', 'Xem danh sách hạng chứ danh nghề nghiệp'),
    CREATE: p('professional-rank:create', 'Tạo hạng chứ danh nghề nghiệp mới'),
    UPDATE: p('professional-rank:update', 'Cập nhật hạng chứ danh nghề nghiệp'),
    DELETE: p('professional-rank:delete', 'Xóa hạng chứ danh nghề nghiệp'),
  },
  PROJECT: {
    LIST: p('project:list', 'Xem danh sách đồ án'),
    INFO_LECTURERS: p('project:info-lecturers', 'Xem thông tin giảng viên hướng dẫn đồ án'),
    UPLOAD_WORD: p('project:upload-word', 'Upload danh sách đồ án từ file Word'),
    PUBLISH: p('project:publish', 'Ban hành đồ án dự kiến thành chính thức'),
    UPDATE_BY_FILTER: p('project:update-by-filter', 'Cập nhật hàng loạt đồ án theo filter'),
    UPDATE: p('project:update', 'Cập nhật đồ án dự kiến'),
    UPDATE_OFFICIAL: p('project:update-official', 'Cập nhật đồ án chính thức'),
    UPDATE_NOTES: p('project:update-notes', 'Cập nhật ghi chú cho đồ án'),
    DELETE: p('project:delete', 'Xóa đồ án dự kiến'),
    BATCH_FACULTY_APPROVE: p('project:batch-faculty-approve', 'Duyệt hàng loạt đồ án của khoa'),
    BATCH_TRAINING_APPROVE: p('project:batch-training-approve', 'Duyệt hàng loạt đồ án của đào tạo'),
    STATISTICS_BY_INSTRUCTOR: p('project:statistics-by-instructor', 'Thống kê đồ án theo giảng viên hướng dẫn'),
  },
  PROJECT_BATCH: {
    LIST: p('project-batch:list', 'Xem danh sách đợt đồ án'),
    CREATE: p('project-batch:create', 'Tạo đợt đồ án mới'),
    UPDATE: p('project-batch:update', 'Cập nhật đợt đồ án'),
    DELETE: p('project-batch:delete', 'Xóa đợt đồ án'),
  },
  PROJECT_LECTURER_HOURS: {
    LIST: p('project-lecturer-hours:list', 'Xem danh sách cấu hình giờ giảng viên đồ án'),
    CREATE: p('project-lecturer-hours:create', 'Tạo cấu hình giờ giảng viên đồ án mới'),
    UPDATE: p('project-lecturer-hours:update', 'Cập nhật cấu hình giờ giảng viên đồ án'),
    DELETE: p('project-lecturer-hours:delete', 'Xóa cấu hình giờ giảng viên đồ án'),
  },
  REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT: {
    LIST: p(
      'request-to-change-lecturer-info-in-project:list',
      'Xem danh sách yêu cầu thay đổi thông tin giảng viên đồ án',
    ),
    CREATE: p(
      'request-to-change-lecturer-info-in-project:create',
      'Tạo yêu cầu thay đổi thông tin giảng viên đồ án mới',
    ),
    DELETE: p('request-to-change-lecturer-info-in-project:delete', 'Xóa yêu cầu thay đổi thông tin giảng viên đồ án'),
    UPDATE_NOTES: p(
      'request-to-change-lecturer-info-in-project:update-notes',
      'Cập nhật ghi chú yêu cầu thay đổi thông tin giảng viên đồ án',
    ),
    BATCH_FACULTY_APPROVE: p(
      'request-to-change-lecturer-info-in-project:batch-faculty-approve',
      'Duyệt hàng loạt yêu cầu thay đổi thông tin giảng viên đồ án của khoa',
    ),
    BATCH_TRAINING_APPROVE: p(
      'request-to-change-lecturer-info-in-project:batch-training-approve',
      'Duyệt hàng loạt yêu cầu thay đổi thông tin giảng viên đồ án của đào tạo',
    ),
    BATCH_OFFICE_APPROVE: p(
      'request-to-change-lecturer-info-in-project:batch-office-approve',
      'Duyệt hàng loạt yêu cầu thay đổi thông tin giảng viên đồ án của văn phòng',
    ),
    PUBLISH: p(
      'request-to-change-lecturer-info-in-project:publish',
      'Ban hành tất cả yêu cầu thay đổi thông tin giảng viên đã được văn phòng duyệt',
    ),
  },
  REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD: {
    LIST: p(
      'request-to-change-lecturer-info-in-standard:list',
      'Xem danh sách yêu cầu thay đổi thông tin giảng viên trong quy chuẩn',
    ),
    CREATE: p(
      'request-to-change-lecturer-info-in-standard:create',
      'Tạo yêu cầu thay đổi thông tin giảng viên trong quy chuẩn mới',
    ),
    UPDATE: p(
      'request-to-change-lecturer-info-in-standard:update',
      'Cập nhật yêu cầu thay đổi thông tin giảng viên trong quy chuẩn mới',
    ),
    DELETE: p(
      'request-to-change-lecturer-info-in-standard:delete',
      'Xóa yêu cầu thay đổi thông tin giảng viên trong quy chuẩn',
    ),
    UPDATE_NOTES: p(
      'request-to-change-lecturer-info-in-standard:update-notes',
      'Cập nhật ghi chú yêu cầu thay đổi thông tin giảng viên trong quy chuẩn',
    ),
    BATCH_FACULTY_APPROVE: p(
      'request-to-change-lecturer-info-in-standard:batch-faculty-approve',
      'Duyệt hàng loạt yêu cầu thay đổi thông tin giảng viên trong quy chuẩn của khoa',
    ),
    BATCH_TRAINING_APPROVE: p(
      'request-to-change-lecturer-info-in-standard:batch-training-approve',
      'Duyệt hàng loạt yêu cầu thay đổi thông tin giảng viên trong quy chuẩn của đào tạo',
    ),
    BATCH_OFFICE_APPROVE: p(
      'request-to-change-lecturer-info-in-standard:batch-office-approve',
      'Duyệt hàng loạt yêu cầu thay đổi thông tin giảng viên trong quy chuẩn của văn phòng',
    ),
    PUBLISH: p(
      'request-to-change-lecturer-info-in-standard:publish',
      'Ban hành tất cả yêu cầu thay đổi thông tin giảng viên trong quy chuẩn đã được văn phòng duyệt',
    ),
  },
  ROLE: {
    LIST: p('role:list', 'Xem danh sách vai trò'),
    DETAIL: p('role:detail', 'Xem chi tiết vai trò'),
    CREATE: p('role:create', 'Tạo vai trò mới'),
    UPDATE: p('role:update', 'Cập nhật vai trò'),
    DELETE: p('role:delete', 'Xóa vai trò'),
  },
  SCIENTIFIC_RESEARCH_TYPE: {
    LIST: p('scientific-research-type:list', 'Xem danh sách loại nghiên cứu khoa học'),
    CREATE: p('scientific-research-type:create', 'Tạo loại nghiên cứu khoa học mới'),
    UPDATE: p('scientific-research-type:update', 'Cập nhật loại nghiên cứu khoa học'),
    DELETE: p('scientific-research-type:delete', 'Xóa loại nghiên cứu khoa học'),
  },
  SCIENTIFIC_RESEARCH: {
    LIST: p('scientific-research:list', 'Xem danh sách nghiên cứu khoa học'),
    CREATE: p('scientific-research:create', 'Tạo nghiên cứu khoa học mới'),
    UPDATE: p('scientific-research:update', 'Cập nhật nghiên cứu khoa học'),
    DELETE: p('scientific-research:delete', 'Xóa nghiên cứu khoa học'),
    UPDATE_NOTES: p('scientific-research:update-notes', 'Cập nhật ghi chú nghiên cứu khoa học'),
    STATS: p('scientific-research:stats', 'Thống kê nghiên cứu khoa học'),
    BATCH_FACULTY_APPROVE: p(
      'scientific-research:batch-faculty-approve',
      'Duyệt hàng loạt nghiên cứu khoa học của khoa',
    ),
    BATCH_TRAINING_APPROVE: p(
      'scientific-research:batch-training-approve',
      'Duyệt hàng loạt nghiên cứu khoa học của đào tạo',
    ),
    BATCH_ACADEMY_APPROVE: p(
      'scientific-research:batch-academy-approve',
      'Duyệt hàng loạt nghiên cứu khoa học của học viện',
    ),
  },
  SEMESTER: {
    LIST: p('semester:list', 'Xem danh sách kì học'),
    CREATE: p('semester:create', 'Tạo kì học mới'),
    UPDATE: p('semester:update', 'Cập nhật kì học'),
    DELETE: p('semester:delete', 'Xóa kì học'),
  },
  SETTINGS: {
    STANDARD_LECTURE_HOURS: p('settings:standard-lecture-hours', 'Xem thông tin cấu hình số tiết định mức'),
    UPDATE_STANDARD_LECTURE_HOURS: p('settings:update-standard-lecture-hours', 'Cập nhật cấu hình số tiết định mức'),
    CROWDED_CLASS_COEFFICIENT: p('settings:crowded-class-coefficient', 'Xem thông tin cấu hình hệ số lớp đông'),
    UPDATE_CROWDED_CLASS_COEFFICIENT: p(
      'settings:update-crowded-class-coefficient',
      'Cập nhật cấu hình hệ số lớp đông',
    ),
    OVERTIME_COEFFICIENT: p('settings:overtime-coefficient', 'Xem thông tin cấu hình hệ số ngoài giờ giảng dạy'),
    UPDATE_OVERTIME_COEFFICIENT: p(
      'settings:update-overtime-coefficient',
      'Cập nhật cấu hình hệ số ngoài giờ giảng dạy',
    ),
    DEFAULT_SETTING: p('settings:default-setting', 'Xem thông tin cấu hình mặc định'),
    UPDATE_DEFAULT_SETTING: p('settings:update-default-setting', 'Cập nhật cấu hình mặc định'),
    STANDARD_HOURS_RATIO: p('settings:standard-hours-ratio', 'Xem thông tin cấu hình tỷ lệ giờ chuẩn'),
    UPDATE_STANDARD_HOURS_RATIO: p('settings:update-standard-hours-ratio', 'Cập nhật cấu hình tỷ lệ giờ chuẩn'),
    TAX_SETTING: p('settings:tax-setting', 'Xem thông tin cấu hình thuế'),
    UPDATE_TAX_SETTING: p('settings:update-tax-setting', 'Cập nhật cấu hình thuế'),
    GET_ALL_SETTINGS: p('settings:get-all-settings', 'Xem danh sách tất cả cấu hình'),
    GET_ONLY_OFFICE_CONFIG: p('settings:get-only-office-config', 'Xem thông tin cấu hình OnlyOffice'),
    GET_SETTING_BY_KEY: p('settings:get-setting-by-key', 'Xem thông tin cấu hình theo key'),
  },
  STANDARD: {
    LIST: p('standard:list', 'Xem danh sách quy chuẩn'),
    INFO_LECTURERS: p('standard:info-lecturers', 'Xem thông tin giảng viên theo lớp'),
    BATCH_DELETE: p('standard:batch-delete', 'Xóa hàng loạt quy chuẩn'),
    BATCH_UPDATE_EXPECTED: p('standard:batch-update-expected', 'Cập nhật hàng loạt quy chuẩn dự kiến'),
    UPLOAD_WORD: p('standard:upload-word', 'Upload quy chuẩn từ file Word'),
    PUBLISH: p('standard:publish', 'Ban hành quy chuẩn dự kiến thành chính thức'),
    UPDATE: p('standard:update', 'Cập nhật thông tin quy chuẩn dự kiến'),
    UPDATE_OFFICIAL: p('standard:update-official', 'Cập nhật thông tin quy chuẩn chính thức'),
    UPDATE_NOTES: p('standard:update-notes', 'Cập nhật ghi chú cho quy chuẩn'),
    DETAIL: p('standard:detail', 'Xem thông tin quy chuẩn theo ID'),
    BATCH_FACULTY_APPROVE: p('standard:batch-faculty-approve', 'Duyệt hàng loạt quy chuẩn dự kiến của khoa'),
    BATCH_TRAINING_APPROVE: p('standard:batch-training-approve', 'Duyệt hàng loạt quy chuẩn dự kiến của đào tạo'),
    DELETE: p('standard:delete', 'Xóa quy chuẩn dự kiến'),
  },
  SUBJECT: {
    LIST: p('subject:list', 'Xem danh sách bộ môn'),
    CREATE: p('subject:create', 'Tạo bộ môn mới'),
    UPDATE: p('subject:update', 'Cập nhật bộ môn'),
    DELETE: p('subject:delete', 'Xóa bộ môn'),
  },
  TIMESLOT: {
    LIST: p('timeslot:list', 'Xem danh sách ca học'),
  },
  TIMETABLE: {
    LIST: p('timetable:list', 'Xem danh sách thời khóa biểu'),
    CREATE: p('timetable:create', 'Tạo bản ghi thời khóa biểu'),
    UPLOAD_EXCEL: p('timetable:upload-excel', 'Upload thời khóa biểu từ file Excel'),
    BATCH_DELETE: p('timetable:delete-by-filters', 'Xóa thời khóa biểu theo các filter'),
    ADD_TO_STANDARD: p('timetable:add-to-standard', 'Thêm các bản ghi thời khóa biểu vào bảng quy chuẩn dự kiến'),
    DETAIL: p('timetable:detail', 'Xem thông tin lớp học phần trong thời khóa biểu theo ID của lớp học phần'),
    UPDATE: p('timetable:update', 'Cập nhật lớp học phần trong thời khóa biểu'),
    UPDATE_NOTES: p('timetable:update-notes', 'Cập nhật ghi chú cho lớp học phần trong thời khóa biểu'),
    BATCH_UPDATE: p('timetable:batch-update', 'Cập nhật hàng loạt thời khóa biểu'),
    DELETE: p('timetable:delete', 'Xóa lớp học phần trong thời khóa biểu'),
  },
  EXTRA: {
    CREATE: p('extra:create', 'Tạo bản ghi ngoài quy chuẩn'),
    LIST: p('extra:list', 'Xem danh sách ngoài quy chuẩn'),
    BATCH_DELETE: p('extra:delete-by-filters', 'Xóa ngoài quy chuẩn theo các filter'),
    UPDATE_NOTES: p('extra:update-notes', 'Cập nhật ghi chú cho ngoài quy chuẩn'),
    UPLOAD_EXCEL: p('extra:upload-excel', 'Upload ngoài quy chuẩn từ file Excel'),
    DETAIL: p('extra:detail', 'Xem thông tin ngoài quy chuẩn theo ID'),
    BATCH_UPDATE: p('extra:batch-update', 'Cập nhật hàng loạt ngoài quy chuẩn'),
    PUBLISH: p('extra:publish', 'Ban hành ngoài quy chuẩn dự kiến thành chính thức'),
    UPDATE_OFFICIAL: p('extra:update-official', 'Cập nhật ngoài quy chuẩn chính thức'),
    UPDATE: p('extra:update', 'Cập nhật ngoài quy chuẩn dự kiến'),
    DELETE: p('extra:delete', 'Xóa ngoài quy chuẩn dự kiến'),
    BATCH_FACULTY_APPROVE: p('extra:batch-faculty-approve', 'Duyệt hàng loạt ngoài quy chuẩn của khoa'),
    BATCH_TRAINING_APPROVE: p('extra:batch-training-approve', 'Duyệt hàng loạt ngoài quy chuẩn của đào tạo'),
  },
  USER: {
    LIST: p('user:list', 'Xem danh sách nhân viên'),
    CREATE: p('user:create', 'Thêm nhân viên mới'),
    PREVIEW_USER_CODE: p('user:preview-user-code', 'Xem trước mã nhân viên'),
    DETAIL: p('user:detail', 'Xem thông tin chi tiết nhân viên'),
    UPDATE: p('user:update', 'Cập nhật nhân viên'),
    DELETE: p('user:delete', 'Xóa vĩnh viễn nhân viên'),
  },
  VISITING_LECTURER: {
    LIST: p('visiting-lecturer:list', 'Xem danh sách giảng viên mời'),
    CREATE: p('visiting-lecturer:create', 'Thêm giảng viên mời mới'),
    CLASS_STATS: p('visiting-lecturer:class-stats', 'Thống kê lớp mời theo giảng viên mời'),
    PREVIEW_VISITING_LECTURER_CODE: p(
      'visiting-lecturer:preview-visiting-lecturer-code',
      'Xem trước mã giảng viên mời',
    ),
    DETAIL: p('visiting-lecturer:detail', 'Xem thông tin chi tiết giảng viên mời'),
    UPDATE: p('visiting-lecturer:update', 'Cập nhật giảng viên mời'),
    UPDATE_NOTES: p('visiting-lecturer:update-notes', 'Cập nhật ghi chú giảng viên mời'),
    DELETE: p('visiting-lecturer:delete', 'Xóa vĩnh viễn giảng viên mời'),
    BATCH_FACULTY_APPROVE: p('visiting-lecturer:batch-faculty-approve', 'Duyệt hàng loạt giảng viên mời của khoa'),
    BATCH_TRAINING_APPROVE: p('visiting-lecturer:batch-training-approve', 'Duyệt hàng loạt giảng viên mời của đào tạo'),
    BATCH_ACADEMY_APPROVE: p('visiting-lecturer:batch-academy-approve', 'Duyệt hàng loạt giảng viên mời của học viện'),
  },
  BACKUP: {
    CREATE: p('backup:create', 'Tạo backup'),
    LIST: p('backup:list', 'Xem danh sách backup'),
    STATS: p('backup:stats', 'Thống kê backup'),
    DETAIL: p('backup:detail', 'Xem thông tin chi tiết backup'),
    DELETE: p('backup:delete', 'Xóa backup'),
    DOWNLOAD: p('backup:download', 'Tải backup'),
    RESTORE: p('backup:restore', 'Khôi phục backup'),
    CLEANUP: p('backup:cleanup', 'Dọn dẹp tất cả backup'),
    REBUILD_METADATA: p('backup:rebuild-metadata', 'Rebuild backup metadata từ files có sẵn'),
    RESTORE_FROM_UPLOAD: p('backup:restore-from-upload', 'Upload file backup và khôi phục'),
  },
  EXAM_MANAGEMENT: {
    LIST: p('exam-management:list', 'Xem danh sách ra đề/coi thi/chấm thi'),
    UPLOAD_EXCEL: p('exam-management:upload-excel', 'Upload file Excel ra đề/coi thi/chấm thi'),
    CREATE: p('exam-management:create', 'Thêm bản ghi ra đề/coi thi/chấm thi'),
    UPDATE: p('exam-management:update', 'Cập nhật bản ghi ra đề/coi thi/chấm thi'),
    DELETE: p('exam-management:delete', 'Xóa bản ghi ra đề/coi thi/chấm thi'),
    UPDATE_NOTES: p('exam-management:update-notes', 'Cập nhật ghi chú ra đề/coi thi/chấm thi'),
    BATCH_FACULTY_APPROVE: p('exam-management:batch-faculty-approve', 'Khoa duyệt hàng loạt ra đề/coi thi/chấm thi'),
    BATCH_KHAO_THI_APPROVE: p(
      'exam-management:batch-khao-thi-approve',
      'Khảo thí duyệt hàng loạt ra đề/coi thi/chấm thi',
    ),
  },
  FILE: {
    UPLOAD: p('file:upload', 'Upload file'),
  },
} satisfies Record<string, Record<string, Permission>>;

const deepFreeze = <T extends object>(obj: T): T => {
  Object.values(obj).forEach((value) => {
    if (value && typeof value === 'object') deepFreeze(value);
  });
  return Object.freeze(obj);
};

export const PERMISSIONS = deepFreeze(PERMISSIONS_DEF);

export type { PermissionValue };

export const getAllPermissions = (): Permission[] =>
  Object.values(PERMISSIONS).flatMap((group) => Object.values(group));

export const hasPermissions = (
  {
    userPermissions,
    requiredPermissions,
  }: {
    userPermissions: string | string[];
    requiredPermissions: PermissionValue | PermissionValue[];
  },
  mode: 'AND' | 'OR' = 'OR',
): boolean => {
  userPermissions = Array.isArray(userPermissions) ? userPermissions : [userPermissions];
  requiredPermissions = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  if (mode === 'AND') {
    return requiredPermissions.every((permission) => userPermissions.includes(permission));
  } else {
    return requiredPermissions.some((permission) => userPermissions.includes(permission));
  }
};
