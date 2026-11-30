import React, { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { StudentRecord, VALIDATION_LIMITS } from '../types';
import {
  isValidBarcodeValue,
  isValidStudentId,
  sanitizeBarcode,
  sanitizeId,
} from '../lib/utils';
import { useTranslation } from '../lib/i18n';

interface StudentFormModalProps {
  open: boolean;
  editingStudent?: StudentRecord | null;
  initialStudentId?: string;
  onClose: () => void;
  onSubmit: (data: {
    studentId: string;
    studentName: string;
    barcodeValue: string;
    course: string;
    department: string;
    yearBatch: string;
    contactNumber: string;
    isActive: boolean;
  }) => Promise<void>;
}

export const StudentFormModal: React.FC<StudentFormModalProps> = ({
  open,
  editingStudent,
  initialStudentId = '',
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation();
  const [studentId, setStudentId] = useState('');
  const [barcodeValue, setBarcodeValue] = useState('');
  const [studentName, setStudentName] = useState('');
  const [course, setCourse] = useState('');
  const [department, setDepartment] = useState('');
  const [yearBatch, setYearBatch] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingStudent) {
        setStudentId(editingStudent.studentId);
        setBarcodeValue(editingStudent.barcodeValue || editingStudent.studentId);
        setStudentName(editingStudent.studentName || editingStudent.name);
        setCourse(editingStudent.course);
        setDepartment(editingStudent.department);
        setYearBatch(editingStudent.yearBatch);
        setContactNumber(editingStudent.contactNumber || '');
        setIsActive(editingStudent.isActive !== false);
      } else {
        setStudentId(initialStudentId);
        setBarcodeValue('');
        setStudentName('');
        setCourse('');
        setDepartment('');
        setYearBatch('');
        setContactNumber('');
        setIsActive(true);
      }
      setError('');
    }
  }, [open, editingStudent, initialStudentId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = sanitizeId(studentId);
    const cleanBarcode = sanitizeBarcode(barcodeValue);

    if (!isValidStudentId(cleanId)) {
      setError(
        'Student ID must be 2–64 characters using only letters, numbers, hyphens (-), or underscores (_).'
      );
      return;
    }
    if (!isValidBarcodeValue(cleanBarcode)) {
      setError(
        'ID Card Barcode Value must be 2–128 characters using letters, numbers, -, _, ., or /.'
      );
      return;
    }
    if (!studentName.trim()) {
      setError('Student full name is required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSubmit({
        studentId: cleanId,
        studentName: studentName.trim().slice(0, VALIDATION_LIMITS.NAME_MAX),
        barcodeValue: cleanBarcode,
        course: course.trim().slice(0, VALIDATION_LIMITS.COURSE_MAX),
        department: department.trim().slice(0, VALIDATION_LIMITS.DEPARTMENT_MAX),
        yearBatch: yearBatch.trim().slice(0, VALIDATION_LIMITS.YEAR_BATCH_MAX),
        contactNumber: contactNumber.trim().slice(0, VALIDATION_LIMITS.CONTACT_MAX),
        isActive,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save student record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            {editingStudent ? t.students.formEditTitle : t.students.formAddTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.students.studentIdLabel} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={studentId}
                disabled={Boolean(editingStudent)}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. IMT2026042"
                maxLength={VALIDATION_LIMITS.STUDENT_ID_MAX}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.students.fullNameLabel} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                maxLength={VALIDATION_LIMITS.NAME_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {t.students.barcodeValueLabel} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={barcodeValue}
              onChange={(e) => setBarcodeValue(e.target.value)}
              placeholder="e.g. BC-IMT-2026042"
              maxLength={VALIDATION_LIMITS.BARCODE_MAX}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              required
            />
            <p className="mt-1 text-[11px] text-slate-500">
              {t.students.barcodeHint}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.students.courseLabel}
              </label>
              <input
                type="text"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g. PGDM"
                maxLength={VALIDATION_LIMITS.COURSE_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.students.deptLabel}
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Marketing"
                maxLength={VALIDATION_LIMITS.DEPARTMENT_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.students.yearLabel}
              </label>
              <input
                type="text"
                value={yearBatch}
                onChange={(e) => setYearBatch(e.target.value)}
                placeholder="e.g. 2026"
                maxLength={VALIDATION_LIMITS.YEAR_BATCH_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.students.contactLabel}
              </label>
              <input
                type="text"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="e.g. +91-9876543210"
                maxLength={VALIDATION_LIMITS.CONTACT_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs font-medium text-slate-700">
              {t.students.activeStatusLabel}
            </span>
          </label>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.retrieve.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editingStudent ? t.students.saveChanges : t.students.addStudent}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
