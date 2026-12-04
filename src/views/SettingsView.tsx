import React, { useEffect, useState } from 'react';
import {
  Truck,
  Users,
  Building2,
  ScrollText,
  Plus,
  Trash2,
  Upload,
  ShieldCheck,
  Loader2,
  Database,
  Lock,
  UserCheck,
  XCircle,
  Clock,
  BarChart3,
} from 'lucide-react';
import {
  AccessRequestRecord,
  ActivityLogRecord,
  CampusSettings,
  CampusSurveyVoteRecord,
  CourierRecord,
  StaffInvite,
  UserProfile,
  UserRole,
  VALIDATION_LIMITS,
} from '../types';
import {
  addCourierService,
  clearCampusSurveyVotes,
  inviteStaffMember,
  loadSampleCampusData,
  removeCourierService,
  removeStaffInvite,
  saveCampusSettings,
  updateCourierService,
  updateStaffUser,
} from '../services/parcelService';
import {
  extractReadableError,
  formatDateTime,
  resizeImageToDataUrl,
} from '../lib/utils';
import { interpolate, useTranslation } from '../lib/i18n';
import { CourierMark } from '../components/CourierBadge';

interface SettingsViewProps {
  user: UserProfile;
  settings: CampusSettings | null;
  couriers: CourierRecord[];
  staffUsers: UserProfile[];
  staffInvites: StaffInvite[];
  accessRequests: AccessRequestRecord[];
  surveyVotes: CampusSurveyVoteRecord[];
  activityLogs: ActivityLogRecord[];
  requestedTab?: SettingsTab | null;
  onClearRequestedTab?: () => void;
  onApproveRequest: (request: AccessRequestRecord, role: UserRole) => Promise<void>;
  onRejectRequest: (request: AccessRequestRecord, reviewNote?: string) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export type SettingsTab = 'couriers' | 'staff' | 'campus' | 'survey' | 'logs';

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  couriers,
  staffUsers,
  staffInvites,
  accessRequests,
  surveyVotes,
  activityLogs,
  requestedTab,
  onClearRequestedTab,
  onApproveRequest,
  onRejectRequest,
  onNotify,
}) => {
  const { t } = useTranslation();
  const isAdmin = user.role === 'ADMIN';
  const [activeTab, setActiveTab] = useState<SettingsTab>('couriers');
  const [busyRequestUid, setBusyRequestUid] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [clearingVotes, setClearingVotes] = useState(false);

  const [newCourierName, setNewCourierName] = useState('');
  const [newCourierColor, setNewCourierColor] = useState('#2563EB');
  const [newCourierLogo, setNewCourierLogo] = useState('');
  const [savingCourier, setSavingCourier] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('OPERATOR');
  const [savingInvite, setSavingInvite] = useState(false);

  const [campusName, setCampusName] = useState(settings?.campusName || '');
  const [deskLocation, setDeskLocation] = useState(settings?.deskLocation || '');
  const [contactEmail, setContactEmail] = useState(settings?.contactEmail || '');
  const [savingCampus, setSavingCampus] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const [logSearch, setLogSearch] = useState('');

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
      onClearRequestedTab?.();
    }
  }, [requestedTab, onClearRequestedTab]);

  useEffect(() => {
    if (settings) {
      setCampusName(settings.campusName || '');
      setDeskLocation(settings.deskLocation || '');
      setContactEmail(settings.contactEmail || '');
    }
  }, [settings]);

  if (!isAdmin) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              {t.settings.adminRequiredTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              {t.settings.adminRequiredDesc}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <span className="text-slate-500">{t.settings.campusNameLabel}</span>
            <p className="mt-0.5 font-medium text-slate-900">
              {settings?.campusName || 'IMT Ghaziabad'}
            </p>
          </div>
          <div>
            <span className="text-slate-500">{t.settings.deskLocationLabel}</span>
            <p className="mt-0.5 font-medium text-slate-900">
              {settings?.deskLocation || 'Main Gate · Parcel Room'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const sortedCouriers = [...couriers].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
  );

  const handleUploadNewLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 128);
      setNewCourierLogo(dataUrl);
    } catch (err) {
      onNotify('error', t.settings.logoBtn, extractReadableError(err));
    }
  };

  const handleUpdateExistingLogo = async (
    courier: CourierRecord,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 128);
      await updateCourierService({
        courier,
        updates: { logoDataUrl: dataUrl },
        actor: user,
      });
      onNotify('success', t.settings.logoBtn, courier.name);
    } catch (err) {
      onNotify('error', t.settings.logoBtn, extractReadableError(err));
    }
  };

  const handleAddCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourierName.trim() || savingCourier) return;
    setSavingCourier(true);
    try {
      await addCourierService({
        name: newCourierName,
        brandColor: newCourierColor,
        logoDataUrl: newCourierLogo || undefined,
        sortOrder: couriers.length + 1,
        actor: user,
      });
      onNotify('success', t.settings.addCourierBtn, newCourierName.trim());
      setNewCourierName('');
      setNewCourierLogo('');
    } catch (err) {
      onNotify('error', t.settings.addCourierBtn, extractReadableError(err));
    } finally {
      setSavingCourier(false);
    }
  };

  const handleToggleCourierActive = async (courier: CourierRecord) => {
    try {
      await updateCourierService({
        courier,
        updates: { active: !courier.active },
        actor: user,
      });
      onNotify('info', courier.name, courier.active ? t.settings.paused : t.settings.activeOnIntake);
    } catch (err) {
      onNotify('error', courier.name, extractReadableError(err));
    }
  };

  const handleDeleteCourier = async (courier: CourierRecord) => {
    try {
      await removeCourierService({ courier, actor: user });
      onNotify('success', courier.name, t.settings.tabCouriers);
    } catch (err) {
      onNotify('error', courier.name, extractReadableError(err));
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim() || savingInvite) return;
    setSavingInvite(true);
    try {
      await inviteStaffMember({
        email: inviteEmail,
        name: inviteName,
        role: inviteRole,
        actor: user,
      });
      onNotify('success', t.settings.authorizeBtn, inviteEmail.trim().toLowerCase());
      setInviteEmail('');
      setInviteName('');
      setInviteRole('OPERATOR');
    } catch (err) {
      onNotify('error', t.settings.authorizeBtn, extractReadableError(err));
    } finally {
      setSavingInvite(false);
    }
  };

  const handleSaveCampus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campusName.trim() || savingCampus) return;
    setSavingCampus(true);
    try {
      await saveCampusSettings({
        campusId: settings?.campusId,
        campusName,
        deskLocation,
        contactEmail,
        actor: user,
      });
      onNotify('success', t.settings.saveCampusBtn, campusName.trim());
    } catch (err) {
      onNotify('error', t.settings.saveCampusBtn, extractReadableError(err));
    } finally {
      setSavingCampus(false);
    }
  };

  const handleLoadSampleData = async () => {
    if (loadingSample) return;
    setLoadingSample(true);
    try {
      const res = await loadSampleCampusData(user, couriers, settings?.campusId);
      onNotify(
        'success',
        t.settings.loadSampleBtn,
        `${res.studentsAdded} / ${res.parcelsAdded}`
      );
    } catch (err) {
      onNotify('error', t.settings.loadSampleBtn, extractReadableError(err));
    } finally {
      setLoadingSample(false);
    }
  };

  const filteredLogs = activityLogs.filter((log) => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    const evt = (log.actionType || log.action || '').toLowerCase();
    return (
      log.summary.toLowerCase().includes(q) ||
      evt.includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      (log.userEmail || '').toLowerCase().includes(q)
    );
  });

  const pendingRequests = accessRequests.filter((r) => r.status === 'PENDING');
  const handledRequests = accessRequests.filter((r) => r.status !== 'PENDING');

  const handleRequestAction = async (uid: string, fn: () => Promise<void>) => {
    if (busyRequestUid) return;
    setBusyRequestUid(uid);
    try {
      await fn();
    } finally {
      setBusyRequestUid(null);
    }
  };

  const yesVotesCount = surveyVotes.filter((v) => v.vote === 'YES').length;
  const noVotesCount = surveyVotes.filter((v) => v.vote === 'NO').length;
  const totalVotesCount = surveyVotes.length;
  const yesPct = totalVotesCount > 0 ? Math.round((yesVotesCount / totalVotesCount) * 100) : 0;
  const noPct = totalVotesCount > 0 ? 100 - yesPct : 0;

  const handleClearSurvey = async () => {
    if (clearingVotes || surveyVotes.length === 0) return;
    setClearingVotes(true);
    try {
      await clearCampusSurveyVotes(surveyVotes, user);
      onNotify('info', t.settings.surveyClearedToast);
    } catch (err) {
      onNotify('error', t.settings.surveyClearBtn, extractReadableError(err));
    } finally {
      setClearingVotes(false);
    }
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    { id: 'couriers', label: t.settings.tabCouriers, icon: Truck },
    {
      id: 'staff',
      label: t.settings.tabStaff,
      icon: Users,
      badgeCount: pendingRequests.length > 0 ? pendingRequests.length : undefined,
    },
    { id: 'campus', label: t.settings.tabCampus, icon: Building2 },
    { id: 'survey', label: t.settings.tabSurvey, icon: BarChart3 },
    { id: 'logs', label: t.settings.tabLogs, icon: ScrollText },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex flex-wrap gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badgeCount !== undefined && (
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-bold tabular-nums rounded ${
                    active ? 'bg-white text-blue-700' : 'bg-red-600 text-white'
                  }`}
                >
                  {tab.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Couriers */}
      {activeTab === 'couriers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900 font-display">
                {interpolate(t.settings.configuredCouriers, { count: sortedCouriers.length })}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.settings.configuredCouriersSub}
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {sortedCouriers.map((courier) => (
                <div
                  key={courier.courierId}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CourierMark courier={courier} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {courier.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {courier.isOther
                          ? t.settings.requiredFallback
                          : courier.active
                          ? t.settings.activeOnIntake
                          : t.settings.paused}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {t.settings.logoBtn}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUpdateExistingLogo(courier, e)}
                        className="hidden"
                      />
                    </label>

                    {!courier.isOther && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleCourierActive(courier)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                            courier.active
                              ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                              : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                          }`}
                        >
                          {courier.active ? t.settings.disableBtn : t.settings.enableBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourier(courier)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          aria-label={`Remove ${courier.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 font-display">
              {t.settings.addCourierTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              {t.settings.addCourierSub}
            </p>
            <form onSubmit={handleAddCourier} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.courierNameLabel} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newCourierName}
                  onChange={(e) => setNewCourierName(e.target.value)}
                  maxLength={VALIDATION_LIMITS.COURIER_NAME_MAX}
                  placeholder="e.g. India Post, Shadowfax"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.brandColorLabel}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={newCourierColor}
                    onChange={(e) => setNewCourierColor(e.target.value)}
                    className="w-10 h-9 rounded border border-slate-200 cursor-pointer p-0.5 bg-white"
                  />
                  <span className="font-mono text-xs text-slate-600">
                    {newCourierColor}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.logoOptionalLabel}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadNewLogo}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-medium file:bg-white file:text-slate-700 hover:file:bg-slate-50 cursor-pointer"
                />
                {newCourierLogo && (
                  <img
                    src={newCourierLogo}
                    alt="Preview"
                    className="mt-2 w-12 h-12 object-contain border border-slate-200 rounded-lg p-1"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={savingCourier}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingCourier ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {t.settings.addCourierBtn}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Tab 2: Staff & Permissions */}
      {activeTab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Pending Login Access Requests */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <h2 className="text-sm font-semibold text-slate-900 font-display">
                      {interpolate(t.settings.pendingRequestsTitle, {
                        count: pendingRequests.length,
                      })}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.settings.pendingRequestsSub}
                  </p>
                </div>
              </div>

              {pendingRequests.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {t.settings.noPendingRequests}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pendingRequests.map((req) => {
                    const isBusy = busyRequestUid === req.uid;
                    return (
                      <div key={req.uid} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-slate-900">
                                {req.name}
                              </p>
                              {req.attemptCount > 1 && (
                                <span className="text-xs font-medium text-amber-700 tabular-nums">
                                  {interpolate(t.login.attemptLabel, {
                                    count: req.attemptCount,
                                  })}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 truncate">
                              {req.email} ·{' '}
                              <span className="tabular-nums text-slate-500">
                                {formatDateTime(req.requestedAt)}
                              </span>
                            </p>
                          </div>
                        </div>

                        {req.note && (
                          <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                            <span className="font-semibold text-slate-800">
                              {t.settings.requesterNoteLabel}
                            </span>{' '}
                            {req.note}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.NOTE_MAX}
                            value={rejectNotes[req.uid] || ''}
                            onChange={(e) =>
                              setRejectNotes((prev) => ({
                                ...prev,
                                [req.uid]: e.target.value,
                              }))
                            }
                            placeholder={t.settings.rejectReasonPlaceholder}
                            className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleRequestAction(req.uid, () =>
                                  onApproveRequest(req, 'OPERATOR')
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                              {t.settings.approveAsOperator}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleRequestAction(req.uid, () =>
                                  onApproveRequest(req, 'ADMIN')
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {t.settings.approveAsAdmin}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleRequestAction(req.uid, async () => {
                                  await onRejectRequest(req, rejectNotes[req.uid]);
                                  setRejectNotes((prev) => {
                                    const copy = { ...prev };
                                    delete copy[req.uid];
                                    return copy;
                                  });
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {t.settings.rejectRequestBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900 font-display">
                  {interpolate(t.settings.activeStaffTitle, { count: staffUsers.length })}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t.settings.activeStaffSub}
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {staffUsers.map((member) => {
                  const isSelf = member.uid === user.uid;
                  return (
                    <div
                      key={member.uid}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {member.name}
                          </p>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                              {t.settings.youBadge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {member.email}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={member.role}
                          disabled={isSelf}
                          onChange={async (e) => {
                            try {
                              await updateStaffUser({
                                targetUser: member,
                                role: e.target.value as UserRole,
                                active: member.active,
                                actor: user,
                              });
                              onNotify('success', member.name, e.target.value);
                            } catch (err) {
                              onNotify('error', member.name, extractReadableError(err));
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg disabled:opacity-50"
                        >
                          <option value="ADMIN">{t.app.adminRole}</option>
                          <option value="OPERATOR">{t.app.operatorRole}</option>
                        </select>

                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={async () => {
                            try {
                              await updateStaffUser({
                                targetUser: member,
                                role: member.role,
                                active: !member.active,
                                actor: user,
                              });
                              onNotify(
                                'info',
                                member.name,
                                member.active ? t.settings.deactivateBtn : t.settings.activateBtn
                              );
                            } catch (err) {
                              onNotify('error', member.name, extractReadableError(err));
                            }
                          }}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border disabled:opacity-50 cursor-pointer ${
                            member.active
                              ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                              : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          }`}
                        >
                          {member.active ? t.settings.deactivateBtn : t.settings.activateBtn}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900 font-display">
                  {interpolate(t.settings.invitesTitle, { count: staffInvites.length })}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t.settings.invitesSub}
                </p>
              </div>
              {staffInvites.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {t.settings.noInvites}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {staffInvites.map((invite) => (
                    <div
                      key={invite.email}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {invite.name} ·{' '}
                          <span className="text-xs font-semibold text-blue-700">
                            {invite.role}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">{invite.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await removeStaffInvite(invite.email, user);
                            onNotify('info', invite.email, t.settings.tabStaff);
                          } catch (err) {
                            onNotify('error', invite.email, extractReadableError(err));
                          }
                        }}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        aria-label={`Revoke invite for ${invite.email}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {handledRequests.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900 font-display">
                    {interpolate(t.settings.recentRequestsTitle, {
                      count: handledRequests.length,
                    })}
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {handledRequests.slice(0, 15).map((req) => (
                    <div
                      key={req.uid}
                      className="p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {req.name} ·{' '}
                          <span
                            className={`text-xs font-semibold ${
                              req.status === 'APPROVED'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {req.status === 'APPROVED'
                              ? `${t.settings.statusApproved} (${req.assignedRole})`
                              : t.settings.statusRejected}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {req.email} ·{' '}
                          <span className="tabular-nums">
                            {formatDateTime(req.reviewedAt || req.updatedAt)}
                          </span>
                        </p>
                      </div>
                      {req.reviewNote && (
                        <span className="text-xs text-slate-500 truncate max-w-xs">
                          {req.reviewNote}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <section className="bg-white border border-slate-200 rounded-xl p-5 h-fit">
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900 font-display">
                {t.settings.authorizeStaffTitle}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {t.settings.authorizeStaffSub}
            </p>
            <form onSubmit={handleInviteStaff} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.staffNameLabel} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Vikram Desai"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.googleEmailLabel} <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="operator@university.edu"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.roleLabel}
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="OPERATOR">{t.settings.roleOperatorOption}</option>
                  <option value="ADMIN">{t.settings.roleAdminOption}</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={savingInvite}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingInvite ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {t.settings.authorizeBtn}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Tab 3: Campus Details & Sample Data */}
      {activeTab === 'campus' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-slate-900 font-display">
              {t.settings.campusConfigTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-5">
              {t.settings.campusConfigSub}
            </p>
            <form onSubmit={handleSaveCampus} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.institutionLabel} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  maxLength={VALIDATION_LIMITS.CAMPUS_NAME_MAX}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.deskLocInputLabel}
                </label>
                <input
                  type="text"
                  value={deskLocation}
                  onChange={(e) => setDeskLocation(e.target.value)}
                  maxLength={VALIDATION_LIMITS.DESK_LOCATION_MAX}
                  placeholder="e.g. Main Student Center · Room 104"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.settings.supportEmailLabel}
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  maxLength={150}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingCampus}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingCampus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {t.settings.saveCampusBtn}
                </button>
              </div>
            </form>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900 font-display">
                  {t.settings.sampleDataTitle}
                </h3>
              </div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                {t.settings.sampleDataDesc}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={loadingSample}
                onClick={handleLoadSampleData}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
              >
                {loadingSample ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t.settings.populatingDb}
                  </>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5" />
                    {t.settings.loadSampleBtn}
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: Campus Interest Survey Tally */}
      {activeTab === 'survey' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 font-display">
                  {t.settings.surveyTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{t.settings.surveySub}</p>
              </div>

              {totalVotesCount > 0 && (
                <button
                  type="button"
                  disabled={clearingVotes}
                  onClick={handleClearSurvey}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-60 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  {clearingVotes ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  {clearingVotes ? t.settings.surveyClearingBtn : t.settings.surveyClearBtn}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                <p className="text-xs font-medium text-slate-500">
                  {t.settings.surveyTotalVotes}
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums font-display">
                  {totalVotesCount}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50">
                <p className="text-xs font-medium text-emerald-800">
                  {t.settings.surveyYesLabel}
                </p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-emerald-900 tabular-nums font-display">
                    {yesVotesCount}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                    {yesPct}%
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white">
                <p className="text-xs font-medium text-slate-600">
                  {t.settings.surveyNoLabel}
                </p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums font-display">
                    {noVotesCount}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {noPct}%
                  </span>
                </div>
              </div>
            </div>

            {totalVotesCount > 0 && (
              <div className="space-y-1.5">
                <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                  <div
                    className="bg-blue-600 transition-all duration-200"
                    style={{ width: `${yesPct}%` }}
                  />
                  <div
                    className="bg-slate-300 transition-all duration-200"
                    style={{ width: `${noPct}%` }}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 font-display">
                {interpolate(t.settings.surveyRecentTitle, { count: totalVotesCount })}
              </h3>
            </div>
            {surveyVotes.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {t.settings.surveyNoVotes}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {surveyVotes.slice(0, 50).map((item) => (
                  <div
                    key={item.voteId}
                    className="px-5 py-3 flex items-center justify-between gap-4 text-xs"
                  >
                    <span
                      className={`font-semibold ${
                        item.vote === 'YES' ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {item.vote === 'YES'
                        ? t.settings.surveyYesLabel
                        : t.settings.surveyNoLabel}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 5: Activity Logs */}
      {activeTab === 'logs' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 font-display">
                {interpolate(t.settings.logsTitle, { count: filteredLogs.length })}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.settings.logsSub}
              </p>
            </div>
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder={t.settings.filterLogsPlaceholder}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 w-full sm:w-64"
            />
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {t.settings.noLogs}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4 whitespace-nowrap">{t.settings.logTimestamp}</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">{t.settings.logEvent}</th>
                    <th className="py-2.5 px-4">{t.settings.logSummary}</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">{t.settings.logActor}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLogs.slice(0, 100).map((log) => (
                    <tr key={log.logId} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {log.actionType || log.action}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{log.summary}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <div>{log.actorName} · {log.actorRole}</div>
                        {log.userEmail && (
                          <div className="text-[11px] text-slate-400">{log.userEmail}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
