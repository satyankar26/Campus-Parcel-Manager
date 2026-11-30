import { Timestamp } from 'firebase/firestore';
import { ParcelRecord, VALIDATION_LIMITS } from '../types';

export const CAMPUS_TIMEZONE = 'Asia/Kolkata';

export function getTodayDateKey(date: Date = new Date()): string {
  // Formats strictly in Asia/Kolkata (IST) as YYYY-MM-DD using en-CA locale, then strips hyphens -> YYYYMMDD
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAMPUS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return formatted.replace(/-/g, '');
}

export function getIsoDateFromKey(dateKey: string): string {
  if (dateKey.length !== 8) return '';
  return `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;
}

export function formatParcelCode(dateKey: string, sequenceNumber: number): string {
  return `${dateKey}-${String(sequenceNumber).padStart(3, '0')}`;
}

export function formatDateTime(ts?: Timestamp | Date | null): string {
  if (!ts) return '—';
  const date = ts instanceof Timestamp ? ts.toDate() : ts;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: CAMPUS_TIMEZONE,
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTimeOnly(ts?: Timestamp | Date | null): string {
  if (!ts) return '—';
  const date = ts instanceof Timestamp ? ts.toDate() : ts;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: CAMPUS_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function getLocalIsoDate(ts?: Timestamp | Date | null): string {
  if (!ts) return '';
  const date = ts instanceof Timestamp ? ts.toDate() : ts;
  if (Number.isNaN(date.getTime())) return '';
  return getTodayDateKey(date);
}

export function generateDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function sanitizeId(raw: string): string {
  return raw.trim().replace(/\s+/g, '_');
}

export function sanitizeBarcode(raw: string): string {
  return raw.trim().replace(/\s+/g, '');
}

export function isValidStudentId(id: string): boolean {
  return (
    id.length >= VALIDATION_LIMITS.STUDENT_ID_MIN &&
    id.length <= VALIDATION_LIMITS.STUDENT_ID_MAX &&
    VALIDATION_LIMITS.STUDENT_ID_REGEX.test(id)
  );
}

export function isValidBarcodeValue(val: string): boolean {
  return (
    val.length >= VALIDATION_LIMITS.BARCODE_MIN &&
    val.length <= VALIDATION_LIMITS.BARCODE_MAX &&
    VALIDATION_LIMITS.BARCODE_REGEX.test(val)
  );
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportParcelsToCsv(parcels: ParcelRecord[], filename: string): void {
  const headers = [
    'Parcel Code',
    'Campus ID',
    'Student Name',
    'Student ID',
    'Courier',
    'Received Date & Time (IST)',
    'Collection Status',
    'Collection Date & Time (IST)',
    'Registered By',
    'Collected By',
  ];

  const rows = parcels.map((p) => [
    p.parcelCode,
    p.campusId || 'imt-ghaziabad',
    p.studentName,
    p.studentId,
    p.courierName,
    formatDateTime(p.receivedAt),
    p.status === 'COLLECTED' ? 'Collected' : 'Not Collected',
    p.collectedAt ? formatDateTime(p.collectedAt) : '',
    p.registeredBy,
    p.collectedBy || '',
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadStudentCsvTemplate(): void {
  const csv = [
    'studentId,studentName,barcodeValue,course,department,yearBatch,contactNumber,isActive',
    'IMT2026001,Aarav Sharma,BC-IMT-2026001,PGDM,Marketing,2026,+91-9876543210,true',
    'IMT2026002,Priya Patel,BC-IMT-2026002,PGDM,Finance,2026,+91-9876543211,true',
  ].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'imt_ghaziabad_students_template.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ParsedCsvStudent {
  studentId: string;
  studentName: string;
  barcodeValue: string;
  course: string;
  department: string;
  yearBatch: string;
  contactNumber: string;
  isActive: boolean;
}

export interface CsvParseResult {
  validRows: ParsedCsvStudent[];
  errors: string[];
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseStudentsCsv(csvText: string): CsvParseResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      validRows: [],
      errors: ['CSV must include a header row and at least one student row.'],
    };
  }

  const rawHeaders = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (candidates: string[]) =>
    rawHeaders.findIndex((h) => candidates.includes(h));

  const idxId = findCol(['studentid', 'id', 'rollno', 'rollnumber']);
  const idxName = findCol(['studentname', 'name', 'fullname']);
  const idxBarcode = findCol(['barcodevalue', 'barcode', 'idcardbarcode', 'cardbarcode']);
  const idxCourse = findCol(['course', 'program', 'degree']);
  const idxDept = findCol(['department', 'dept', 'branch', 'specialization']);
  const idxYear = findCol(['yearbatch', 'year', 'batch']);
  const idxContact = findCol(['contactnumber', 'contact', 'phone', 'mobile']);
  const idxActive = findCol(['isactive', 'active', 'status']);

  if (idxId === -1 || idxName === -1) {
    return {
      validRows: [],
      errors: ['CSV header must contain "studentId" and "studentName" (or "name") columns.'],
    };
  }

  const validRows: ParsedCsvStudent[] = [];
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const seenBarcodes = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rowNum = i + 1;
    const studentId = sanitizeId(cols[idxId] || '');
    const studentName = (cols[idxName] || '').trim().slice(0, VALIDATION_LIMITS.NAME_MAX);
    const rawBarcode = idxBarcode >= 0 ? sanitizeBarcode(cols[idxBarcode] || '') : '';
    const barcodeValue = rawBarcode || studentId;
    const course = idxCourse >= 0 ? (cols[idxCourse] || '').trim().slice(0, VALIDATION_LIMITS.COURSE_MAX) : '';
    const department = idxDept >= 0 ? (cols[idxDept] || '').trim().slice(0, VALIDATION_LIMITS.DEPARTMENT_MAX) : '';
    const yearBatch = idxYear >= 0 ? (cols[idxYear] || '').trim().slice(0, VALIDATION_LIMITS.YEAR_BATCH_MAX) : '';
    const contactNumber = idxContact >= 0 ? (cols[idxContact] || '').trim().slice(0, VALIDATION_LIMITS.CONTACT_MAX) : '';

    let isActive = true;
    if (idxActive >= 0 && cols[idxActive]) {
      const rawStatus = cols[idxActive].trim().toLowerCase();
      isActive = !['false', '0', 'no', 'inactive', 'disabled'].includes(rawStatus);
    }

    if (!isValidStudentId(studentId)) {
      errors.push(`Row ${rowNum}: Invalid Student ID "${cols[idxId] || ''}". Use 2-64 alphanumeric, hyphen, or underscore characters.`);
      continue;
    }
    if (!studentName) {
      errors.push(`Row ${rowNum}: Student name is required.`);
      continue;
    }
    if (!isValidBarcodeValue(barcodeValue)) {
      errors.push(`Row ${rowNum}: Invalid Barcode Value "${barcodeValue}". Use 2-128 letters, numbers, -, _, ., or /.`);
      continue;
    }
    if (seenIds.has(studentId.toLowerCase())) {
      errors.push(`Row ${rowNum}: Duplicate Student ID "${studentId}" in CSV.`);
      continue;
    }
    if (seenBarcodes.has(barcodeValue.toLowerCase())) {
      errors.push(`Row ${rowNum}: Duplicate Barcode Value "${barcodeValue}" in CSV.`);
      continue;
    }

    seenIds.add(studentId.toLowerCase());
    seenBarcodes.add(barcodeValue.toLowerCase());
    validRows.push({
      studentId,
      studentName,
      barcodeValue,
      course,
      department,
      yearBatch,
      contactNumber,
      isActive,
    });
  }

  return { validRows, errors };
}

export async function resizeImageToDataUrl(file: File, maxSize = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > VALIDATION_LIMITS.LOGO_DATA_URL_MAX) {
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => reject(new Error('Could not decode uploaded image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function extractReadableError(err: unknown): string {
  if (!(err instanceof Error)) return 'An unexpected error occurred.';
  try {
    const parsed = JSON.parse(err.message);
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Permission denied for this operation. Contact an administrator if you believe this is an error.';
      }
      return parsed.error;
    }
  } catch {
    // Non-JSON error message
  }
  return err.message;
}
