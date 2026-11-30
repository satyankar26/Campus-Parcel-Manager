import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Search,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  QrCode,
  X,
  CheckCheck,
} from 'lucide-react';
import { ParcelRecord, StudentRecord, UserProfile } from '../types';
import { extractReadableError, formatDateTime } from '../lib/utils';
import { interpolate, useTranslation } from '../lib/i18n';
import { collectAllPendingParcels, markParcelCollected } from '../services/parcelService';
import { StatusBadge } from '../components/StatusBadge';
import { BarcodeDisplay } from '../components/BarcodeDisplay';

interface RetrieveParcelViewProps {
  user: UserProfile;
  students: StudentRecord[];
  parcels: ParcelRecord[];
  preselectedStudentId?: string | null;
  onClearPreselected?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const SCANNER_ELEMENT_ID = 'campus-parcel-barcode-reader';

export const RetrieveParcelView: React.FC<RetrieveParcelViewProps> = ({
  user,
  students,
  parcels,
  preselectedStudentId,
  onClearPreselected,
  onNotify,
}) => {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [showStudentBadge, setShowStudentBadge] = useState(false);

  const [scannerActive, setScannerActive] = useState(false);
  const [scannerStarting, setScannerStarting] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const [armedParcelId, setArmedParcelId] = useState<string | null>(null);
  const [collectingId, setCollectingId] = useState<string | null>(null);

  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const [collectingAll, setCollectingAll] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const actionLockRef = useRef(false);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!armedParcelId) return;
    const timer = setTimeout(() => setArmedParcelId(null), 6000);
    return () => clearTimeout(timer);
  }, [armedParcelId]);

  useEffect(() => {
    if (preselectedStudentId) {
      const match = students.find(
        (s) => s.studentId.toLowerCase() === preselectedStudentId.toLowerCase()
      );
      if (match) {
        setSelectedStudent(match);
        setSearchInput(match.studentId);
        setLookupError('');
        setArmedParcelId(null);
      }
      onClearPreselected?.();
    }
  }, [preselectedStudentId, students, onClearPreselected]);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .catch(() => {})
          .finally(() => {
            scannerRef.current?.clear();
            scannerRef.current = null;
          });
      }
    };
  }, []);

  useEffect(() => {
    let buffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingInInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (isTypingInInput || confirmAllOpen) return;

      const now = Date.now();
      if (now - lastKeyTime > 120) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter' && buffer.length >= 2) {
        e.preventDefault();
        const scannedCode = buffer.trim();
        buffer = '';
        identifyByScannedCode(scannedCode);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const identifyByScannedCode = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) {
      setLookupError(t.retrieve.barcodeNotDetected);
      return;
    }

    const cleanLower = clean.toLowerCase();
    const match =
      students.find((s) => (s.barcodeValue || '').toLowerCase() === cleanLower) ||
      students.find((s) => s.studentId.toLowerCase() === cleanLower);

    if (match) {
      setSelectedStudent(match);
      setSearchInput(match.studentId);
      setLookupError('');
      setArmedParcelId(null);
      onNotify('info', t.retrieve.toastIdentified, `${match.name} (${match.studentId})`);
    } else {
      setSelectedStudent(null);
      setSearchInput(clean);
      setLookupError(interpolate(t.retrieve.studentNotFound, { code: clean }));
      onNotify('error', t.retrieve.toastNotFound, interpolate(t.retrieve.studentNotFound, { code: clean }));
    }
  };

  const stopCameraScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setScannerActive(false);
    setScannerStarting(false);
  };

  const startCameraScanner = async () => {
    setScannerError('');
    setLookupError('');
    setScannerStarting(true);
    setScannerActive(true);

    await new Promise((resolve) => setTimeout(resolve, 60));

    try {
      const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.EAN_13,
        ],
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 260, height: 150 },
        },
        (decodedText) => {
          identifyByScannedCode(decodedText);
          stopCameraScanner();
        },
        () => {}
      );
      setScannerStarting(false);
    } catch (err) {
      await stopCameraScanner();
      const message = err instanceof Error ? err.message : String(err);
      if (
        message.toLowerCase().includes('permission') ||
        message.toLowerCase().includes('notallowed')
      ) {
        setScannerError(t.retrieve.camDenied);
      } else if (message.toLowerCase().includes('notfound')) {
        setScannerError(t.retrieve.camNotFound);
      } else {
        setScannerError(t.retrieve.camGenericErr);
      }
    }
  };

  const manualMatches = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return [];
    return students
      .filter(
        (s) =>
          s.studentId.toLowerCase().includes(q) ||
          (s.barcodeValue || '').toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [students, searchInput]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchInput]);

  const handleManualFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;

    const qLower = q.toLowerCase();
    const exact =
      students.find((s) => (s.barcodeValue || '').toLowerCase() === qLower) ||
      students.find((s) => s.studentId.toLowerCase() === qLower);
    if (exact) {
      setSelectedStudent(exact);
      setLookupError('');
      setArmedParcelId(null);
      return;
    }

    if (manualMatches.length > 0) {
      const picked = manualMatches[highlightedIndex] || manualMatches[0];
      setSelectedStudent(picked);
      setSearchInput(picked.studentId);
      setLookupError('');
      setArmedParcelId(null);
      return;
    }

    setSelectedStudent(null);
    setLookupError(interpolate(t.retrieve.studentNotFoundSearch, { q }));
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (selectedStudent || manualMatches.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % manualMatches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + manualMatches.length) % manualMatches.length);
    }
  };

  const allStudentParcels = useMemo(() => {
    if (!selectedStudent) return [];
    return parcels
      .filter((p) => p.studentId === selectedStudent.studentId)
      .sort((a, b) => {
        const aMs = a.receivedAt?.toMillis?.() ?? 0;
        const bMs = b.receivedAt?.toMillis?.() ?? 0;
        if (bMs !== aMs) return bMs - aMs;
        return b.parcelCode.localeCompare(a.parcelCode);
      });
  }, [parcels, selectedStudent]);

  const studentParcels = useMemo(
    () => allStudentParcels.slice(0, 10),
    [allStudentParcels]
  );

  const pendingParcels = useMemo(
    () => allStudentParcels.filter((p) => p.status === 'NOT_COLLECTED'),
    [allStudentParcels]
  );

  const handleInlineCollectConfirm = async (parcel: ParcelRecord) => {
    if (collectingId || actionLockRef.current) return;
    if (parcel.status === 'COLLECTED') {
      onNotify('info', t.retrieve.toastAlreadyCollected, parcel.parcelCode);
      setArmedParcelId(null);
      return;
    }

    actionLockRef.current = true;
    setCollectingId(parcel.parcelId);
    try {
      await markParcelCollected({ parcel, actor: user });
      setArmedParcelId(null);
      onNotify(
        'success',
        interpolate(t.retrieve.toastCollected, { code: parcel.parcelCode }),
        interpolate(t.retrieve.toastCollectedDesc, { name: parcel.studentName })
      );
    } catch (err) {
      const msg = extractReadableError(err);
      onNotify('error', t.receive.toastFailedTitle, msg);
    } finally {
      actionLockRef.current = false;
      setCollectingId(null);
    }
  };

  const handleCollectAllPending = async () => {
    if (!selectedStudent || collectingAll || actionLockRef.current || pendingParcels.length === 0) {
      return;
    }
    actionLockRef.current = true;
    setCollectingAll(true);
    try {
      const res = await collectAllPendingParcels({
        student: selectedStudent,
        parcels: pendingParcels,
        actor: user,
      });
      setConfirmAllOpen(false);
      onNotify(
        'success',
        interpolate(t.retrieve.toastBatchDone, { count: res.collectedCount }),
        interpolate(t.retrieve.toastBatchDesc, { name: selectedStudent.name })
      );
    } catch (err) {
      const msg = extractReadableError(err);
      onNotify('error', t.receive.toastFailedTitle, msg);
    } finally {
      actionLockRef.current = false;
      setCollectingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Student Search & Barcode Scan Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <form onSubmit={handleManualFormSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onKeyDown={handleSearchKeyDown}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (selectedStudent) setSelectedStudent(null);
                setLookupError('');
              }}
              placeholder={t.retrieve.searchPlaceholder}
              className="w-full pl-12 pr-11 min-h-[52px] text-base bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSelectedStudent(null);
                  setLookupError('');
                  setArmedParcelId(null);
                  searchInputRef.current?.focus();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="submit"
              className="px-5 min-h-[52px] text-sm font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.retrieve.findStudent}
            </button>

            {scannerActive ? (
              <button
                type="button"
                onClick={stopCameraScanner}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[52px] text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CameraOff className="w-5 h-5" />
                {t.retrieve.stopCamera}
              </button>
            ) : (
              <button
                type="button"
                onClick={startCameraScanner}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[52px] text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-5 h-5" />
                {t.retrieve.scanBtn}
              </button>
            )}
          </div>
        </form>

        {/* Camera Viewfinder */}
        {scannerActive && (
          <div className="p-4 rounded-xl bg-slate-900 text-white space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                {scannerStarting ? t.retrieve.requestingCamera : t.retrieve.cameraPrompt}
              </span>
              <span className="text-slate-400">Code 128 · QR</span>
            </div>
            <div
              id={SCANNER_ELEMENT_ID}
              className="w-full max-w-md mx-auto rounded-lg overflow-hidden bg-black min-h-[220px]"
            />
          </div>
        )}

        {scannerError && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{scannerError}</span>
          </div>
        )}

        {/* Instant Matching Suggestions */}
        {searchInput.trim() && !selectedStudent && manualMatches.length > 0 && (
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
            {manualMatches.map((student, idx) => (
              <button
                key={student.studentId}
                type="button"
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => {
                  setSelectedStudent(student);
                  setSearchInput(student.studentId);
                  setLookupError('');
                  setArmedParcelId(null);
                }}
                className={`w-full px-4 min-h-[50px] py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  idx === highlightedIndex ? 'bg-blue-50' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {student.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[student.course, student.department, student.yearBatch].filter(Boolean).join(' · ') ||
                      t.receive.registeredStudent}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded tabular-nums">
                  {student.studentId}
                </span>
              </button>
            ))}
          </div>
        )}

        {lookupError && (
          <div className="p-3.5 rounded-lg bg-orange-50 border border-orange-200 flex items-start gap-2.5 text-xs text-orange-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{lookupError}</span>
          </div>
        )}
      </section>

      {/* Identified Student & Parcel History */}
      {selectedStudent && (
        <section className="space-y-5">
          {/* Student Header */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-bold text-slate-900 font-display">
                      {selectedStudent.name}
                    </h2>
                    <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded tabular-nums">
                      {selectedStudent.studentId}
                    </span>
                    {selectedStudent.isActive === false && (
                      <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                        {t.students.inactiveBadge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {[
                      selectedStudent.course,
                      selectedStudent.department,
                      selectedStudent.yearBatch ? `${selectedStudent.yearBatch}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || t.receive.registeredStudent}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="text-xs text-slate-500">{t.retrieve.pendingLabel}</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      pendingParcels.length > 0 ? 'text-orange-600' : 'text-emerald-600'
                    }`}
                  >
                    {pendingParcels.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStudentBadge((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  {showStudentBadge ? t.retrieve.hideId : t.retrieve.showId}
                </button>
              </div>
            </div>

            {showStudentBadge && (
              <div className="mt-5 pt-5 border-t border-slate-200">
                <BarcodeDisplay student={selectedStudent} compact />
              </div>
            )}
          </div>

          {/* Latest 10 Parcels */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 font-display">
                {interpolate(t.retrieve.historyTitle, { count: studentParcels.length })}
              </h3>

              {pendingParcels.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setConfirmAllOpen(true)}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4" />
                  {interpolate(t.retrieve.collectAllBtn, { count: pendingParcels.length })}
                </button>
              )}
            </div>

            {studentParcels.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {interpolate(t.retrieve.noParcelsForStudent, { name: selectedStudent.name })}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4 whitespace-nowrap">{t.table.parcelCode}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t.table.courierName}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t.table.receivedAt}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t.table.status}</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">{t.table.handover}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {studentParcels.map((parcel) => {
                      const isArmed = armedParcelId === parcel.parcelId;
                      const isBusy = collectingId === parcel.parcelId;

                      return (
                        <tr
                          key={parcel.parcelId}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {parcel.parcelCode}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                            {parcel.courierName}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTime(parcel.receivedAt)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusBadge status={parcel.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {parcel.status === 'NOT_COLLECTED' ? (
                              isArmed ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleInlineCollectConfirm(parcel)}
                                    className="inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                                  >
                                    {isBusy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    )}
                                    {t.retrieve.confirmHandover}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setArmedParcelId(null)}
                                    className="px-3 min-h-[40px] text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                                  >
                                    {t.retrieve.cancel}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={Boolean(collectingId)}
                                  onClick={() => setArmedParcelId(parcel.parcelId)}
                                  className="inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {t.retrieve.markCollected}
                                </button>
                              )
                            ) : (
                              <div className="text-xs text-slate-500">
                                {formatDateTime(parcel.collectedAt)}
                                {parcel.collectedBy ? ` · ${parcel.collectedBy}` : ''}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Confirmation Dialog for Batch Collect All Pending */}
      {confirmAllOpen && selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 font-display">
              {t.retrieve.confirmBatchTitle}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {interpolate(t.retrieve.confirmBatchBody, {
                count: pendingParcels.length,
                name: selectedStudent.name,
                id: selectedStudent.studentId,
              })}
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 space-y-1">
              {pendingParcels.map((p) => (
                <div key={p.parcelId}>
                  {p.parcelCode} · {p.courierName}
                </div>
              ))}
            </div>
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={collectingAll}
                onClick={() => setConfirmAllOpen(false)}
                className="px-4 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {t.retrieve.cancel}
              </button>
              <button
                type="button"
                disabled={collectingAll}
                onClick={handleCollectAllPending}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {collectingAll ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t.retrieve.updatingAll}
                  </>
                ) : (
                  <>
                    <CheckCheck className="w-4 h-4" />
                    {interpolate(t.retrieve.collectAllConfirm, { count: pendingParcels.length })}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
