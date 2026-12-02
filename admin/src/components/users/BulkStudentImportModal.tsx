import React, { useState } from 'react';
import { UploadCloud, FileSpreadsheet, ShieldAlert, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';

interface BulkRowError {
  rowNumber: number;
  email?: string | null;
  studentId?: string | null;
  error: string;
}

interface BulkImportSummary {
  dryRun: boolean;
  totalRows: number;
  validRows: number;
  createdCount: number;
  errorCount: number;
  errors: BulkRowError[];
  emailSentCount?: number;
  emailFailedCount?: number;
  emailWarning?: string | null;
}

interface BulkStudentImportModalProps {
  onClose: () => void;
  onImported: (message: string, warning?: string | null) => void;
}

export const BulkStudentImportModal: React.FC<BulkStudentImportModalProps> = ({
  onClose,
  onImported,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<BulkImportSummary | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runImport = async (dryRun: boolean) => {
    if (!selectedFile) {
      setError('Please select a .csv or .xlsx file first.');
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await adminAuthService.request<BulkImportSummary>(
        `/api/v1/admin/users/students/bulk-import?dry_run=${dryRun ? 'true' : 'false'}`,
        {
          method: 'POST',
          body: formData,
        }
      );

      if (dryRun) {
        setPreview(res);
        setConfirmed(false);
      } else {
        onImported(
          `Imported ${res.createdCount} student account(s) (${res.errorCount} skipped). Emails sent: ${res.emailSentCount ?? 0}.`,
          res.emailWarning
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl text-left">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Bulk Student Provisioning (CSV / XLSX)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Required columns: <code className="text-amber-300 font-mono">full_name, email, username, student_id</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* File Picker */}
        <label className="block p-4 rounded-2xl border border-dashed border-slate-700 hover:border-amber-500/60 bg-slate-950/70 cursor-pointer transition-colors mb-4">
          <div className="flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-amber-400 shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-white">
                {selectedFile ? selectedFile.name : 'Choose a .csv or .xlsx student roster'}
              </div>
              <div className="text-slate-500 mt-0.5">
                Max 5 MB • Runs server-side validation preview before creating accounts
              </div>
            </div>
          </div>
          <input
            type="file"
            accept=".csv,.xlsx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              setSelectedFile(file);
              setPreview(null);
              setConfirmed(false);
              setError(null);
            }}
          />
        </label>

        {/* Preview Summary */}
        {preview && (
          <div className="space-y-3 mb-4">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-slate-400">Total Rows</div>
                <div className="text-base font-bold text-white">{preview.totalRows}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-800/50">
                <div className="text-emerald-400">Valid Rows</div>
                <div className="text-base font-bold text-emerald-300">{preview.validRows}</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-800/50">
                <div className="text-rose-400">Invalid / Duplicates</div>
                <div className="text-base font-bold text-rose-300">{preview.errorCount}</div>
              </div>
            </div>

            {preview.errors.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-[11px] space-y-1.5">
                <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Row-level validation errors (invalid rows will not be imported):</span>
                </div>
                {preview.errors.map((errItem, idx) => (
                  <div key={idx} className="text-slate-300 border-t border-slate-800/80 pt-1">
                    <span className="font-mono text-rose-400">Row {errItem.rowNumber}</span>
                    {errItem.studentId ? ` (${errItem.studentId})` : ''}
                    {errItem.email ? ` [${errItem.email}]` : ''}: {errItem.error}
                  </div>
                ))}
              </div>
            )}

            {preview.validRows > 0 && (
              <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-950 text-amber-500"
                />
                <span>
                  I confirm creating <strong>{preview.validRows}</strong> verified-pending student account(s) and sending activation emails.
                </span>
              </label>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!selectedFile || isLoading}
            onClick={() => runImport(true)}
            className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-amber-300 text-xs font-bold border border-slate-700 cursor-pointer"
          >
            {isLoading && !preview ? 'Validating...' : 'Preview / Validate File'}
          </button>

          {preview && preview.validRows > 0 && (
            <button
              type="button"
              disabled={!confirmed || isLoading}
              onClick={() => runImport(false)}
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isLoading ? 'Importing...' : `Import ${preview.validRows} Students`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
