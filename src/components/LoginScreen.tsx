import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  PackageCheck,
  ShieldAlert,
  LogOut,
  Loader2,
  Clock,
  CheckCircle2,
  Send,
  RefreshCw,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { interpolate, useTranslation } from '../lib/i18n';
import { formatDateTime, extractReadableError } from '../lib/utils';
import { AccessRequestRecord, VALIDATION_LIMITS } from '../types';
import {
  resubmitAccessRequest,
  updateAccessRequestNote,
} from '../services/parcelService';

interface LoginScreenProps {
  loading: boolean;
  error: string;
  accessDeniedState?: {
    type: 'UNINVITED' | 'DISABLED';
    uid?: string;
    email: string;
    displayName: string;
    photoURL?: string;
    request?: AccessRequestRecord | null;
  } | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onAccessApproved?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  loading,
  error,
  accessDeniedState,
  onGoogleSignIn,
  onSignOut,
  onAccessApproved,
}) => {
  const { lang, setLang, t } = useTranslation();
  const [liveRequest, setLiveRequest] = useState<AccessRequestRecord | null>(
    accessDeniedState?.request || null
  );
  const [noteInput, setNoteInput] = useState(accessDeniedState?.request?.note || '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setLiveRequest(accessDeniedState?.request || null);
    setNoteInput(accessDeniedState?.request?.note || '');
    setFeedback(null);
  }, [accessDeniedState?.uid, accessDeniedState?.type]);

  useEffect(() => {
    if (accessDeniedState?.type !== 'UNINVITED' || !accessDeniedState.uid) return;
    const unsub = onSnapshot(
      doc(db, 'accessRequests', accessDeniedState.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as AccessRequestRecord;
          setLiveRequest(data);
          if (data.status === 'APPROVED' && onAccessApproved) {
            onAccessApproved();
          }
        }
      },
      () => {
        // Ignore transient listener errors while uninvited
      }
    );
    return () => unsub();
  }, [accessDeniedState?.type, accessDeniedState?.uid, onAccessApproved]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessDeniedState?.uid || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await updateAccessRequestNote({
        uid: accessDeniedState.uid,
        displayName: accessDeniedState.displayName,
        photoURL: accessDeniedState.photoURL,
        note: noteInput,
      });
      setFeedback({ type: 'success', text: t.login.noteSaved });
    } catch (err) {
      setFeedback({ type: 'error', text: extractReadableError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessDeniedState?.uid || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await resubmitAccessRequest({
        uid: accessDeniedState.uid,
        displayName: accessDeniedState.displayName,
        photoURL: accessDeniedState.photoURL,
        note: noteInput,
      });
      setFeedback({ type: 'success', text: t.login.resubmittedToast });
    } catch (err) {
      setFeedback({ type: 'error', text: extractReadableError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const requestStatus = liveRequest?.status || 'PENDING';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-start justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                {t.app.name}
              </h1>
              <p className="text-xs text-slate-500">{t.app.subtitle}</p>
            </div>
          </div>

          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                lang === 'hi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        {accessDeniedState ? (
          <div className="space-y-4">
            {accessDeniedState.type === 'DISABLED' ? (
              <div className="p-4 rounded-lg bg-orange-50 border border-orange-200 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    {t.login.deactivatedTitle}
                  </p>
                  <p className="mt-1 text-slate-600 leading-relaxed">
                    {interpolate(t.login.deactivatedDesc, {
                      email: accessDeniedState.email,
                    })}
                  </p>
                </div>
              </div>
            ) : requestStatus === 'APPROVED' ? (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-emerald-900">
                    {t.login.approvedUnlocking}
                  </p>
                </div>
              </div>
            ) : requestStatus === 'REJECTED' ? (
              <>
                <div className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="text-sm min-w-0">
                    <p className="font-semibold text-slate-900">
                      {t.login.rejectedTitle}
                    </p>
                    <p className="mt-1 text-slate-600 leading-relaxed">
                      {interpolate(t.login.rejectedDesc, {
                        email: accessDeniedState.email,
                      })}
                    </p>
                    {liveRequest?.reviewNote && (
                      <p className="mt-2 text-xs text-red-800 bg-white/80 border border-red-200 rounded-md px-2.5 py-1.5">
                        <span className="font-semibold">{t.login.reviewerNoteLabel}</span>{' '}
                        {liveRequest.reviewNote}
                      </p>
                    )}
                  </div>
                </div>

                <form onSubmit={handleResubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.login.noteLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={VALIDATION_LIMITS.NOTE_MAX}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder={t.login.notePlaceholder}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 resize-none"
                    />
                  </div>

                  {feedback && (
                    <div
                      className={`p-2.5 rounded-lg text-xs border ${
                        feedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {feedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t.login.resubmittingBtn}
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        {t.login.resubmitBtn}
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-3">
                  <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-sm min-w-0">
                    <p className="font-semibold text-slate-900">
                      {t.login.accessRequiredTitle}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span>{t.login.pendingBadge}</span>
                      {liveRequest && liveRequest.attemptCount > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {interpolate(t.login.attemptLabel, {
                              count: liveRequest.attemptCount,
                            })}
                          </span>
                        </>
                      )}
                      {liveRequest?.requestedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatDateTime(liveRequest.requestedAt)}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-2 text-slate-700 leading-relaxed">
                      {interpolate(t.login.accessRequiredDesc, {
                        email: accessDeniedState.email,
                      })}
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveNote} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.login.noteLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={VALIDATION_LIMITS.NOTE_MAX}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder={t.login.notePlaceholder}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 resize-none"
                    />
                  </div>

                  {feedback && (
                    <div
                      className={`p-2.5 rounded-lg text-xs border ${
                        feedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {feedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !noteInput.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[42px] bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {t.login.savingNoteBtn}
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        {t.login.saveNoteBtn}
                      </>
                    )}
                  </button>
                </form>
              </>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {t.login.switchAccount}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-slate-900">{t.login.title}</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                {t.login.description}
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={onGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-3 px-4 min-h-[46px] bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t.login.signingIn}
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                    />
                  </svg>
                  {t.login.googleBtn}
                </>
              )}
            </button>

            <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              {t.login.firstUserNote}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
