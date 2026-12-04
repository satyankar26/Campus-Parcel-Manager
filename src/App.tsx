/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Loader2, WifiOff } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { extractReadableError, getTodayDateKey } from './lib/utils';
import { interpolate, LanguageProvider, useTranslation } from './lib/i18n';
import {
  approveAccessRequest,
  bootstrapUserAndDefaults,
  recordLoginActivity,
  rejectAccessRequest,
} from './services/parcelService';
import {
  AccessRequestRecord,
  ActivityLogRecord,
  CampusSettings,
  CampusSurveyVoteRecord,
  CourierRecord,
  DEFAULT_CAMPUS_ID,
  NavView,
  ParcelRecord,
  StaffInvite,
  StudentRecord,
  ToastMessage,
  UserProfile,
  UserRole,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { LoginScreen } from './components/LoginScreen';
import { AppShell } from './components/AppShell';
import { DashboardView } from './views/DashboardView';
import { ReceiveParcelView } from './views/ReceiveParcelView';
import { RetrieveParcelView } from './views/RetrieveParcelView';
import { AllParcelsView } from './views/AllParcelsView';
import { StudentsView } from './views/StudentsView';
import { SettingsTab, SettingsView } from './views/SettingsView';

function MainApp() {
  const { t } = useTranslation();
  const [authChecking, setAuthChecking] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [accessDenied, setAccessDenied] = useState<{
    type: 'UNINVITED' | 'DISABLED';
    uid?: string;
    email: string;
    displayName: string;
    photoURL?: string;
    request?: AccessRequestRecord | null;
  } | null>(null);

  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [requestedSettingsTab, setRequestedSettingsTab] = useState<SettingsTab | null>(null);
  const [preselectedStudentId, setPreselectedStudentId] = useState<string | null>(null);

  const [settings, setSettings] = useState<CampusSettings | null>(null);
  const [parcels, setParcels] = useState<ParcelRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [couriers, setCouriers] = useState<CourierRecord[]>([]);
  const [todayCounterLastNumber, setTodayCounterLastNumber] = useState(0);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequestRecord[]>([]);
  const [surveyVotes, setSurveyVotes] = useState<CampusSurveyVoteRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const [dataLoading, setDataLoading] = useState(true);
  const [todayKey, setTodayKey] = useState(() => getTodayDateKey());
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const seenPendingMapRef = useRef<Map<string, number>>(new Map());
  const requestsInitializedRef = useRef(false);
  const latestTRef = useRef(t);
  latestTRef.current = t;

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const evaluateFirebaseUser = useCallback(async (fbUser: FirebaseUser) => {
    setAuthChecking(true);
    setAuthError('');
    try {
      const res = await bootstrapUserAndDefaults(fbUser);
      if (res.status === 'READY') {
        setUserProfile(res.profile);
        setSettings(res.settings);
        setAccessDenied(null);
        try {
          const sessionKey = `cpm_login_logged_${res.profile.uid}`;
          if (!sessionStorage.getItem(sessionKey)) {
            sessionStorage.setItem(sessionKey, '1');
            recordLoginActivity(res.profile).catch(() => {});
          }
        } catch {
          // ignore sessionStorage availability issues
        }
      } else if (res.status === 'UNINVITED') {
        setUserProfile(null);
        setAccessDenied({
          type: 'UNINVITED',
          uid: res.uid,
          email: res.email,
          displayName: res.displayName,
          photoURL: res.photoURL,
          request: res.request,
        });
      } else {
        setUserProfile(null);
        setAccessDenied({
          type: 'DISABLED',
          email: res.email,
          displayName: res.displayName,
        });
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Unable to initialize your desk profile.'
      );
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    testConnection().then((ok) => {
      if (!ok) setIsOffline(true);
    });

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const dateInterval = setInterval(() => {
      const nextKey = getTodayDateKey();
      setTodayKey((prev) => (prev === nextKey ? prev : nextKey));
    }, 30000);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearInterval(dateInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (!fbUser) {
        setUserProfile(null);
        setAccessDenied(null);
        setSettings(null);
        setParcels([]);
        setStudents([]);
        setCouriers([]);
        setStaffUsers([]);
        setStaffInvites([]);
        setAccessRequests([]);
        setSurveyVotes([]);
        setActivityLogs([]);
        setNotifDrawerOpen(false);
        seenPendingMapRef.current.clear();
        requestsInitializedRef.current = false;
        setAuthChecking(false);
        return;
      }

      await evaluateFirebaseUser(fbUser);
    });

    return () => unsub();
  }, [evaluateFirebaseUser]);

  const handleAccessApproved = useCallback(() => {
    if (auth.currentUser) {
      evaluateFirebaseUser(auth.currentUser);
    }
  }, [evaluateFirebaseUser]);

  // Attach real-time Firestore listeners only once authenticated & active
  const activeCampusId = settings?.campusId || DEFAULT_CAMPUS_ID;

  useEffect(() => {
    if (!userProfile) return;

    setDataLoading(true);

    const unsubParcels = onSnapshot(
      query(collection(db, 'parcels'), orderBy('receivedAt', 'desc')),
      (snapshot) => {
        setParcels(
          snapshot.docs.map((d) => {
            const raw = d.data() as Partial<ParcelRecord>;
            return {
              ...raw,
              campusId: raw.campusId || DEFAULT_CAMPUS_ID,
            } as ParcelRecord;
          })
        );
        setDataLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'parcels');
      }
    );

    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), orderBy('studentId', 'asc')),
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const raw = d.data() as Partial<StudentRecord>;
          const resolvedName = raw.studentName || raw.name || '';
          return {
            ...raw,
            studentName: resolvedName,
            name: resolvedName,
            barcodeValue: raw.barcodeValue || raw.studentId || '',
            isActive: raw.isActive !== false,
          } as StudentRecord;
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'students');
      }
    );

    const unsubCouriers = onSnapshot(
      query(collection(db, 'couriers'), orderBy('sortOrder', 'asc')),
      (snapshot) => {
        setCouriers(
          snapshot.docs.map((d) => {
            const raw = d.data() as Partial<CourierRecord>;
            const resolvedName = raw.courierName || raw.name || '';
            const resolvedActive = raw.isActive ?? raw.active ?? true;
            const resolvedLogo = raw.logoUrl || raw.logoDataUrl;
            return {
              ...raw,
              courierName: resolvedName,
              name: resolvedName,
              isActive: resolvedActive,
              active: resolvedActive,
              logoUrl: resolvedLogo,
              logoDataUrl: resolvedLogo,
            } as CourierRecord;
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'couriers');
      }
    );

    const counterDocId = `parcels_${activeCampusId}_${todayKey}`;
    const unsubCounter = onSnapshot(
      doc(db, 'counters', counterDocId),
      (snapshot) => {
        if (snapshot.exists()) {
          setTodayCounterLastNumber(Number(snapshot.data().lastNumber || 0));
        } else {
          setTodayCounterLastNumber(0);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `counters/${counterDocId}`);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'campus'),
      (snapshot) => {
        if (snapshot.exists()) {
          const raw = snapshot.data() as Partial<CampusSettings>;
          setSettings({
            ...raw,
            campusId: raw.campusId || DEFAULT_CAMPUS_ID,
          } as CampusSettings);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/campus');
      }
    );

    let unsubUsers = () => {};
    let unsubInvites = () => {};
    let unsubAccessRequests = () => {};
    let unsubSurveyVotes = () => {};
    let unsubLogs = () => {};

    if (userProfile.role === 'ADMIN') {
      unsubUsers = onSnapshot(
        collection(db, 'users'),
        (snapshot) => {
          setStaffUsers(snapshot.docs.map((d) => d.data() as UserProfile));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'users');
        }
      );

      unsubInvites = onSnapshot(
        collection(db, 'staffInvites'),
        (snapshot) => {
          setStaffInvites(snapshot.docs.map((d) => d.data() as StaffInvite));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'staffInvites');
        }
      );

      unsubAccessRequests = onSnapshot(
        query(collection(db, 'accessRequests'), orderBy('requestedAt', 'desc')),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as AccessRequestRecord);
          setAccessRequests(list);

          const pending = list.filter((r) => r.status === 'PENDING');
          const dict = latestTRef.current;

          if (!requestsInitializedRef.current) {
            requestsInitializedRef.current = true;
            const nextMap = new Map<string, number>();
            for (const req of pending) {
              nextMap.set(req.uid, req.attemptCount || 1);
            }
            seenPendingMapRef.current = nextMap;
            if (pending.length > 0) {
              notify(
                'info',
                interpolate(dict.notifications.toastPendingSummaryTitle, {
                  count: pending.length,
                }),
                dict.notifications.toastPendingSummaryDesc
              );
            }
            return;
          }

          const nextMap = new Map<string, number>();
          for (const req of pending) {
            const attempt = req.attemptCount || 1;
            nextMap.set(req.uid, attempt);
            const prevAttempt = seenPendingMapRef.current.get(req.uid);
            if (prevAttempt === undefined || attempt > prevAttempt) {
              notify(
                'info',
                interpolate(dict.notifications.toastNewTitle, { name: req.name }),
                interpolate(dict.notifications.toastNewDesc, { email: req.email })
              );

              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  const browserNotif = new Notification(
                    interpolate(dict.notifications.browserTitle, { name: req.name }),
                    {
                      body: interpolate(dict.notifications.browserBody, {
                        email: req.email,
                      }),
                      tag: `cpm-req-${req.uid}-${attempt}`,
                    }
                  );
                  browserNotif.onclick = () => {
                    window.focus();
                    setNotifDrawerOpen(true);
                    browserNotif.close();
                  };
                } catch {
                  // Ignore browser Notification constructor restrictions
                }
              }
            }
          }
          seenPendingMapRef.current = nextMap;
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'accessRequests');
        }
      );

      unsubSurveyVotes = onSnapshot(
        query(collection(db, 'campusSurveyVotes'), orderBy('createdAt', 'desc'), limit(500)),
        (snapshot) => {
          setSurveyVotes(snapshot.docs.map((d) => d.data() as CampusSurveyVoteRecord));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'campusSurveyVotes');
        }
      );

      unsubLogs = onSnapshot(
        query(collection(db, 'activityLogs'), orderBy('timestamp', 'desc'), limit(200)),
        (snapshot) => {
          setActivityLogs(snapshot.docs.map((d) => d.data() as ActivityLogRecord));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'activityLogs');
        }
      );
    }

    return () => {
      unsubParcels();
      unsubStudents();
      unsubCouriers();
      unsubCounter();
      unsubSettings();
      unsubUsers();
      unsubInvites();
      unsubAccessRequests();
      unsubSurveyVotes();
      unsubLogs();
    };
  }, [userProfile, activeCampusId, todayKey, notify]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      if (userProfile) {
        try {
          sessionStorage.removeItem(`cpm_login_logged_${userProfile.uid}`);
        } catch {
          // ignore
        }
      }
      await signOut(auth);
      setActiveView('dashboard');
      setPreselectedStudentId(null);
    } catch (err) {
      notify('error', 'Sign Out Failed', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleRetrieveStudent = useCallback((studentId: string) => {
    setPreselectedStudentId(studentId);
    setActiveView('retrieve');
  }, []);

  const handleApproveRequest = useCallback(
    async (request: AccessRequestRecord, role: UserRole) => {
      if (!userProfile) return;
      try {
        await approveAccessRequest({ request, role, actor: userProfile });
        notify(
          'success',
          t.notifications.toastApprovedTitle,
          interpolate(t.notifications.toastApprovedDesc, {
            name: request.name,
            email: request.email,
            role: role === 'ADMIN' ? t.app.adminRole : t.app.operatorRole,
          })
        );
      } catch (err) {
        notify('error', t.notifications.toastApprovedTitle, extractReadableError(err));
      }
    },
    [userProfile, notify, t]
  );

  const handleRejectRequest = useCallback(
    async (request: AccessRequestRecord, reviewNote?: string) => {
      if (!userProfile) return;
      try {
        await rejectAccessRequest({ request, reviewNote, actor: userProfile });
        notify(
          'info',
          t.notifications.toastRejectedTitle,
          interpolate(t.notifications.toastRejectedDesc, { email: request.email })
        );
      } catch (err) {
        notify('error', t.notifications.toastRejectedTitle, extractReadableError(err));
      }
    },
    [userProfile, notify, t]
  );

  const handleEnableBrowserAlerts = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        notify('success', t.notifications.alertsEnabledLabel);
      } else if (result === 'denied') {
        notify('info', t.notifications.alertsBlockedHint);
      }
    } catch {
      // ignore permission prompt error
    }
  }, [notify, t]);

  const handleOpenStaffSettings = useCallback(() => {
    setRequestedSettingsTab('staff');
    setActiveView('settings');
  }, []);

  const pendingRequests = accessRequests.filter((r) => r.status === 'PENDING');

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        <p className="text-sm font-medium text-slate-600">
          {t.app.connecting}
        </p>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <LoginScreen
        loading={authLoading}
        error={authError}
        accessDeniedState={accessDenied}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleLogout}
        onAccessApproved={handleAccessApproved}
      />
    );
  }

  return (
    <AppShell
      activeView={activeView}
      onNavigate={setActiveView}
      user={userProfile}
      settings={settings}
      onLogout={handleLogout}
      pendingRequests={pendingRequests}
      drawerOpen={notifDrawerOpen}
      onToggleDrawer={setNotifDrawerOpen}
      onApproveRequest={handleApproveRequest}
      onRejectRequest={(req) => handleRejectRequest(req)}
      onOpenStaffSettings={handleOpenStaffSettings}
      notificationPermission={notificationPermission}
      onEnableBrowserAlerts={handleEnableBrowserAlerts}
    >
      {isOffline && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2.5 text-xs font-medium text-red-700 no-print">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.app.offline}</span>
        </div>
      )}

      {activeView === 'dashboard' && (
        <DashboardView
          parcels={parcels}
          loading={dataLoading}
          onNavigate={setActiveView}
          onRetrieveStudent={handleRetrieveStudent}
        />
      )}

      {activeView === 'receive' && (
        <ReceiveParcelView
          user={userProfile}
          students={students}
          couriers={couriers}
          todayCounterLastNumber={todayCounterLastNumber}
          campusId={activeCampusId}
          onNotify={notify}
        />
      )}

      {activeView === 'retrieve' && (
        <RetrieveParcelView
          user={userProfile}
          students={students}
          parcels={parcels}
          preselectedStudentId={preselectedStudentId}
          onClearPreselected={() => setPreselectedStudentId(null)}
          onNotify={notify}
        />
      )}

      {activeView === 'all-parcels' && (
        <AllParcelsView
          parcels={parcels}
          couriers={couriers}
          loading={dataLoading}
          onRetrieveStudent={handleRetrieveStudent}
        />
      )}

      {activeView === 'students' && (
        <StudentsView
          user={userProfile}
          students={students}
          loading={dataLoading}
          onRetrieveStudent={handleRetrieveStudent}
          onNotify={notify}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          user={userProfile}
          settings={settings}
          couriers={couriers}
          staffUsers={staffUsers}
          staffInvites={staffInvites}
          accessRequests={accessRequests}
          surveyVotes={surveyVotes}
          activityLogs={activityLogs}
          requestedTab={requestedSettingsTab}
          onClearRequestedTab={() => setRequestedSettingsTab(null)}
          onApproveRequest={handleApproveRequest}
          onRejectRequest={handleRejectRequest}
          onNotify={notify}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <MainApp />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
