import { LecturerProjectsResult, LecturerStandardsResult } from 'src/shared/queries/visiting-lecturer-query';

export type ExportContractDataType = LecturerStandardsResult | LecturerProjectsResult;
// export interface ExportContractDataType {
//   id: string;
//   code: string;
//   gender: string;
//   phone: string;
//   email: string;
//   position: string;
//   fullName: string;
//   areTeaching: boolean;
//   salaryCoefficient: string;
//   academyApproved: boolean;
//   facultyDepartmentId: string;
//   academicCredentialId: string;
//   professionalRankId: string;
//   facultyDepartment: FacultyDepartment;
//   academicCredential: AcademicCredential;
//   professionalRank: ProfessionalRank;
//   academicYear: AcademicYear;
//   semester: string;
//   projectBatch: number;
//   workPlace: string;
//   citizenId: string;
//   citizenIdAddress: string;
//   currentAddress: string;
//   bankAccount: string;
//   bankName: string;
//   bankBranch: string;
//   taxCode: string;
//   citizenIdIssueDate: string;
//   citizenIdIssuePlace: string;
//   educationalSystem: EducationalSystem;
//   totalStandardHoursInYear: string;
//   totalStandardHours: string;
//   totalProjectHours: string;
//   startDate: string;
//   endDate: string;
// }

export interface FacultyDepartment {
  id: string;
  name: string;
  code: string;
}

export interface AcademicCredential {
  id: string;
  name: string;
}

export interface ProfessionalRank {
  id: string;
  name: string;
}

export interface AcademicYear {
  id: string;
  yearCode: string;
}

export interface EducationalSystem {
  money: number;
  tuitions: string;
  gross: number;
  net: number;
  tax: number;
  contractForm: ContractForm;
  countLecturer: number;
  lastCharacter: any;
  contractNumber: any;
  firstCharacter: any;
  educationLevels: string;
  studentCategory: string;
  allOfficeApproved: boolean;
  liquidationNumber: any;
  totalStandardHours: number;
  educationalSystemId: string;
}

export interface ContractForm {
  url: string;
  size: number;
  fileName: string;
  fileType: string;
  mimeType: string;
  uploadedAt: string;
  originalName: string;
}
