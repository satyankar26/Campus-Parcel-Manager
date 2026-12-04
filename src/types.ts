import { Timestamp } from 'firebase/firestore';

export const DEFAULT_CAMPUS_ID = 'imt-ghaziabad';
export const DEFAULT_CAMPUS_NAME = 'IMT Ghaziabad';
export const DEFAULT_DESK_LOCATION = 'Main Gate · Parcel Room';

export type UserRole = 'ADMIN' | 'OPERATOR';

export type ParcelStatus = 'NOT_COLLECTED' | 'COLLECTED';

export type NavView =
  | 'dashboard'
  | 'receive'
  | 'retrieve'
  | 'all-parcels'
  | 'students'
  | 'settings';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  campusId?: string;
  photoURL?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StaffInvite {
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  invitedBy: string;
  createdAt: Timestamp;
}

export type AccessRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AccessRequestRecord {
  uid: string;
  email: string;
  name: string;
  photoURL?: string;
  note?: string;
  status: AccessRequestStatus;
  attemptCount: number;
  requestedAt: Timestamp;
  updatedAt: Timestamp;
  assignedRole?: UserRole | null;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: Timestamp | null;
  reviewNote?: string | null;
}

export type SurveyVoteChoice = 'YES' | 'NO';

export interface CampusSurveyVoteRecord {
  voteId: string;
  vote: SurveyVoteChoice;
  campusId: string;
  createdAt: Timestamp;
}

export interface StudentRecord {
  studentId: string;
  studentName: string;
  name: string;
  course: string;
  department: string;
  yearBatch: string;
  barcodeValue: string;
  contactNumber?: string;
  isActive: boolean;
  campusId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy: string;
}

export interface ParcelRecord {
  parcelId: string;
  parcelCode: string;
  campusId: string;
  dateKey: string;
  sequenceNumber: number;
  studentId: string;
  studentName: string;
  courierId: string;
  courierName: string;
  receivedAt: Timestamp;
  updatedAt?: Timestamp;
  status: ParcelStatus;
  collectedAt?: Timestamp | null;
  registeredBy: string;
  registeredByUid: string;
  collectedBy?: string | null;
  collectedByUid?: string | null;
}

export interface DailyCounterRecord {
  campusId: string;
  dateKey: string;
  lastNumber: number;
  updatedAt: Timestamp;
}

export interface CourierRecord {
  courierId: string;
  courierName?: string;
  name: string;
  brandColor: string;
  logoUrl?: string;
  logoDataUrl?: string;
  isOther: boolean;
  isDefault: boolean;
  isActive?: boolean;
  active: boolean;
  sortOrder: number;
  createdAt: Timestamp;
}

export interface CampusSettings {
  campusId: string;
  campusName: string;
  deskLocation: string;
  contactEmail: string;
  codePrefixFormat: 'YYYYMMDD-NNN';
  adminInitialized: boolean;
  primaryAdminUid: string;
  seededDefaults: boolean;
  updatedAt: Timestamp;
  updatedBy: string;
}

export interface ActivityLogRecord {
  logId: string;
  actionType: string;
  action?: string;
  entityType: 'PARCEL' | 'STUDENT' | 'COURIER' | 'USER' | 'SETTINGS' | 'SYSTEM';
  relatedRecordId: string;
  entityId?: string;
  summary: string;
  userId: string;
  userEmail: string;
  actorUid?: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: Timestamp;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export const VALIDATION_LIMITS = {
  STUDENT_ID_MIN: 2,
  STUDENT_ID_MAX: 64,
  STUDENT_ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  BARCODE_MIN: 2,
  BARCODE_MAX: 128,
  BARCODE_REGEX: /^[a-zA-Z0-9_.\-/]+$/,
  NAME_MAX: 120,
  COURSE_MAX: 100,
  DEPARTMENT_MAX: 100,
  YEAR_BATCH_MAX: 40,
  CONTACT_MAX: 30,
  COURIER_NAME_MAX: 60,
  CUSTOM_COURIER_MAX: 80,
  CAMPUS_NAME_MAX: 120,
  DESK_LOCATION_MAX: 120,
  EMAIL_MAX: 200,
  NOTE_MAX: 300,
  LOGO_DATA_URL_MAX: 150000,
} as const;
