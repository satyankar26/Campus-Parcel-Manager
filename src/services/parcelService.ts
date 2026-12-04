import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_COURIERS } from '../components/CourierBadge';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatParcelCode,
  generateDocId,
  getTodayDateKey,
  ParsedCsvStudent,
  sanitizeBarcode,
} from '../lib/utils';
import {
  AccessRequestRecord,
  ActivityLogRecord,
  CampusSettings,
  CampusSurveyVoteRecord,
  CourierRecord,
  DEFAULT_CAMPUS_ID,
  DEFAULT_CAMPUS_NAME,
  DEFAULT_DESK_LOCATION,
  ParcelRecord,
  StaffInvite,
  StudentRecord,
  SurveyVoteChoice,
  UserProfile,
  UserRole,
  VALIDATION_LIMITS,
} from '../types';

export type BootstrapResult =
  | { status: 'READY'; profile: UserProfile; settings: CampusSettings | null }
  | {
      status: 'UNINVITED';
      uid: string;
      email: string;
      displayName: string;
      photoURL?: string;
      request: AccessRequestRecord | null;
    }
  | { status: 'DISABLED'; email: string; displayName: string };

const OWNER_EMAIL = 'satyankargoelnbd@gmail.com';

function buildActivityLog(params: {
  logId: string;
  actionType: string;
  entityType: ActivityLogRecord['entityType'];
  relatedRecordId: string;
  summary: string;
  actor: UserProfile;
}) {
  return {
    logId: params.logId,
    actionType: params.actionType,
    entityType: params.entityType,
    relatedRecordId: params.relatedRecordId,
    summary: params.summary.slice(0, 300),
    userId: params.actor.uid,
    userEmail: (params.actor.email || 'unknown@campus.edu').slice(0, VALIDATION_LIMITS.EMAIL_MAX),
    actorName: params.actor.name.slice(0, VALIDATION_LIMITS.NAME_MAX),
    actorRole: params.actor.role,
    timestamp: serverTimestamp(),
  };
}

async function seedDefaultCouriers(
  actorUid: string,
  settingsNeedsSeedFlag: boolean
): Promise<void> {
  try {
    const existingSnap = await getDocs(collection(db, 'couriers'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = DEFAULT_COURIERS.filter((c) => !existingIds.has(c.courierId));

    if (missing.length === 0 && !settingsNeedsSeedFlag) return;

    const batch = writeBatch(db);
    for (const c of missing) {
      const ref = doc(db, 'couriers', c.courierId);
      batch.set(ref, {
        courierId: c.courierId,
        courierName: c.name,
        name: c.name,
        brandColor: c.brandColor,
        isOther: c.isOther,
        isDefault: true,
        isActive: true,
        active: true,
        sortOrder: c.sortOrder,
        createdAt: serverTimestamp(),
      });
    }

    if (settingsNeedsSeedFlag) {
      batch.update(doc(db, 'settings', 'campus'), {
        seededDefaults: true,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'couriers');
  }
}

export async function bootstrapUserAndDefaults(
  fbUser: FirebaseUser
): Promise<BootstrapResult> {
  const email = (fbUser.email || '').trim();
  const emailLower = email.toLowerCase();
  const displayName = (fbUser.displayName || email.split('@')[0] || 'Desk Operator').slice(
    0,
    VALIDATION_LIMITS.NAME_MAX
  );

  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', fbUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
  }

  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'settings', 'campus'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/campus');
  }

  if (userSnap.exists()) {
    const profile = userSnap.data() as UserProfile;
    if (!profile.active) {
      return { status: 'DISABLED', email, displayName: profile.name };
    }
    let settings = settingsSnap.exists() ? (settingsSnap.data() as CampusSettings) : null;

    // If legacy settings doc lacks campusId, backfill safely when an Admin signs in
    if (profile.role === 'ADMIN' && settings && !settings.campusId) {
      try {
        await setDoc(
          doc(db, 'settings', 'campus'),
          {
            campusId: DEFAULT_CAMPUS_ID,
            updatedAt: serverTimestamp(),
            updatedBy: fbUser.uid,
          },
          { merge: true }
        );
        const refreshed = await getDoc(doc(db, 'settings', 'campus'));
        settings = refreshed.exists() ? (refreshed.data() as CampusSettings) : settings;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'settings/campus');
      }
    }

    if (profile.role === 'ADMIN' && settings) {
      await seedDefaultCouriers(fbUser.uid, !settings.seededDefaults);
    }
    return { status: 'READY', profile, settings };
  }

  // Protected First-Admin Bootstrap: only deployment-configured owner can initialize the campus workspace
  if (!settingsSnap.exists()) {
    if (emailLower !== OWNER_EMAIL) {
      const request = await ensureAccessRequestOnLogin(fbUser);
      return {
        status: 'UNINVITED',
        uid: fbUser.uid,
        email,
        displayName,
        photoURL: (fbUser.photoURL || '').slice(0, 500),
        request,
      };
    }

    try {
      await runTransaction(db, async (tx) => {
        const freshSettings = await tx.get(doc(db, 'settings', 'campus'));
        if (freshSettings.exists()) {
          throw new Error('SETTINGS_ALREADY_INITIALIZED');
        }
        tx.set(doc(db, 'settings', 'campus'), {
          campusId: DEFAULT_CAMPUS_ID,
          campusName: DEFAULT_CAMPUS_NAME,
          deskLocation: DEFAULT_DESK_LOCATION,
          contactEmail: email,
          codePrefixFormat: 'YYYYMMDD-NNN',
          adminInitialized: true,
          primaryAdminUid: fbUser.uid,
          seededDefaults: false,
          updatedAt: serverTimestamp(),
          updatedBy: fbUser.uid,
        });
        tx.set(doc(db, 'users', fbUser.uid), {
          uid: fbUser.uid,
          name: displayName,
          email,
          role: 'ADMIN',
          active: true,
          campusId: DEFAULT_CAMPUS_ID,
          photoURL: (fbUser.photoURL || '').slice(0, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (!(error instanceof Error && error.message === 'SETTINGS_ALREADY_INITIALIZED')) {
        handleFirestoreError(error, OperationType.WRITE, 'users/bootstrap');
      }
    }
  } else {
    // Settings already exists: check if owner email or pre-approved invite
    let assignedRole: UserRole | null = null;
    if (emailLower === OWNER_EMAIL) {
      assignedRole = 'ADMIN';
    } else if (emailLower) {
      try {
        const inviteSnap = await getDoc(doc(db, 'staffInvites', emailLower));
        if (inviteSnap.exists()) {
          const invite = inviteSnap.data() as StaffInvite;
          if (invite.active) {
            assignedRole = invite.role;
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `staffInvites/${emailLower}`);
      }
    }

    if (!assignedRole) {
      const request = await ensureAccessRequestOnLogin(fbUser);
      return {
        status: 'UNINVITED',
        uid: fbUser.uid,
        email,
        displayName,
        photoURL: (fbUser.photoURL || '').slice(0, 500),
        request,
      };
    }

    try {
      await setDoc(doc(db, 'users', fbUser.uid), {
        uid: fbUser.uid,
        name: displayName,
        email,
        role: assignedRole,
        active: true,
        campusId: DEFAULT_CAMPUS_ID,
        photoURL: (fbUser.photoURL || '').slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${fbUser.uid}`);
    }
  }

  const finalUserSnap = await getDoc(doc(db, 'users', fbUser.uid));
  const finalSettingsSnap = await getDoc(doc(db, 'settings', 'campus'));
  const profile = finalUserSnap.data() as UserProfile;
  const settings = finalSettingsSnap.exists() ? (finalSettingsSnap.data() as CampusSettings) : null;

  if (profile.role === 'ADMIN' && settings) {
    await seedDefaultCouriers(fbUser.uid, !settings.seededDefaults);
  }

  return { status: 'READY', profile, settings };
}

export async function recordLoginActivity(actor: UserProfile): Promise<void> {
  const logId = generateDocId('log');
  try {
    await setDoc(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'USER_LOGIN',
        entityType: 'USER',
        relatedRecordId: actor.uid,
        summary: `${actor.name} (${actor.email}) signed in as ${actor.role}`,
        actor,
      })
    );
  } catch (error) {
    // Non-fatal if log write fails during transient network state, still trace via helper
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${logId}`);
  }
}

export async function registerParcelAtomic(params: {
  student: StudentRecord;
  courier: CourierRecord;
  customCourierName?: string;
  campusId?: string;
  actor: UserProfile;
}): Promise<{ parcelId: string; parcelCode: string; sequenceNumber: number }> {
  const { student, courier, customCourierName, actor } = params;
  const campusId = (params.campusId || DEFAULT_CAMPUS_ID).trim() || DEFAULT_CAMPUS_ID;
  const dateKey = getTodayDateKey();
  const counterId = `parcels_${campusId}_${dateKey}`;
  const parcelId = generateDocId('pcl');
  const logId = generateDocId('log');

  if (student.isActive === false) {
    throw new Error(
      `Student ${student.studentName || student.name} (${student.studentId}) is inactive and cannot receive new parcels.`
    );
  }

  const resolvedCourierName = (
    courier.isOther ? (customCourierName || '').trim() : courier.courierName || courier.name
  ).slice(0, VALIDATION_LIMITS.CUSTOM_COURIER_MAX);

  if (!resolvedCourierName) {
    throw new Error('Please enter a custom courier name.');
  }

  try {
    const result = await runTransaction(db, async (tx) => {
      const studentRef = doc(db, 'students', student.studentId);
      const courierRef = doc(db, 'couriers', courier.courierId);
      const counterRef = doc(db, 'counters', counterId);

      const [studentSnap, courierSnap, counterSnap] = await Promise.all([
        tx.get(studentRef),
        tx.get(courierRef),
        tx.get(counterRef),
      ]);

      if (!studentSnap.exists()) {
        throw new Error(`Student "${student.studentId}" does not exist in the directory.`);
      }
      const liveStudent = studentSnap.data();
      if (liveStudent.isActive === false) {
        throw new Error(`Student "${student.studentId}" is inactive and cannot receive new parcels.`);
      }

      if (!courierSnap.exists()) {
        throw new Error(`Courier "${courier.name}" is no longer available.`);
      }
      const liveCourier = courierSnap.data();
      if ((liveCourier.isActive ?? liveCourier.active) === false) {
        throw new Error(`Courier "${courier.name}" is currently disabled.`);
      }

      const nextSeq = counterSnap.exists()
        ? Number(counterSnap.data().lastNumber || 0) + 1
        : 1;
      const parcelCode = formatParcelCode(dateKey, nextSeq);

      if (counterSnap.exists()) {
        tx.update(counterRef, {
          lastNumber: nextSeq,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          campusId,
          dateKey,
          lastNumber: nextSeq,
          updatedAt: serverTimestamp(),
        });
      }

      const studentDisplayName = (
        liveStudent.studentName ||
        liveStudent.name ||
        student.studentName ||
        student.name
      ).slice(0, VALIDATION_LIMITS.NAME_MAX);

      tx.set(doc(db, 'parcels', parcelId), {
        parcelId,
        parcelCode,
        campusId,
        dateKey,
        sequenceNumber: nextSeq,
        studentId: student.studentId,
        studentName: studentDisplayName,
        courierId: courier.courierId,
        courierName: resolvedCourierName,
        receivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        status: 'NOT_COLLECTED',
        registeredBy: actor.name.slice(0, VALIDATION_LIMITS.NAME_MAX),
        registeredByUid: actor.uid,
      });

      tx.set(
        doc(db, 'activityLogs', logId),
        buildActivityLog({
          logId,
          actionType: 'PARCEL_REGISTERED',
          entityType: 'PARCEL',
          relatedRecordId: parcelId,
          summary: `Registered parcel ${parcelCode} (${resolvedCourierName}) for ${studentDisplayName} (${student.studentId})`,
          actor,
        })
      );

      return { parcelId, parcelCode, sequenceNumber: nextSeq };
    });

    return result;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('inactive') ||
        error.message.includes('does not exist') ||
        error.message.includes('disabled') ||
        error.message.includes('no longer available'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'parcels');
  }
}

export async function markParcelCollected(params: {
  parcel: ParcelRecord;
  actor: UserProfile;
}): Promise<void> {
  const { parcel, actor } = params;
  const parcelRef = doc(db, 'parcels', parcel.parcelId);
  const logId = generateDocId('log');

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(parcelRef);
      if (!snap.exists()) {
        throw new Error('Parcel record could not be found.');
      }
      const current = snap.data() as ParcelRecord;
      if (current.status === 'COLLECTED') {
        throw new Error(`Parcel ${current.parcelCode} has already been collected.`);
      }

      const updatePayload: Record<string, unknown> = {
        status: 'COLLECTED',
        collectedAt: serverTimestamp(),
        collectedBy: actor.name.slice(0, VALIDATION_LIMITS.NAME_MAX),
        collectedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      };
      if (!current.campusId) {
        updatePayload.campusId = DEFAULT_CAMPUS_ID;
      }

      tx.update(parcelRef, updatePayload);

      tx.set(
        doc(db, 'activityLogs', logId),
        buildActivityLog({
          logId,
          actionType: 'PARCEL_COLLECTED',
          entityType: 'PARCEL',
          relatedRecordId: parcel.parcelId,
          summary: `Handed over parcel ${current.parcelCode} to ${current.studentName} (${current.studentId})`,
          actor,
        })
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been collected')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `parcels/${parcel.parcelId}`);
  }
}

export async function collectAllPendingParcels(params: {
  student: StudentRecord;
  parcels: ParcelRecord[];
  actor: UserProfile;
}): Promise<{ collectedCount: number; collectedCodes: string[] }> {
  const { student, parcels, actor } = params;
  const logId = generateDocId('log');

  try {
    return await runTransaction(db, async (tx) => {
      const refs = parcels.map((p) => doc(db, 'parcels', p.parcelId));
      const snaps = await Promise.all(refs.map((r) => tx.get(r)));

      const pendingSnaps = snaps.filter((snap) => {
        if (!snap.exists()) return false;
        const data = snap.data() as ParcelRecord;
        return data.status === 'NOT_COLLECTED';
      });

      if (pendingSnaps.length === 0) {
        return { collectedCount: 0, collectedCodes: [] };
      }

      const collectedCodes: string[] = [];
      for (const snap of pendingSnaps) {
        const current = snap.data() as ParcelRecord;
        collectedCodes.push(current.parcelCode);
        const updatePayload: Record<string, unknown> = {
          status: 'COLLECTED',
          collectedAt: serverTimestamp(),
          collectedBy: actor.name.slice(0, VALIDATION_LIMITS.NAME_MAX),
          collectedByUid: actor.uid,
          updatedAt: serverTimestamp(),
        };
        if (!current.campusId) {
          updatePayload.campusId = DEFAULT_CAMPUS_ID;
        }
        tx.update(snap.ref, updatePayload);
      }

      tx.set(
        doc(db, 'activityLogs', logId),
        buildActivityLog({
          logId,
          actionType: 'PARCEL_COLLECT_ALL',
          entityType: 'PARCEL',
          relatedRecordId: student.studentId,
          summary: `Collect All (${pendingSnaps.length}): ${collectedCodes.join(', ')} handed over to ${student.studentName || student.name} (${student.studentId})`,
          actor,
        })
      );

      return { collectedCount: pendingSnaps.length, collectedCodes };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parcels/collect_all/${student.studentId}`);
  }
}

export async function saveStudentRecord(params: {
  student: {
    studentId: string;
    studentName: string;
    barcodeValue: string;
    course: string;
    department: string;
    yearBatch: string;
    contactNumber?: string;
    isActive: boolean;
  };
  isNew: boolean;
  actor: UserProfile;
  campusId?: string;
}): Promise<void> {
  const { student, isNew, actor } = params;
  const campusId = params.campusId || DEFAULT_CAMPUS_ID;
  const cleanBarcode = sanitizeBarcode(student.barcodeValue);
  const cleanName = student.studentName.trim().slice(0, VALIDATION_LIMITS.NAME_MAX);
  const ref = doc(db, 'students', student.studentId);
  const logId = generateDocId('log');

  try {
    // Enforce unique barcodeValue across all student documents (case-sensitive query + case-insensitive directory scan)
    const barcodeQuerySnap = await getDocs(
      query(collection(db, 'students'), where('barcodeValue', '==', cleanBarcode))
    );
    const duplicateBarcodeDoc = barcodeQuerySnap.docs.find((d) => d.id !== student.studentId);
    if (duplicateBarcodeDoc) {
      throw new Error(
        `Barcode value "${cleanBarcode}" is already assigned to student "${duplicateBarcodeDoc.id}".`
      );
    }

    if (isNew) {
      await runTransaction(db, async (tx) => {
        const existing = await tx.get(ref);
        if (existing.exists()) {
          throw new Error(`A student with ID "${student.studentId}" already exists.`);
        }

        tx.set(ref, {
          studentId: student.studentId,
          studentName: cleanName,
          name: cleanName,
          barcodeValue: cleanBarcode,
          course: student.course.trim().slice(0, VALIDATION_LIMITS.COURSE_MAX),
          department: student.department.trim().slice(0, VALIDATION_LIMITS.DEPARTMENT_MAX),
          yearBatch: student.yearBatch.trim().slice(0, VALIDATION_LIMITS.YEAR_BATCH_MAX),
          contactNumber: (student.contactNumber || '').trim().slice(0, VALIDATION_LIMITS.CONTACT_MAX),
          isActive: student.isActive,
          campusId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actor.uid,
        });

        tx.set(
          doc(db, 'activityLogs', logId),
          buildActivityLog({
            logId,
            actionType: 'STUDENT_CREATED',
            entityType: 'STUDENT',
            relatedRecordId: student.studentId,
            summary: `Added student ${cleanName} (${student.studentId}, barcode: ${cleanBarcode}, active: ${student.isActive})`,
            actor,
          })
        );
      });
    } else {
      const batch = writeBatch(db);
      batch.update(ref, {
        studentName: cleanName,
        name: cleanName,
        barcodeValue: cleanBarcode,
        course: student.course.trim().slice(0, VALIDATION_LIMITS.COURSE_MAX),
        department: student.department.trim().slice(0, VALIDATION_LIMITS.DEPARTMENT_MAX),
        yearBatch: student.yearBatch.trim().slice(0, VALIDATION_LIMITS.YEAR_BATCH_MAX),
        contactNumber: (student.contactNumber || '').trim().slice(0, VALIDATION_LIMITS.CONTACT_MAX),
        isActive: student.isActive,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'activityLogs', logId),
        buildActivityLog({
          logId,
          actionType: 'STUDENT_UPDATED',
          entityType: 'STUDENT',
          relatedRecordId: student.studentId,
          summary: `Updated student ${cleanName} (${student.studentId}, barcode: ${cleanBarcode}, active: ${student.isActive})`,
          actor,
        })
      );
      await batch.commit();
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already exists') || error.message.includes('already assigned'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `students/${student.studentId}`);
  }
}

export async function importStudentsBatch(params: {
  rows: ParsedCsvStudent[];
  existingStudents: StudentRecord[];
  actor: UserProfile;
  campusId?: string;
}): Promise<{ created: number; updated: number }> {
  const { rows, existingStudents, actor } = params;
  const campusId = params.campusId || DEFAULT_CAMPUS_ID;
  const existingIds = new Set(existingStudents.map((s) => s.studentId));
  const barcodeOwner = new Map<string, string>();
  for (const s of existingStudents) {
    barcodeOwner.set((s.barcodeValue || s.studentId).toLowerCase(), s.studentId);
  }

  for (const row of rows) {
    const owner = barcodeOwner.get(row.barcodeValue.toLowerCase());
    if (owner && owner !== row.studentId) {
      throw new Error(
        `Barcode "${row.barcodeValue}" on student "${row.studentId}" conflicts with existing student "${owner}".`
      );
    }
  }

  let created = 0;
  let updated = 0;

  try {
    for (let i = 0; i < rows.length; i += 400) {
      const chunk = rows.slice(i, i + 400);
      const batch = writeBatch(db);

      for (const row of chunk) {
        const ref = doc(db, 'students', row.studentId);
        if (existingIds.has(row.studentId)) {
          batch.update(ref, {
            studentName: row.studentName,
            name: row.studentName,
            barcodeValue: row.barcodeValue,
            course: row.course,
            department: row.department,
            yearBatch: row.yearBatch,
            contactNumber: row.contactNumber,
            isActive: row.isActive,
            updatedAt: serverTimestamp(),
          });
          updated++;
        } else {
          batch.set(ref, {
            studentId: row.studentId,
            studentName: row.studentName,
            name: row.studentName,
            barcodeValue: row.barcodeValue,
            course: row.course,
            department: row.department,
            yearBatch: row.yearBatch,
            contactNumber: row.contactNumber,
            isActive: row.isActive,
            campusId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: actor.uid,
          });
          existingIds.add(row.studentId);
          created++;
        }
      }

      await batch.commit();
    }

    const logId = generateDocId('log');
    await setDoc(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'STUDENTS_CSV_IMPORT',
        entityType: 'STUDENT',
        relatedRecordId: 'bulk_import',
        summary: `Imported students via CSV (${created} created, ${updated} updated)`,
        actor,
      })
    );

    return { created, updated };
  } catch (error) {
    if (error instanceof Error && error.message.includes('conflicts with existing')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'students/import');
  }
}

export async function addCourierService(params: {
  name: string;
  brandColor: string;
  logoDataUrl?: string;
  sortOrder: number;
  actor: UserProfile;
}): Promise<void> {
  const cleanName = params.name.trim().slice(0, VALIDATION_LIMITS.COURIER_NAME_MAX);
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const courierId = `${slug || 'courier'}_${Date.now().toString(36)}`;
  const logId = generateDocId('log');

  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      courierId,
      courierName: cleanName,
      name: cleanName,
      brandColor: params.brandColor || '#2563EB',
      isOther: false,
      isDefault: false,
      isActive: true,
      active: true,
      sortOrder: params.sortOrder,
      createdAt: serverTimestamp(),
    };
    if (params.logoDataUrl) {
      const trimmedLogo = params.logoDataUrl.slice(0, VALIDATION_LIMITS.LOGO_DATA_URL_MAX);
      payload.logoUrl = trimmedLogo;
      payload.logoDataUrl = trimmedLogo;
    }

    batch.set(doc(db, 'couriers', courierId), payload);
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'COURIER_ADDED',
        entityType: 'COURIER',
        relatedRecordId: courierId,
        summary: `Added courier service "${cleanName}"`,
        actor: params.actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `couriers/${courierId}`);
  }
}

export async function updateCourierService(params: {
  courier: CourierRecord;
  updates: Partial<Pick<CourierRecord, 'name' | 'brandColor' | 'logoDataUrl' | 'active' | 'sortOrder'>>;
  actor: UserProfile;
}): Promise<void> {
  const { courier, updates, actor } = params;
  const logId = generateDocId('log');
  const writeUpdates: Record<string, unknown> = { ...updates };

  // Mirror normalized schema fields
  if (updates.name !== undefined) {
    writeUpdates.courierName = updates.name;
  } else if (!courier.courierName) {
    writeUpdates.courierName = courier.name;
  }
  if (updates.active !== undefined) {
    writeUpdates.isActive = updates.active;
  } else if (courier.isActive === undefined) {
    writeUpdates.isActive = courier.active;
  }
  if (updates.logoDataUrl !== undefined) {
    writeUpdates.logoUrl = updates.logoDataUrl;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'couriers', courier.courierId), writeUpdates);
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'COURIER_UPDATED',
        entityType: 'COURIER',
        relatedRecordId: courier.courierId,
        summary: `Updated courier settings for ${updates.name || courier.name}`,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `couriers/${courier.courierId}`);
  }
}

export async function removeCourierService(params: {
  courier: CourierRecord;
  actor: UserProfile;
}): Promise<void> {
  const { courier, actor } = params;
  if (courier.isOther) {
    throw new Error('The "Other" courier fallback cannot be removed.');
  }
  const logId = generateDocId('log');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'couriers', courier.courierId));
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'COURIER_REMOVED',
        entityType: 'COURIER',
        relatedRecordId: courier.courierId,
        summary: `Removed courier service "${courier.name}"`,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `couriers/${courier.courierId}`);
  }
}

export async function inviteStaffMember(params: {
  email: string;
  name: string;
  role: UserRole;
  actor: UserProfile;
}): Promise<void> {
  const emailLower = params.email.trim().toLowerCase();
  const cleanName = params.name.trim().slice(0, VALIDATION_LIMITS.NAME_MAX);
  const logId = generateDocId('log');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staffInvites', emailLower), {
      email: emailLower,
      name: cleanName,
      role: params.role,
      active: true,
      invitedBy: params.actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'STAFF_INVITED',
        entityType: 'USER',
        relatedRecordId: emailLower,
        summary: `Invited ${cleanName} (${emailLower}) as ${params.role}`,
        actor: params.actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `staffInvites/${emailLower}`);
  }
}

export async function removeStaffInvite(emailId: string, actor: UserProfile): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staffInvites', emailId));
    const logId = generateDocId('log');
    await setDoc(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'STAFF_INVITE_REVOKED',
        entityType: 'USER',
        relatedRecordId: emailId,
        summary: `Revoked pending invite for ${emailId}`,
        actor,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staffInvites/${emailId}`);
  }
}

export async function updateStaffUser(params: {
  targetUser: UserProfile;
  role: UserRole;
  active: boolean;
  actor: UserProfile;
}): Promise<void> {
  const { targetUser, role, active, actor } = params;
  const logId = generateDocId('log');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role,
      active,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'USER_ROLE_UPDATED',
        entityType: 'USER',
        relatedRecordId: targetUser.uid,
        summary: `Updated ${targetUser.name} (${targetUser.email}): role=${role}, active=${active}`,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function ensureAccessRequestOnLogin(
  fbUser: FirebaseUser
): Promise<AccessRequestRecord | null> {
  const emailLower = (fbUser.email || '').trim().toLowerCase();
  if (!emailLower) return null;
  const cleanName = (fbUser.displayName || emailLower.split('@')[0] || 'Desk Staff').slice(
    0,
    VALIDATION_LIMITS.NAME_MAX
  );
  const cleanPhoto = (fbUser.photoURL || '').slice(0, 500);
  const reqRef = doc(db, 'accessRequests', fbUser.uid);

  try {
    const existing = await getDoc(reqRef);
    if (existing.exists()) {
      return existing.data() as AccessRequestRecord;
    }

    await setDoc(reqRef, {
      uid: fbUser.uid,
      email: emailLower,
      name: cleanName,
      photoURL: cleanPhoto,
      note: '',
      status: 'PENDING',
      attemptCount: 1,
      requestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created = await getDoc(reqRef);
    return created.exists() ? (created.data() as AccessRequestRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `accessRequests/${fbUser.uid}`);
  }
}

export async function updateAccessRequestNote(params: {
  uid: string;
  displayName: string;
  photoURL?: string;
  note: string;
}): Promise<void> {
  const cleanNote = params.note.trim().slice(0, VALIDATION_LIMITS.NOTE_MAX);
  const cleanName = params.displayName.trim().slice(0, VALIDATION_LIMITS.NAME_MAX) || 'Desk Staff';
  try {
    await updateDoc(doc(db, 'accessRequests', params.uid), {
      name: cleanName,
      photoURL: (params.photoURL || '').slice(0, 500),
      note: cleanNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accessRequests/${params.uid}`);
  }
}

export async function resubmitAccessRequest(params: {
  uid: string;
  displayName: string;
  photoURL?: string;
  note: string;
}): Promise<void> {
  const cleanNote = params.note.trim().slice(0, VALIDATION_LIMITS.NOTE_MAX);
  const cleanName = params.displayName.trim().slice(0, VALIDATION_LIMITS.NAME_MAX) || 'Desk Staff';
  const reqRef = doc(db, 'accessRequests', params.uid);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists()) {
        throw new Error('Access request record not found.');
      }
      const current = snap.data() as AccessRequestRecord;
      tx.update(reqRef, {
        name: cleanName,
        photoURL: (params.photoURL || '').slice(0, 500),
        note: cleanNote,
        status: 'PENDING',
        attemptCount: Number(current.attemptCount || 1) + 1,
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        assignedRole: deleteField(),
        reviewedBy: deleteField(),
        reviewedByName: deleteField(),
        reviewedAt: deleteField(),
        reviewNote: deleteField(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accessRequests/${params.uid}`);
  }
}

export async function approveAccessRequest(params: {
  request: AccessRequestRecord;
  role: UserRole;
  actor: UserProfile;
}): Promise<void> {
  const { request, role, actor } = params;
  const emailLower = request.email.trim().toLowerCase();
  const cleanName = (request.name || emailLower.split('@')[0] || 'Desk Staff').slice(
    0,
    VALIDATION_LIMITS.NAME_MAX
  );
  const reqRef = doc(db, 'accessRequests', request.uid);
  const userRef = doc(db, 'users', request.uid);
  const inviteRef = doc(db, 'staffInvites', emailLower);
  const logId = generateDocId('log');

  try {
    await runTransaction(db, async (tx) => {
      const [reqSnap, userSnap, inviteSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(userRef),
        tx.get(inviteRef),
      ]);

      if (!reqSnap.exists()) {
        throw new Error('Access request no longer exists.');
      }

      tx.update(reqRef, {
        status: 'APPROVED',
        assignedRole: role,
        reviewedBy: actor.uid,
        reviewedByName: actor.name.slice(0, VALIDATION_LIMITS.NAME_MAX),
        reviewedAt: serverTimestamp(),
        reviewNote: '',
        updatedAt: serverTimestamp(),
      });

      if (userSnap.exists()) {
        tx.update(userRef, {
          role,
          active: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(userRef, {
          uid: request.uid,
          name: cleanName,
          email: emailLower,
          role,
          active: true,
          campusId: DEFAULT_CAMPUS_ID,
          photoURL: (request.photoURL || '').slice(0, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (inviteSnap.exists()) {
        tx.update(inviteRef, {
          name: cleanName,
          role,
          active: true,
          invitedBy: actor.uid,
        });
      }

      tx.set(
        doc(db, 'activityLogs', logId),
        buildActivityLog({
          logId,
          actionType: 'ACCESS_REQUEST_APPROVED',
          entityType: 'USER',
          relatedRecordId: request.uid,
          summary: `Approved login request for ${cleanName} (${emailLower}) as ${role}`,
          actor,
        })
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accessRequests/${request.uid}`);
  }
}

export async function rejectAccessRequest(params: {
  request: AccessRequestRecord;
  reviewNote?: string;
  actor: UserProfile;
}): Promise<void> {
  const { request, reviewNote, actor } = params;
  const cleanReviewNote = (reviewNote || '').trim().slice(0, VALIDATION_LIMITS.NOTE_MAX);
  const logId = generateDocId('log');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'accessRequests', request.uid), {
      status: 'REJECTED',
      assignedRole: deleteField(),
      reviewedBy: actor.uid,
      reviewedByName: actor.name.slice(0, VALIDATION_LIMITS.NAME_MAX),
      reviewedAt: serverTimestamp(),
      reviewNote: cleanReviewNote,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'ACCESS_REQUEST_REJECTED',
        entityType: 'USER',
        relatedRecordId: request.uid,
        summary: `Rejected login request for ${request.name} (${request.email})${
          cleanReviewNote ? ` — ${cleanReviewNote}` : ''
        }`,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accessRequests/${request.uid}`);
  }
}

export async function submitCampusSurveyVote(
  vote: SurveyVoteChoice,
  campusId = DEFAULT_CAMPUS_ID
): Promise<{ voteId: string; vote: SurveyVoteChoice; campusId: string }> {
  const voteId = generateDocId('vote');
  const cleanCampusId = (campusId || DEFAULT_CAMPUS_ID).trim() || DEFAULT_CAMPUS_ID;
  try {
    await setDoc(doc(db, 'campusSurveyVotes', voteId), {
      voteId,
      vote,
      campusId: cleanCampusId,
      createdAt: serverTimestamp(),
    });
    return { voteId, vote, campusId: cleanCampusId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `campusSurveyVotes/${voteId}`);
  }
}

export async function clearCampusSurveyVotes(
  votes: CampusSurveyVoteRecord[],
  actor: UserProfile
): Promise<void> {
  if (votes.length === 0) return;
  try {
    for (let i = 0; i < votes.length; i += 400) {
      const chunk = votes.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const v of chunk) {
        batch.delete(doc(db, 'campusSurveyVotes', v.voteId));
      }
      await batch.commit();
    }
    const logId = generateDocId('log');
    await setDoc(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'SURVEY_VOTES_CLEARED',
        entityType: 'SETTINGS',
        relatedRecordId: 'campusSurveyVotes',
        summary: `Cleared ${votes.length} campus interest survey response(s)`,
        actor,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'campusSurveyVotes');
  }
}

export async function saveCampusSettings(params: {
  campusId?: string;
  campusName: string;
  deskLocation: string;
  contactEmail: string;
  actor: UserProfile;
}): Promise<void> {
  const logId = generateDocId('log');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'settings', 'campus'), {
      campusId: params.campusId || DEFAULT_CAMPUS_ID,
      campusName: params.campusName.trim().slice(0, VALIDATION_LIMITS.CAMPUS_NAME_MAX),
      deskLocation: params.deskLocation.trim().slice(0, VALIDATION_LIMITS.DESK_LOCATION_MAX),
      contactEmail: params.contactEmail.trim().slice(0, 150),
      updatedAt: serverTimestamp(),
      updatedBy: params.actor.uid,
    });
    batch.set(
      doc(db, 'activityLogs', logId),
      buildActivityLog({
        logId,
        actionType: 'SETTINGS_UPDATED',
        entityType: 'SETTINGS',
        relatedRecordId: 'campus',
        summary: `Updated campus settings (${params.campusName.trim()})`,
        actor: params.actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'settings/campus');
  }
}

export async function loadSampleCampusData(
  actor: UserProfile,
  couriers: CourierRecord[],
  campusId = DEFAULT_CAMPUS_ID
): Promise<{ studentsAdded: number; parcelsAdded: number }> {
  const sampleStudents = [
    { studentId: 'IMT2026001', studentName: 'Aarav Sharma', barcodeValue: 'BC-IMT-2026001', course: 'PGDM', department: 'Marketing', yearBatch: '2026', contactNumber: '+91-9810123401', isActive: true },
    { studentId: 'IMT2026002', studentName: 'Ananya Verma', barcodeValue: 'BC-IMT-2026002', course: 'PGDM', department: 'Finance', yearBatch: '2026', contactNumber: '+91-9810123402', isActive: true },
    { studentId: 'IMT2026003', studentName: 'Rohan Kulkarni', barcodeValue: 'BC-IMT-2026003', course: 'PGDM BFS', department: 'Banking & Financial Services', yearBatch: '2025', contactNumber: '+91-9810123403', isActive: true },
    { studentId: 'IMT2026004', studentName: 'Meera Nair', barcodeValue: 'BC-IMT-2026004', course: 'PGDM DCP', department: 'Dual Country Programme', yearBatch: '2027', contactNumber: '+91-9810123404', isActive: true },
    { studentId: 'IMT2026005', studentName: 'Kabir Mehta', barcodeValue: 'BC-IMT-2026005', course: 'PGDM Exp', department: 'Operations & Analytics', yearBatch: '2025', contactNumber: '+91-9810123405', isActive: true },
    { studentId: 'IMT2026006', studentName: 'Ishita Banerjee', barcodeValue: 'BC-IMT-2026006', course: 'PGDM', department: 'Human Resources', yearBatch: '2027', contactNumber: '+91-9810123406', isActive: true },
  ];

  let studentsAdded = 0;
  try {
    const batch = writeBatch(db);
    for (const s of sampleStudents) {
      const snap = await getDoc(doc(db, 'students', s.studentId));
      if (!snap.exists()) {
        batch.set(doc(db, 'students', s.studentId), {
          ...s,
          name: s.studentName,
          campusId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actor.uid,
        });
        studentsAdded++;
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students/sample');
  }

  const findCourier = (id: string) =>
    couriers.find((c) => c.courierId === id) || couriers[0];

  const sampleParcels: Array<{ studentIdx: number; courierId: string; collect: boolean }> = [
    { studentIdx: 0, courierId: 'amazon', collect: false },
    { studentIdx: 0, courierId: 'flipkart', collect: true },
    { studentIdx: 1, courierId: 'myntra', collect: false },
    { studentIdx: 2, courierId: 'bluedart', collect: false },
    { studentIdx: 3, courierId: 'delhivery', collect: true },
    { studentIdx: 4, courierId: 'dtdc', collect: false },
    { studentIdx: 5, courierId: 'shiprocket', collect: false },
    { studentIdx: 1, courierId: 'amazon', collect: true },
  ];

  let parcelsAdded = 0;
  for (const item of sampleParcels) {
    const s = sampleStudents[item.studentIdx];
    const c = findCourier(item.courierId);
    if (!c) continue;

    const studentObj: StudentRecord = {
      ...s,
      name: s.studentName,
      campusId,
      createdAt: null as unknown as StudentRecord['createdAt'],
      updatedAt: null as unknown as StudentRecord['updatedAt'],
      createdBy: actor.uid,
    };

    const created = await registerParcelAtomic({
      student: studentObj,
      courier: c,
      campusId,
      actor,
    });
    parcelsAdded++;

    if (item.collect) {
      await markParcelCollected({
        parcel: {
          parcelId: created.parcelId,
          parcelCode: created.parcelCode,
          campusId,
          dateKey: getTodayDateKey(),
          sequenceNumber: created.sequenceNumber,
          studentId: s.studentId,
          studentName: s.studentName,
          courierId: c.courierId,
          courierName: c.name,
          receivedAt: null as unknown as ParcelRecord['receivedAt'],
          status: 'NOT_COLLECTED',
          registeredBy: actor.name,
          registeredByUid: actor.uid,
        },
        actor,
      });
    }
  }

  return { studentsAdded, parcelsAdded };
}
