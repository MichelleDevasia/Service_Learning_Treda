import React, { useState } from 'react';
import {
  Trophy,
  Award,
  MessageSquare,
  TrendingUp,
  Download,
  Eye,
  Calendar,
  X,
} from 'lucide-react';
import {
  STUDENT_TEACHER_REMARKS,
  STUDENT_CERTIFICATIONS,
  STUDENT_EXAM_RESULTS,
} from '../../../data/studentData';

import { useCourseLearning } from '../../../context/CourseLearningContext';
import { downloadCourseCertificate } from '../../../services/certificateService';
import { ExamPortalView } from '../ExamPortal/ExamPortalView';
import { authService } from '../../../services/authService';

export const AchievementView: React.FC = () => authService.isBackendConfigured()
  ? <LiveAchievementView />
  : <DemoAchievementView />;

function LiveAchievementView() {
  const { certificates } = useCourseLearning();
  const [downloadError, setDownloadError] = useState('');

  return (
    <div className="space-y-6 text-left">
      <ExamPortalView resultsOnly />
      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-lg font-bold text-white">Course certificates</h2>
        {downloadError && <p role="alert" className="text-rose-300">{downloadError}</p>}
        {!certificates.length && <p className="text-sm text-slate-400">No course certificates to display.</p>}
        {certificates.map((certificate) => (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3" key={certificate.id}>
            <p className="text-sm font-semibold text-slate-200">{certificate.courseTitle}</p>
            <div className="flex items-center gap-3 text-sm text-emerald-300">
              <a className="underline" href={'/certificates/verify/' + certificate.id}>Verify</a>
              <button type="button" className="rounded-lg bg-slate-800 px-3 py-1.5" onClick={() => {
                setDownloadError('');
                void downloadCourseCertificate(certificate.courseId, certificate.id)
                  .catch((err: Error) => setDownloadError(err.message));
              }}>Download PDF</button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

const DemoAchievementView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'results' | 'certifications' | 'remarks'>('results');
  const [previewCert, setPreviewCert] = useState<(typeof STUDENT_CERTIFICATIONS)[0] | null>(null);

  // Compute stats
  const totalMarksEarned = STUDENT_EXAM_RESULTS.reduce((acc, r) => acc + r.marksObtained, 0);
  const totalMaxMarks = STUDENT_EXAM_RESULTS.reduce((acc, r) => acc + r.maxMarks, 0);
  const cumulativeAverage = Math.round((totalMarksEarned / totalMaxMarks) * 100);

  return (
    <div className="space-y-6 text-left">
      {/* Top Banner */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Trophy className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Academic Achievement & Performance Dashboard
              </h1>
              <p className="text-xs text-slate-400">
                Transcripts, verified institutional credentials, and faculty supervision evaluations.
              </p>
            </div>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start md:self-auto">
          {[
            { id: 'results', label: 'Academic Results', icon: <TrendingUp className="w-3.5 h-3.5" /> },
            { id: 'certifications', label: 'Certifications', icon: <Award className="w-3.5 h-3.5" /> },
            { id: 'remarks', label: 'Teacher Remarks', icon: <MessageSquare className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as 'results' | 'certifications' | 'remarks')}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* TAB A: ACADEMIC RESULTS */}
      {activeTab === 'results' && (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Cumulative Average
              </span>
              <span className="text-xl sm:text-2xl font-extrabold text-emerald-400 block mt-1">
                {cumulativeAverage}%
              </span>
              <span className="text-[10px] text-slate-400">Distinction Standing</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Credits Completed
              </span>
              <span className="text-xl sm:text-2xl font-extrabold text-white block mt-1">
                24 ECTS
              </span>
              <span className="text-[10px] text-slate-400">Semester 1 Finalized</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Field Practicum Viva
              </span>
              <span className="text-xl sm:text-2xl font-extrabold text-teal-300 block mt-1">
                92 / 100
              </span>
              <span className="text-[10px] text-slate-400">Grade O (Outstanding)</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Evaluations Recorded
              </span>
              <span className="text-xl sm:text-2xl font-extrabold text-white block mt-1">
                {STUDENT_EXAM_RESULTS.length} Papers
              </span>
              <span className="text-[10px] text-slate-400">Zero backlogs</span>
            </div>
          </div>

          {/* Subject-Wise Performance Visualization Bars */}
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h3 className="text-sm font-bold text-white">
              Subject-Wise Performance Distribution
            </h3>

            <div className="space-y-3">
              {STUDENT_EXAM_RESULTS.map((res) => {
                const pct = Math.round((res.marksObtained / res.maxMarks) * 100);
                return (
                  <div key={res.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200 font-semibold truncate max-w-[280px] sm:max-w-md">
                        {res.subjectCode}: {res.subjectName}
                      </span>
                      <span className="font-mono font-bold text-emerald-400">
                        {res.marksObtained}/{res.maxMarks} ({pct}%)
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB B: CERTIFICATIONS */}
      {activeTab === 'certifications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Official Certifications & University Diplomas
              </span>
              <p className="text-xs text-slate-400">
                Verified micro-credentials issued for concurrent fieldwork, crisis response, and therapeutic practice.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STUDENT_CERTIFICATIONS.map((cert) => (
              <div
                key={cert.id}
                className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-700/50 text-emerald-400 inline-block">
                    <Award className="w-6 h-6" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-white leading-snug">
                    {cert.courseName}
                  </h3>
                  <div className="text-[11px] text-slate-400 space-y-0.5">
                    <div>Issued by: <strong className="text-slate-300">{cert.issuingOrganization}</strong></div>
                    <div>Date: {cert.completionDate}</div>
                    <div className="font-mono text-emerald-400 text-[10px]">ID: {cert.certificateId}</div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-800">
                  <button
                    onClick={() => setPreviewCert(cert)}
                    className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    <span>View Certificate</span>
                  </button>
                  <button
                    onClick={() => alert(`Downloading verified certificate: "${cert.courseName}" (PDF)`)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-400 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB C: TEACHER REMARKS */}
      {activeTab === 'remarks' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-800/40 text-xs text-emerald-200">
            Confidential qualitative evaluations and observations uploaded by clinical faculty and agency supervisors.
          </div>

          <div className="space-y-4">
            {STUDENT_TEACHER_REMARKS.map((rem) => (
              <div
                key={rem.id}
                className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {rem.teacherName}
                    </h3>
                    <span className="text-xs text-slate-400">
                      {rem.designation} • <strong className="text-emerald-400">{rem.subjectName}</strong>
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1 self-start sm:self-auto">
                    <Calendar className="w-3.5 h-3.5" /> {rem.date}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed italic bg-slate-950/60 p-4 rounded-xl border border-slate-850">
                  &ldquo;{rem.feedback}&rdquo;
                </p>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {rem.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Certificate Preview Modal */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900 border-2 border-emerald-700/60 shadow-2xl p-8 text-center relative">
            <button
              onClick={() => setPreviewCert(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400 block mb-1">
              Certificate of Academic & Clinical Competence
            </span>
            <h2 className="text-lg font-extrabold text-white mb-2">
              TREDA BANGALORE & AFFILIATED UNIVERSITIES
            </h2>
            <p className="text-xs text-slate-400 mb-6">
              This is to officially certify that
            </p>

            <h3 className="text-2xl font-serif font-bold text-white underline decoration-emerald-500 underline-offset-8 mb-4">
              Priya Sharma
            </h3>

            <p className="text-xs text-slate-300 max-w-md mx-auto mb-4 leading-relaxed">
              has satisfactorily completed all rigorous academic coursework and field practicum requirements for
            </p>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-bold text-sm text-emerald-300 mb-4">
              {previewCert.courseName}
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs text-slate-400 pt-4 border-t border-slate-800">
              <div className="text-left">
                <span className="block text-[10px] uppercase font-bold text-slate-500">Certificate No.</span>
                <span className="font-mono text-slate-200">{previewCert.certificateId}</span>
              </div>
              <div className="text-right">
                <span className="block text-[10px] uppercase font-bold text-slate-500">Date of Award</span>
                <span className="text-slate-200">{previewCert.completionDate}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => alert(`Initiating PDF print for: ${previewCert.courseName}`)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                Download Official Certificate (PDF)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
