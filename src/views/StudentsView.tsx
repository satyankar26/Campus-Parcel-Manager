import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Upload,
  QrCode,
  Pencil,
  FileSpreadsheet,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { StudentRecord, UserProfile } from '../types';
import {
  CsvParseResult,
  downloadStudentCsvTemplate,
  extractReadableError,
  parseStudentsCsv,
} from '../lib/utils';
import { interpolate, useTranslation } from '../lib/i18n';
import { importStudentsBatch, saveStudentRecord } from '../services/parcelService';
import { StudentFormModal } from '../components/StudentFormModal';
import { BarcodeDisplay } from '../components/BarcodeDisplay';

interface StudentsViewProps {
  user: UserProfile;
  students: StudentRecord[];
  loading: boolean;
  onRetrieveStudent: (studentId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  user,
  students,
  loading,
  onRetrieveStudent,
  onNotify,
}) => {
  const { t } = useTranslation();
  const isAdmin = user.role === 'ADMIN';
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [barcodeStudent, setBarcodeStudent] = useState<StudentRecord | null>(null);

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState<CsvParseResult | null>(null);
  const [importing, setImporting] = useState(false);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.studentId.toLowerCase().includes(q) ||
        (s.barcodeValue || '').toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.course.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.yearBatch.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const handleSaveStudent = async (data: {
    studentId: string;
    studentName: string;
    barcodeValue: string;
    course: string;
    department: string;
    yearBatch: string;
    contactNumber: string;
    isActive: boolean;
  }) => {
    const isNew = !editingStudent;
    await saveStudentRecord({ student: data, isNew, actor: user });
    onNotify(
      'success',
      isNew ? t.receive.toastStudentAddedTitle : t.students.saveChanges,
      `${data.studentName} (${data.studentId})`
    );
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setCsvPreview(parseStudentsCsv(text));
  };

  const handleRunCsvImport = async () => {
    if (!csvPreview || csvPreview.validRows.length === 0 || importing) return;
    setImporting(true);
    try {
      const res = await importStudentsBatch({
        rows: csvPreview.validRows,
        existingStudents: students,
        actor: user,
      });
      onNotify(
        'success',
        t.students.csvModalTitle,
        `${res.created} / ${res.updated}`
      );
      setCsvModalOpen(false);
      setCsvText('');
      setCsvPreview(null);
    } catch (err) {
      onNotify('error', t.students.csvModalTitle, extractReadableError(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.students.searchPlaceholder}
            className="w-full pl-10 pr-4 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCsvText('');
                  setCsvPreview(null);
                  setCsvModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 min-h-[42px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {t.students.importCsv}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStudent(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 min-h-[42px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {t.students.addStudent}
              </button>
            </>
          )}
        </div>
      </section>

      {/* Directory Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            {interpolate(t.students.directoryCount, { count: filteredStudents.length })}
          </span>
          {!isAdmin && (
            <span className="text-xs text-slate-400">
              {t.students.viewOnlyNotice}
            </span>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, idx) => (
              <div key={idx} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {searchQuery ? t.students.noMatches : t.students.noStudentsYet}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {searchQuery
                ? t.students.tryAnother
                : isAdmin
                ? t.students.addOrImportHint
                : t.students.askAdminHint}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.studentId}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.studentName}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.courseDept}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.yearBatch}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.table.contactNumber}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t.table.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((student) => (
                  <tr
                    key={student.studentId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {student.studentId}
                      </div>
                      {student.barcodeValue && student.barcodeValue !== student.studentId && (
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {student.barcodeValue}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRetrieveStudent(student.studentId)}
                          className="hover:text-blue-600 transition-colors cursor-pointer"
                        >
                          {student.name}
                        </button>
                        {student.isActive === false && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-600 border border-slate-200">
                            {t.students.inactiveBadge}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {[student.course, student.department].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {student.yearBatch || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {student.contactNumber || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBarcodeStudent(student)}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 text-blue-600" />
                          {t.students.barcodeQrBtn}
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudent(student);
                              setFormOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {t.students.editBtn}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <StudentFormModal
        open={formOpen}
        editingStudent={editingStudent}
        onClose={() => {
          setFormOpen(false);
          setEditingStudent(null);
        }}
        onSubmit={handleSaveStudent}
      />

      {barcodeStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <div>
                <h3 className="text-base font-semibold text-slate-900 font-display">
                  {t.students.cardModalTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  {t.students.encodesId}{' '}
                  <span className="font-mono">{barcodeStudent.barcodeValue || barcodeStudent.studentId}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBarcodeStudent(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                aria-label="Close barcode dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-base font-bold text-slate-900 font-display">
                    {barcodeStudent.name}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {[barcodeStudent.course, barcodeStudent.department, barcodeStudent.yearBatch]
                      .filter(Boolean)
                      .join(' · ') || t.receive.registeredStudent}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-lg tabular-nums">
                  {barcodeStudent.studentId}
                </span>
              </div>

              <BarcodeDisplay student={barcodeStudent} />
            </div>
          </div>
        </div>
      )}

      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-semibold text-slate-900 font-display">
                  {t.students.csvModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                aria-label="Close CSV import"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <span className="text-slate-600">
                  {t.students.csvRequiredCols}{' '}
                  <code className="font-mono text-slate-900">studentId, name</code>
                </span>
                <button
                  type="button"
                  onClick={downloadStudentCsvTemplate}
                  className="text-blue-600 font-semibold hover:underline cursor-pointer shrink-0"
                >
                  {t.students.downloadTemplate}
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.students.uploadCsvFile}
                </label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-white file:text-slate-700 hover:file:bg-slate-50 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.students.pasteCsvLabel}
                </label>
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCsvText(val);
                    setCsvPreview(val.trim() ? parseStudentsCsv(val) : null);
                  }}
                  placeholder="studentId,name,course,department,yearBatch,contactNumber&#10;STU2026010,Riya Sen,B.Tech,Computer Science,2026,+91-9810000010"
                  className="w-full p-3 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              {csvPreview && (
                <div className="space-y-2">
                  {csvPreview.validRows.length > 0 && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {interpolate(t.students.readyToImport, {
                          count: csvPreview.validRows.length,
                        })}
                      </span>
                    </div>
                  )}
                  {csvPreview.errors.length > 0 && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 space-y-1 max-h-28 overflow-y-auto">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {interpolate(t.students.validationIssues, {
                          count: csvPreview.errors.length,
                        })}
                      </div>
                      {csvPreview.errors.map((err, i) => (
                        <div key={i}>{err}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCsvModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  {t.retrieve.cancel}
                </button>
                <button
                  type="button"
                  disabled={!csvPreview || csvPreview.validRows.length === 0 || importing}
                  onClick={handleRunCsvImport}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {interpolate(t.students.importCountBtn, {
                    count: csvPreview?.validRows.length || 0,
                  })}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
