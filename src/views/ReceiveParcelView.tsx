import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  UserPlus,
  CheckCircle2,
  Clock,
  Loader2,
  PackageCheck,
  X,
} from 'lucide-react';
import {
  CourierRecord,
  StudentRecord,
  UserProfile,
  VALIDATION_LIMITS,
} from '../types';
import { CourierMark } from '../components/CourierBadge';
import { StudentFormModal } from '../components/StudentFormModal';
import {
  extractReadableError,
  formatDateTime,
  formatParcelCode,
  getTodayDateKey,
} from '../lib/utils';
import { interpolate, useTranslation } from '../lib/i18n';
import { registerParcelAtomic, saveStudentRecord } from '../services/parcelService';

interface ReceiveParcelViewProps {
  user: UserProfile;
  students: StudentRecord[];
  couriers: CourierRecord[];
  todayCounterLastNumber: number;
  campusId?: string;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const ReceiveParcelView: React.FC<ReceiveParcelViewProps> = ({
  user,
  students,
  couriers,
  todayCounterLastNumber,
  campusId,
  onNotify,
}) => {
  const { t } = useTranslation();
  const [studentQuery, setStudentQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [selectedCourier, setSelectedCourier] = useState<CourierRecord | null>(null);
  const [customCourierName, setCustomCourierName] = useState('');
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState<{
    parcelCode: string;
    studentName: string;
    studentId: string;
    courierName: string;
  } | null>(null);

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const studentInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    studentInputRef.current?.focus();
    const timer = setInterval(() => setCurrentTime(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const todayKey = getTodayDateKey(currentTime);
  const nextProjectedCode = formatParcelCode(todayKey, todayCounterLastNumber + 1);

  const activeCouriers = useMemo(
    () =>
      couriers
        .filter((c) => c.active)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [couriers]
  );

  useEffect(() => {
    if (selectedCourier) {
      const updated = activeCouriers.find((c) => c.courierId === selectedCourier.courierId);
      if (updated && updated !== selectedCourier) {
        setSelectedCourier(updated);
      }
    }
  }, [activeCouriers, selectedCourier]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.isActive !== false),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return activeStudents.slice(0, 12);
    return activeStudents
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          (s.barcodeValue || '').toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [activeStudents, studentQuery]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [studentQuery]);

  const handleSelectStudent = (student: StudentRecord) => {
    setSelectedStudent(student);
    setStudentQuery(`${student.name} (${student.studentId})`);
    setDropdownOpen(false);
    setFormError('');
  };

  const handleClearStudent = () => {
    setSelectedStudent(null);
    setStudentQuery('');
    setDropdownOpen(true);
    setTimeout(() => studentInputRef.current?.focus(), 0);
  };

  const handleStudentKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (selectedStudent) return;
    if (!dropdownOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setDropdownOpen(true);
      return;
    }
    if (!dropdownOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredStudents.length === 0 ? 0 : (prev + 1) % filteredStudents.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredStudents.length === 0
          ? 0
          : (prev - 1 + filteredStudents.length) % filteredStudents.length
      );
    } else if (e.key === 'Enter') {
      const q = studentQuery.trim().toLowerCase();
      const exactBarcodeOrId = q
        ? activeStudents.find(
            (s) =>
              (s.barcodeValue || '').toLowerCase() === q ||
              s.studentId.toLowerCase() === q
          )
        : undefined;
      if (exactBarcodeOrId) {
        e.preventDefault();
        handleSelectStudent(exactBarcodeOrId);
      } else if (filteredStudents.length > 0) {
        e.preventDefault();
        handleSelectStudent(filteredStudents[highlightedIndex] || filteredStudents[0]);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const handleAddInlineStudent = async (data: {
    studentId: string;
    studentName: string;
    barcodeValue: string;
    course: string;
    department: string;
    yearBatch: string;
    contactNumber: string;
    isActive: boolean;
  }) => {
    await saveStudentRecord({ student: data, isNew: true, actor: user, campusId });
    const createdStub: StudentRecord = {
      studentId: data.studentId,
      studentName: data.studentName,
      name: data.studentName,
      barcodeValue: data.barcodeValue,
      course: data.course,
      department: data.department,
      yearBatch: data.yearBatch,
      contactNumber: data.contactNumber,
      isActive: data.isActive,
      campusId,
      createdAt: null as unknown as StudentRecord['createdAt'],
      updatedAt: null as unknown as StudentRecord['updatedAt'],
      createdBy: user.uid,
    };
    if (data.isActive) {
      setSelectedStudent(createdStub);
      setStudentQuery(`${createdStub.name} (${createdStub.studentId})`);
    }
    setDropdownOpen(false);
    onNotify(
      'success',
      t.receive.toastStudentAddedTitle,
      interpolate(t.receive.toastStudentAddedDesc, { name: data.studentName, id: data.studentId })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittingRef.current) return;

    if (!selectedStudent) {
      setFormError(t.receive.errSelectStudent);
      studentInputRef.current?.focus();
      return;
    }
    if (!selectedCourier) {
      setFormError(t.receive.errSelectCourier);
      return;
    }
    if (selectedCourier.isOther && !customCourierName.trim()) {
      setFormError(t.receive.errCustomCourier);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setFormError('');

    try {
      const resolvedCourierName = selectedCourier.isOther
        ? customCourierName.trim()
        : selectedCourier.name;

      const result = await registerParcelAtomic({
        student: selectedStudent,
        courier: selectedCourier,
        customCourierName: customCourierName.trim(),
        campusId,
        actor: user,
      });

      setLastSubmitted({
        parcelCode: result.parcelCode,
        studentName: selectedStudent.name,
        studentId: selectedStudent.studentId,
        courierName: resolvedCourierName,
      });

      setSelectedStudent(null);
      setStudentQuery('');
      setDropdownOpen(false);
      onNotify(
        'success',
        interpolate(t.receive.toastAssignedTitle, { code: result.parcelCode }),
        interpolate(t.receive.toastAssignedDesc, {
          code: result.parcelCode,
          name: selectedStudent.name,
        })
      );
      setTimeout(() => studentInputRef.current?.focus(), 50);
    } catch (err) {
      const msg = extractReadableError(err);
      setFormError(msg || t.receive.toastFailedTitle);
      onNotify('error', t.receive.toastFailedTitle, msg);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Assigned Code Banner */}
      {lastSubmitted && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <PackageCheck className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-emerald-800">
                {t.receive.writeCodePrompt}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-bold font-mono text-slate-900 tabular-nums tracking-tight">
                  {lastSubmitted.parcelCode}
                </span>
                <span className="text-sm font-medium text-slate-700">
                  {lastSubmitted.studentName} ({lastSubmitted.studentId}) · {lastSubmitted.courierName}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastSubmitted(null)}
            className="self-start sm:self-center p-2 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
            aria-label="Dismiss assigned code banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Next Available Code Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {t.receive.nextCodeLabel}
          </p>
          <p className="mt-1 text-3xl sm:text-4xl font-bold font-mono text-blue-600 tabular-nums tracking-tight">
            {nextProjectedCode}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span className="tabular-nums">{formatDateTime(currentTime)}</span>
          </div>
          <div>
            {t.receive.statusOnSave}{' '}
            <span className="font-semibold text-orange-700">
              {t.status.notCollected}
            </span>
          </div>
        </div>
      </div>

      {/* Fast Intake Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        {formError && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {formError}
          </div>
        )}

        {/* Step 1: Auto-Focused Student Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-sm font-semibold text-slate-900">
              {t.receive.step1Title} <span className="text-red-500">*</span>
            </label>
            {user.role === 'ADMIN' ? (
              <button
                type="button"
                onClick={() => setStudentModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {t.receive.addNewStudent}
              </button>
            ) : (
              <span className="text-xs text-slate-400">
                {t.receive.enterHint}
              </span>
            )}
          </div>

          <div className="relative">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                ref={studentInputRef}
                type="text"
                value={studentQuery}
                onFocus={() => setDropdownOpen(true)}
                onKeyDown={handleStudentKeyDown}
                onChange={(e) => {
                  setStudentQuery(e.target.value);
                  setSelectedStudent(null);
                  setDropdownOpen(true);
                }}
                placeholder={t.receive.searchPlaceholder}
                className="w-full pl-10 pr-10 min-h-[46px] text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              {(studentQuery || selectedStudent) && (
                <button
                  type="button"
                  onClick={handleClearStudent}
                  className="absolute right-3 p-1.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                  aria-label="Clear student selection"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {dropdownOpen && !selectedStudent && (
              <div className="absolute z-20 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
                {filteredStudents.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    {t.receive.noStudentMatch} &ldquo;{studentQuery}&rdquo;.
                    {user.role === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false);
                          setStudentModalOpen(true);
                        }}
                        className="block mx-auto mt-2 text-blue-600 font-semibold hover:underline cursor-pointer"
                      >
                        {t.receive.registerThisStudent}
                      </button>
                    )}
                  </div>
                ) : (
                  filteredStudents.map((s, idx) => {
                    const highlighted = idx === highlightedIndex;
                    return (
                      <button
                        key={s.studentId}
                        type="button"
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => handleSelectStudent(s)}
                        className={`w-full px-4 min-h-[46px] py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          highlighted ? 'bg-blue-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {s.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {[s.course, s.department, s.yearBatch].filter(Boolean).join(' · ') ||
                              t.receive.registeredStudent}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded tabular-nums shrink-0">
                          {s.studentId}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {selectedStudent && (
            <div className="mt-2 p-3 rounded-lg bg-blue-50/80 border border-blue-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="text-xs text-slate-700 truncate">
                  <strong className="text-slate-900">{selectedStudent.name}</strong>{' '}
                  <span className="font-mono text-slate-600">({selectedStudent.studentId})</span>
                  {selectedStudent.department && ` · ${selectedStudent.department}`}
                </div>
              </div>
              <button
                type="button"
                onClick={handleClearStudent}
                className="text-xs font-semibold text-blue-700 hover:underline shrink-0 cursor-pointer"
              >
                {t.receive.changeBtn}
              </button>
            </div>
          )}
        </div>

        {/* Step 2: 1-Click Courier Cards */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-sm font-semibold text-slate-900">
              {t.receive.step2Title} <span className="text-red-500">*</span>
            </label>
            {selectedCourier && (
              <span className="text-xs text-slate-500">
                {t.receive.staysSelectedNote}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {activeCouriers.map((courier) => {
              const isSelected = selectedCourier?.courierId === courier.courierId;
              return (
                <button
                  key={courier.courierId}
                  type="button"
                  onClick={() => {
                    setSelectedCourier(courier);
                    setFormError('');
                  }}
                  className={`p-3.5 min-h-[62px] rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <CourierMark courier={courier} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {courier.name}
                    </p>
                    {isSelected && (
                      <p className="text-[11px] font-semibold text-blue-700">
                        {t.receive.activeBadge}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedCourier?.isOther && (
            <div className="pt-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.receive.customCourierLabel} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={customCourierName}
                onChange={(e) => setCustomCourierName(e.target.value)}
                maxLength={VALIDATION_LIMITS.CUSTOM_COURIER_MAX}
                placeholder={t.receive.customCourierPlaceholder}
                className="w-full px-3.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                required
              />
            </div>
          )}
        </div>

        {/* Submit Action */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-xs text-slate-500">
            {interpolate(t.receive.lockNote, { code: nextProjectedCode })}
          </p>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-7 min-h-[48px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t.receive.savingBtn}
              </>
            ) : (
              <>
                <PackageCheck className="w-4 h-4" />
                {t.receive.submitBtn}
              </>
            )}
          </button>
        </div>
      </form>

      <StudentFormModal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        onSubmit={handleAddInlineStudent}
      />
    </div>
  );
};
