import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import QRCode from 'qrcode';
import {
  PackageCheck,
  ShieldAlert,
  LogOut,
  Loader2,
  Clock,
  CheckCircle2,
  Send,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { interpolate, useTranslation } from '../lib/i18n';
import { formatDateTime, extractReadableError } from '../lib/utils';
import {
  AccessRequestRecord,
  DEFAULT_CAMPUS_ID,
  SurveyVoteChoice,
  VALIDATION_LIMITS,
} from '../types';
import {
  resubmitAccessRequest,
  submitCampusSurveyVote,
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

const VOTE_STORAGE_KEY = 'cpm_campus_vote';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  loading,
  error,
  accessDeniedState,
  onGoogleSignIn,
  onSignOut,
  onAccessApproved,
}) => {
  const { lang, setLang, t } = useTranslation();
  const [showStaffLogin, setShowStaffLogin] = useState(false);

  const [submittingVote, setSubmittingVote] = useState<SurveyVoteChoice | null>(null);
  const [recordedVote, setRecordedVote] = useState<SurveyVoteChoice | null>(() => {
    try {
      const saved = sessionStorage.getItem(VOTE_STORAGE_KEY);
      return saved === 'YES' || saved === 'NO' ? saved : null;
    } catch {
      return null;
    }
  });
  const [voteError, setVoteError] = useState('');
  const [surveyQrUrl, setSurveyQrUrl] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    QRCode.toDataURL(window.location.href, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0B123C',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setSurveyQrUrl(url);
      })
      .catch(() => {
        // Leave placeholder visible if QR generation fails
      });
    return () => {
      active = false;
    };
  }, []);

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

  const handleCastVote = async (choice: SurveyVoteChoice) => {
    if (submittingVote) return;
    setSubmittingVote(choice);
    setVoteError('');
    try {
      await submitCampusSurveyVote(choice, DEFAULT_CAMPUS_ID);
      setRecordedVote(choice);
      try {
        sessionStorage.setItem(VOTE_STORAGE_KEY, choice);
      } catch {
        // ignore sessionStorage restrictions
      }
    } catch (err) {
      setVoteError(extractReadableError(err) || t.landing.voteError);
    } finally {
      setSubmittingVote(null);
    }
  };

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

  // Landing view: shown to unauthenticated visitors before clicking Staff Sign In
  if (!accessDeniedState && !showStaffLogin) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#E4EEFF] via-[#EDF4FF] to-slate-50 flex flex-col items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-[440px] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <PackageCheck className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-700 truncate">
                {t.app.name}
              </span>
            </div>

            <div className="inline-flex items-center p-0.5 bg-white/80 border border-blue-200/70 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  lang === 'en' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  lang === 'hi' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>

          {/* Centered Concept Poster with Overlaid Interactive Buttons & Live QR */}
          <div className="relative w-full rounded-2xl overflow-hidden border border-slate-300/70 shadow-lg bg-[#0B123C]">
            <img
              src="/assets/aistudio/IMT_Ghaziabad_Campus_Parcel_Poster_1909d049.png"
              alt={t.landing.posterAlt}
              className="block w-full h-auto select-none pointer-events-none"
            />

            {/* Left Overlay: "YES, I'M INTERESTED" */}
            <button
              type="button"
              disabled={submittingVote !== null}
              onClick={() => handleCastVote('YES')}
              aria-label={t.landing.yesAria}
              aria-pressed={recordedVote === 'YES'}
              style={{
                left: '6.35%',
                top: '92.75%',
                width: '24.5%',
                height: '3.4%',
              }}
              className={`absolute rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 active:scale-[0.98] disabled:cursor-wait before:content-[''] before:absolute before:-inset-y-2 before:inset-x-0 ${
                recordedVote === 'YES'
                  ? 'ring-3 ring-white bg-amber-300/15'
                  : 'hover:bg-white/10 hover:ring-2 hover:ring-white/80'
              }`}
            >
              {submittingVote === 'YES' && (
                <Loader2 className="w-3.5 h-3.5 text-slate-900 animate-spin" />
              )}
            </button>

            {/* Right Overlay: "NO, I'M NOT INTERESTED" */}
            <button
              type="button"
              disabled={submittingVote !== null}
              onClick={() => handleCastVote('NO')}
              aria-label={t.landing.noAria}
              aria-pressed={recordedVote === 'NO'}
              style={{
                left: '32.0%',
                top: '92.75%',
                width: '27.8%',
                height: '3.4%',
              }}
              className={`absolute rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 active:scale-[0.98] disabled:cursor-wait before:content-[''] before:absolute before:-inset-y-2 before:inset-x-0 ${
                recordedVote === 'NO'
                  ? 'ring-3 ring-amber-300 bg-white/10'
                  : 'hover:bg-white/10 hover:ring-2 hover:ring-white/75'
              }`}
            >
              {submittingVote === 'NO' && (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              )}
            </button>

            {/* Bottom-Right Overlay: Live Page QR Code */}
            {surveyQrUrl && (
              <div
                style={{
                  left: '79.35%',
                  top: '86.77%',
                  width: '14.15%',
                  height: '9.69%',
                }}
                className="absolute bg-white rounded-[8px] p-[3px] flex items-center justify-center pointer-events-none"
              >
                <img
                  src={surveyQrUrl}
                  alt="Scan to vote QR code"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
          </div>

          {/* Vote Confirmation / Status Feedback */}
          {submittingVote && (
            <div className="p-3.5 rounded-xl bg-white border border-blue-200 flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
              <span>{t.landing.savingVote}</span>
            </div>
          )}

          {!submittingVote && recordedVote && (
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                recordedVote === 'YES'
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <CheckCircle2
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  recordedVote === 'YES' ? 'text-emerald-600' : 'text-blue-600'
                }`}
              />
              <div className="text-xs min-w-0">
                <p className="font-semibold text-slate-900 text-sm">
                  {recordedVote === 'YES' ? t.landing.recordedYes : t.landing.recordedNo}
                </p>
                <p className="mt-0.5 text-slate-600">{t.landing.recordedSub}</p>
              </div>
            </div>
          )}

          {voteError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {voteError}
            </div>
          )}

          {/* Staff Sign-In Entry Link Below Poster */}
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => setShowStaffLogin(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[46px] bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50 hover:border-slate-300 shadow-xs transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4 text-blue-600" />
              <span>{t.landing.staffSignInBtn}</span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>
      </div>
    );
  }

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

            <button
              type="button"
              onClick={() => setShowStaffLogin(false)}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t.landing.backToLanding}
            </button>

            <div className="mt-5 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              {t.login.firstUserNote}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
