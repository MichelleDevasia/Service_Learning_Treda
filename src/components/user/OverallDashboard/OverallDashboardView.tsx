import { ProfileEditor } from '../../common/ProfileEditor';
import { courseAccessLabel } from '../../../services/courseAccess';
import { LiveCertificateGallery } from './LiveCertificateGallery';
import React, { useState } from 'react';
import {
  Edit3,
  BookOpenCheck,
  Award,
  Download,
  Eye,
  Play,
  X,
  Phone,
  Calendar,
  MapPin,
  GraduationCap,
} from 'lucide-react';
import { useCourseLearning } from '../../../context/CourseLearningContext';
import { authService } from '../../../services/authService';
import type { Course } from '../../../types/course';

interface OverallDashboardViewProps {
  onOpenLearning: (course: Course) => void;
}

export const OverallDashboardView: React.FC<OverallDashboardViewProps> = ({ onOpenLearning }) => {
  const useBackend = authService.isBackendConfigured();
  const {
    userProfile,
    updateUserProfile, acceptSavedProfile,
    courses,
    enrolledCourseIds,
    cancelEnrolment,
    courseProgress,
    calculateCourseProgressPercentage,
    certificates,
  } = useCourseLearning();

  // Edit Profile modal state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [formData, setFormData] = useState({ ...userProfile });
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);

  // Certificate preview modal
  const [previewCert, setPreviewCert] = useState<(typeof certificates)[0] | null>(null);

  const enrolledCourses = courses.filter((c) => enrolledCourseIds.includes(c.id));

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserProfile(formData);
    setProfileSaveSuccess(true);
    setTimeout(() => {
      setProfileSaveSuccess(false);
      setIsEditingProfile(false);
    }, 1200);
  };

  // Demonstration course-wise assessment data
  const ASSESSMENT_RECORDS = [
    {
      courseTitle: 'Certificate in Clinical Addiction Counselling & Relapse Prevention',
      assessments: [
        { name: 'Module 1 Knowledge Check: Neurobiology of Dependence', date: '18 Oct 2026', marks: '3 / 3', pct: 100, status: 'Passed' },
        { name: 'Module 2 Screening & Transtheoretical Model Assessment', date: '25 Oct 2026', marks: '2 / 2', pct: 100, status: 'Passed' },
        { name: 'Module 3 Motivational Interviewing Vignette Evaluation', date: '29 Oct 2026', marks: '—', pct: 0, status: 'Absent / Unattempted' },
        { name: 'Final Comprehensive Clinical Certification Exam', date: '01 Nov 2026', marks: '45 / 50', pct: 90, status: 'Passed with Distinction' },
      ],
    },
    {
      courseTitle: 'Foundations of Cognitive Behavioural Therapy (CBT)',
      assessments: [
        { name: 'Module 1 CBT Cognitive Formulations & Schema Testing', date: '12 Sep 2026', marks: '1 / 1', pct: 100, status: 'Passed' },
        { name: 'Mid-Term Case Conceptualization Practical', date: '20 Sep 2026', marks: '—', pct: 0, status: 'Absent / Rescheduled' },
      ],
    },
  ];

  return (
    <div className="space-y-8 text-left">
      {/* 15.1 PERSONAL INFORMATION COMPONENT */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-teal-950 border-2 border-teal-500/50 text-teal-300 flex items-center justify-center font-bold text-2xl shadow-inner shrink-0">
              {userProfile.name.charAt(0)}
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-teal-400 block">
                Learner Profile • Account Settings
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                {userProfile.name}
              </h2>
              <span className="text-xs text-slate-400">{userProfile.email}</span>
            </div>
          </div>

          <button
            onClick={() => {
              setFormData({ ...userProfile });
              setIsEditingProfile(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-teal-600 text-teal-300 hover:text-white text-xs font-semibold cursor-pointer transition-colors border border-slate-700 self-start sm:self-auto"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Profile</span>
          </button>
        </div>

        {/* Profile Attributes Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6 text-xs text-slate-300">
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
              <Phone className="w-3 h-3 text-teal-400" /> Phone Number
            </span>
            <span className="font-semibold text-white block truncate">{userProfile.phone}</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-amber-400" /> Date of Birth
            </span>
            <span className="font-semibold text-white block truncate">{userProfile.dateOfBirth}</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
              <MapPin className="w-3 h-3 text-rose-400" /> Residence Location
            </span>
            <span className="font-semibold text-white block truncate">{userProfile.address}</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
              <GraduationCap className="w-3 h-3 text-blue-400" /> Academic Qualification
            </span>
            <span className="font-semibold text-white block truncate">{userProfile.qualification}</span>
          </div>
        </div>
      </div>

      {/* 15.2 ENROLLED COURSES COMPONENT */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white">Your Enrolled Courses</h3>
            <p className="text-xs text-slate-400">
              Pick up where you left off. Clicking Resume returns directly to your active learning environment.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-teal-400">
            {enrolledCourses.length} Active Courses
          </span>
        </div>

        {enrolledCourses.length === 0 ? (
          <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
            You are not currently enrolled in any courses. Browse the Courses Portal to get started.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {enrolledCourses.map((c) => {
              const pct = calculateCourseProgressPercentage(c.id);
              const prog = courseProgress[c.id];
              const isDone = useBackend ? prog?.isCompleted === true : prog?.isCompleted || pct === 100;
              const hasCert = certificates.some((cert) => cert.courseId === c.id);

              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-lg flex flex-col justify-between"
                >
                  <div className="relative aspect-video w-full bg-slate-950">
                    <img src={c.thumbnail} alt={c.title} className="w-full h-full object-cover" />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-black/70 text-white backdrop-blur">
                      {isDone ? 'Completed' : 'In Progress'}
                    </span>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <span className="text-[10px] font-mono text-teal-400 font-bold uppercase">
                        {c.category}
                      </span>
                      <h4 className="text-sm font-bold text-white line-clamp-2 mt-1">
                        {c.title}
                      </h4>
                        {useBackend && <p className="text-xs text-slate-400">
                          {courseAccessLabel(c, Boolean(c.accessExpired))}
                        </p>}
                      <div className="mt-3 space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Progress</span>
                          <span className="font-mono font-bold text-teal-400">{pct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {isDone && prog?.completedAt && (
                          <p className="text-[11px] text-emerald-300 pt-1">
                            Completed on {new Date(prog.completedAt).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                      <button
                        onClick={() => onOpenLearning(c)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors cursor-pointer shadow"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isDone ? 'View Course' : 'Resume Course'}</span>
                      </button>

                      {!isDone && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm(`Cancel your enrolment in "${c.title}"?`)) {
                              await cancelEnrolment(c.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}

                      {hasCert && (
                        <button
                          onClick={() => {
                            const found = certificates.find((cert) => cert.courseId === c.id);
                            if (found) setPreviewCert(found);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>Certificate</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 15.3 ASSESSMENT RESULTS COMPONENT */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white">Course-Wise Assessment Results</h3>
            <p className="text-xs text-slate-400">
              Record of modular knowledge evaluations, practicals, and final comprehensive examinations.
            </p>
          </div>
        </div>

        {useBackend ? (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
            No backend assessment records available yet. Module quizzes and final examinations will appear here once assessment grading is enabled.
          </div>
        ) : (
        <div className="space-y-4">
          {ASSESSMENT_RECORDS.map((rec, i) => (
            <div key={i} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <h4 className="text-xs sm:text-sm font-bold text-teal-300 flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 text-teal-400" />
                <span>{rec.courseTitle}</span>
              </h4>

              <div className="overflow-x-auto rounded-xl border border-slate-850 bg-slate-950">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/80 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3.5 py-2.5">Assessment Item</th>
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Score</th>
                      <th className="px-3.5 py-2.5">Percentage</th>
                      <th className="px-3.5 py-2.5">Evaluation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900 text-slate-300">
                    {rec.assessments.map((a, j) => {
                      const isAbsent = a.status.includes('Absent');
                      return (
                        <tr key={j} className="hover:bg-slate-900/40">
                          <td className="px-3.5 py-2.5 font-medium text-white">{a.name}</td>
                          <td className="px-3.5 py-2.5 text-slate-400 whitespace-nowrap">{a.date}</td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap font-mono">{a.marks}</td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap font-bold text-teal-400">
                            {isAbsent ? '—' : `${a.pct}%`}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isAbsent
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>

      {/* 15.4 CERTIFICATES GALLERY COMPONENT */}
      {useBackend ? <LiveCertificateGallery /> : (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white">Earned Certificates Gallery</h3>
            <p className="text-xs text-slate-400">
              Downloadable verified certificates for completed certification courses.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-teal-400">
            {certificates.length} Verified
          </span>
        </div>

        {certificates.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400 space-y-1">
            <Award className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="font-semibold text-slate-300">No certificates earned yet.</p>
            <p>Complete course modules and pass the final examination to earn your official credential.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {certificates.map((cert) => (
              <div
                key={cert.id}
                className="p-5 rounded-2xl bg-slate-900 border border-teal-700/50 flex flex-col justify-between space-y-4 shadow"
              >
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl bg-teal-950 border border-teal-600 text-teal-300 inline-block">
                    <Award className="w-6 h-6" />
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-white leading-snug">
                    {cert.courseTitle}
                  </h4>
                  <div className="text-[11px] text-slate-400 space-y-0.5">
                    <div>Recipient: <strong className="text-white">{cert.learnerName}</strong></div>
                    <div>Issued: {cert.issueDate}</div>
                    <div className="font-mono text-teal-400 text-[10px]">ID: {cert.certificateNumber}</div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-800">
                  <button
                    onClick={() => setPreviewCert(cert)}
                    className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-teal-400" />
                    <span>Preview</span>
                  </button>

                  <button
                    onClick={() => alert(`Initiating PDF download for: "${cert.courseTitle}"`)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Edit Profile Modal */}
      {isEditingProfile && useBackend && (
        <ProfileEditor client={authService} onSaved={acceptSavedProfile} onClose={() => setIsEditingProfile(false)} />
      )}
      {isEditingProfile && !useBackend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 text-left shadow-2xl relative space-y-4">
            <button
              onClick={() => setIsEditingProfile(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-white">Edit Personal Information</h3>
            <p className="text-xs text-slate-400">
              Update your contact details, address, and academic qualifications. Changes persist in local storage.
            </p>

            {profileSaveSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-700 text-xs text-emerald-200 text-center">
                Profile updated successfully!
              </div>
            ) : (
              <form onSubmit={handleProfileSave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={formData.dateOfBirth}
                      onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Residence Address</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Academic Qualification</label>
                  <input
                    type="text"
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Certificate Preview Modal */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-xl rounded-2xl bg-slate-950 border-4 border-double border-teal-500/60 p-8 text-center shadow-2xl relative">
            <button
              onClick={() => setPreviewCert(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="text-xs font-bold uppercase tracking-widest text-teal-400 block mb-1">
              Certificate of Completion & Professional Competence
            </span>
            <h2 className="text-lg font-extrabold text-white mb-2">
              TREDA BANGALORE ACADEMY
            </h2>

            <p className="text-xs text-slate-400 mb-4">This certifies that</p>
            <h3 className="text-2xl font-serif font-bold text-teal-300 underline decoration-teal-500 underline-offset-8 mb-4">
              {previewCert.learnerName}
            </h3>
            <p className="text-xs text-slate-300 max-w-md mx-auto mb-4">
              has completed all modular lessons, case studies, and final examination for
            </p>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-sm font-bold text-white mb-4">
              {previewCert.courseTitle}
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs text-slate-400 pt-4 border-t border-slate-800">
              <div className="text-left">
                <span className="block text-[10px] uppercase font-bold text-slate-500">Certificate ID</span>
                <span className="font-mono text-slate-200">{previewCert.certificateNumber}</span>
              </div>
              <div className="text-right">
                <span className="block text-[10px] uppercase font-bold text-slate-500">Date of Award</span>
                <span className="text-slate-200">{previewCert.issueDate}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => alert(`Initiating PDF print for: ${previewCert.courseTitle}`)}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
