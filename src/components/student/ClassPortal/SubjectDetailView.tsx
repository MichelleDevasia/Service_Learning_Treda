import { ProtectedVideoPlayer } from './ProtectedVideoPlayer';
import { useVideoWatchPolicy } from '../../../hooks/useVideoWatchPolicy';
import { useStudentText } from '../../../i18n/useStudentText';
import React, { useState } from 'react';
import {
  ArrowLeft,
  Video,
  FileText,
  FolderGit2,
  BookMarked,
  FileQuestion,
  MessageSquare,
  History,
  Network,
  Play,
  Download,
  Eye,
  Upload,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  FileCheck,
  X,
} from 'lucide-react';
import type { Subject, SubjectResourceCategory } from '../../../types/student';
import { authService } from '../../../services/authService';
import { downloadAuthenticatedFile } from '../../../services/browserDownload';
import { CourseDiscussionForum } from '../../common/CourseDiscussionForum';
import { SubjectMindMap } from './SubjectMindMap';
import { StudentAssessmentsPanel } from './StudentAssessmentsPanel';
import { useStudentPortal } from '../../../context/StudentPortalContext';

const discussionRequest = authService.request.bind(authService);
const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

interface SubjectDetailViewProps {
  subject: Subject;
  onBack: () => void;
  highlightedQuizId?: string;
  initialCategory?: SubjectResourceCategory;
}

export const SubjectDetailView: React.FC<SubjectDetailViewProps> = ({
  subject,
  onBack,
  highlightedQuizId,
  initialCategory = 'videos',
}) => {
  const ui = useStudentText();
  const connected = authService.isBackendConfigured();
  const { submitStudentAssignment, studentSubmissions } = useStudentPortal();

  const [activeCategory, setActiveCategory] = useState<SubjectResourceCategory>(initialCategory);
  const [showMindMap, setShowMindMap] = useState(false);

  // Video Player state
  const [videoId, setVideoId] = useState<string>();
  const activeVideo = subject.videos.find((video) => video.id === videoId) || subject.videos[0];
  const policy = useVideoWatchPolicy(subject.id + ':' + activeVideo?.id);
  const [finished, setFinished] = useState<string[]>([]);
  const videoKey = (item: typeof activeVideo) => subject.id + ':' + item.id + ':' + item.contentVersion;
  const completed = (item: typeof activeVideo) => !!item.videoCompleted || finished.includes(videoKey(item));
  const locked = (item: typeof activeVideo) => policy.mandatoryWatchEnabled &&
    subject.videos.slice(0, subject.videos.indexOf(item)).some(previous => !completed(previous));
  const [fileError, setFileError] = useState('');

  async function openMaterial(url: string, filename: string) {
    setFileError('');
    if (!url.startsWith('/api/')) {
      if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer');
      else setFileError('This material has an invalid link.');
      return;
    }
    try {
      await downloadAuthenticatedFile(url, filename);
    } catch (err) {
      setFileError((err as Error).message);
    }
  }

  // Assignment submission modal state
  const [submittingAssignmentId, setSubmittingAssignmentId] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [submissionSuccess, setSubmissionSuccess] = useState(false);

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState<{ title: string; type: string; description: string } | null>(null);

  const CATEGORIES: { id: SubjectResourceCategory; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'videos', label: '1. Videos', icon: <Video className="w-3.5 h-3.5" />, count: subject.videos.length },
    { id: 'assignments', label: '2. Assignments', icon: <FileText className="w-3.5 h-3.5" />, count: connected ? undefined : subject.assignments.length },
    { id: 'resources', label: '3. Resources', icon: <FolderGit2 className="w-3.5 h-3.5" />, count: subject.resources.length },
    { id: 'syllabus', label: '4. Syllabus', icon: <BookMarked className="w-3.5 h-3.5" />, count: subject.syllabusUnits.length + (subject.syllabusResources?.length ?? 0) },
    { id: 'pyq', label: '5. Previous Year Questions', icon: <FileQuestion className="w-3.5 h-3.5" />, count: subject.pyqPapers.length },
    { id: 'submittedDocs', label: '6. Submitted Documents', icon: <History className="w-3.5 h-3.5" />, count: connected ? undefined : subject.submittedDocs.length },
  ];
  if (connected) {
    CATEGORIES.push(
      { id: 'quizzes', label: '7. Quizzes', icon: <FileQuestion className="w-3.5 h-3.5" /> },
      { id: 'discussion', label: '8. Discussion', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    );
  }

  const handleOpenSubmitModal = (assignmentId: string) => {
    setSubmittingAssignmentId(assignmentId);
    setUploadedFileName('');
    setSubmissionNotes('');
    setSubmissionSuccess(false);
  };

  const handleConfirmSubmission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingAssignmentId) return;

    const fileName = uploadedFileName || `Priya_Sharma_${subject.code.replace(' ', '')}_Submission.pdf`;
    submitStudentAssignment(subject.id, submittingAssignmentId, fileName);
    setSubmissionSuccess(true);
    setTimeout(() => {
      setSubmittingAssignmentId(null);
      setSubmissionSuccess(false);
    }, 1500);
  };

  return (
    <div className="space-y-6 text-left">
      {/* Top Navigation & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
            title={ui("Back to All Subjects")}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{ui("Semester")} {subject.semester}</span>
              <span>•</span>
              <span className="font-mono text-emerald-400 font-semibold">{subject.code}</span>
              <span>•</span>
              <span>{subject.academicYear}</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              {subject.name}
            </h1>
          </div>
        </div>

        {/* Mind Map Toggle Button */}
        <button
          onClick={() => setShowMindMap(!showMindMap)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
            showMindMap
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
              : 'bg-slate-900 hover:bg-slate-800 text-emerald-400 border-emerald-800/60'
          }`}
        >
          <Network className="w-4 h-4" />
          <span>{showMindMap ? ui('Hide Chapter Mind Map') : ui('Interactive Mind Map')}</span>
        </button>
      </div>

      {/* Conditionally Expanded Mind Map */}
      {showMindMap && (
        <SubjectMindMap
          subject={subject}
          onSelectChapterResource={(_chapterId, cat) => {
            setActiveCategory(cat);
            setShowMindMap(false);
          }}
        />
      )}

      {/* 6 Category Tabs Navigation */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center justify-between p-2.5 sm:p-3 rounded-xl text-left border transition-all cursor-pointer ${
                isActive
                  ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200 font-semibold shadow-inner'
                  : 'bg-slate-900/80 hover:bg-slate-850 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={isActive ? 'text-emerald-400' : 'text-slate-400'}>
                  {cat.icon}
                </span>
                <span className="text-xs truncate">{ui(cat.label.split('. ')[1])}</span>
              </div>
              {cat.count !== undefined && <span
                className={`ml-1.5 px-1.5 py-0.2 rounded text-[10px] font-mono ${
                  isActive ? 'bg-emerald-500/30 text-emerald-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {cat.count}
              </span>}
            </button>
          );
        })}
      </div>

      {fileError && <p role="alert" className="text-sm text-rose-300">{fileError}</p>}

      {/* CATEGORY 1: VIDEOS */}
      {activeCategory === 'videos' && (
        <div className="space-y-6">
          {subject.videos.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400 text-xs">
              {ui("No lecture recordings uploaded for this upcoming semester paper yet.")}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Main Video Player */}
              <div className="lg:col-span-8 space-y-4">
                <div>
                  {policy.error && <p role="alert">Policy unavailable. Full watching is required. <button onClick={policy.refresh}>Retry</button></p>}
                  {activeVideo && !locked(activeVideo) ? (
                    <ProtectedVideoPlayer
                      key={videoKey(activeVideo)}
                      videoId={activeVideo.id}
                      version={activeVideo.contentVersion}
                      title={activeVideo.title}
                      videoUrl={activeVideo.videoUrl}
                      native={activeVideo.videoProvider === 'html5'}
                      endpoint={connected ? '/api/v1/student/academic/materials/' + activeVideo.id + '/video' : undefined}
                      mandatoryWatchEnabled={policy.mandatoryWatchEnabled}
                      isCompleted={completed(activeVideo)}
                      onCompleted={() => setFinished(items => [...items, videoKey(activeVideo)])}
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full text-slate-400 text-xs">
                      {ui("Select a video lecture to play")}
                    </div>
                  )}
                </div>

                {activeVideo && (
                  <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-mono text-emerald-400 font-semibold">
                        {activeVideo.chapterName}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {ui("Duration:")} {activeVideo.duration} {ui("• Uploaded")} {activeVideo.uploadedDate}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-white mb-2">
                      {activeVideo.title}
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed mb-4">
                      {activeVideo.description}
                    </p>

                    <div className="pt-3 border-t border-slate-800">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                        {ui("Key Learning Takeaways:")}
                      </span>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {activeVideo.keyTakeaways.map((point, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Video Playlist Sidebar */}
              <div className="lg:col-span-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
                  {ui("Subject Video Lectures (")}{subject.videos.length})
                </h3>
                <div className="space-y-2">
                  {subject.videos.map((vid) => {
                    const isPlaying = activeVideo?.id === vid.id;
                    return (
                      <button
                        key={vid.id}
                        disabled={locked(vid)}
                        title={locked(vid) ? 'Finish the preceding video first' : vid.title}
                        onClick={() => { if (!locked(vid)) setVideoId(vid.id); }}
                        className={`w-full p-3 rounded-xl text-left border transition-all cursor-pointer flex items-start gap-3 ${
                          isPlaying
                            ? 'bg-emerald-950/40 border-emerald-500/80 shadow'
                            : 'bg-slate-900 hover:bg-slate-850 border-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 shrink-0 mt-0.5">
                          <Play className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-white leading-tight line-clamp-2">
                            {vid.title}
                          </span>
                          <span className="block text-[11px] text-emerald-400 mt-1 truncate">
                            {vid.duration} • {vid.chapterName.split(':')[0]}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CATEGORY 2: ASSIGNMENTS */}
      {activeCategory === 'quizzes' && connected && <StudentAssessmentsPanel key="quizzes" subject={subject} initialTab="quizzes" highlightedQuizId={highlightedQuizId} />}
      {activeCategory === 'discussion' && connected && (
        <CourseDiscussionForum key={subject.id} endpoint={'/api/v1/student/academic/subjects/' + subject.id + '/discussions'}
          heading="Subject Discussion Forum" request={discussionRequest} />
      )}
      {activeCategory === 'assignments' && (
        <div className="space-y-6">
          <StudentAssessmentsPanel key="assignments" subject={subject} />
          {subject.assignments.length > 0 && (
            <div className="space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Subject Legacy Assignments
              </div>
              {subject.assignments.map((asg) => {
              const isSubmittedLocally = !!studentSubmissions[asg.id];
              const isGraded = asg.submissionStatus === 'graded';

              return (
                <div
                  key={asg.id}
                  className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                    <div>
                      <span className="text-[11px] font-mono text-emerald-400 font-semibold">
                        {asg.chapterName}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        {asg.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      {isGraded ? (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{ui("Graded (")}{asg.grade})</span>
                        </span>
                      ) : isSubmittedLocally || asg.submissionStatus === 'submitted' ? (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{ui("Submitted (Under Review)")}</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{ui("Pending Submission")}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 space-y-2">
                    <p className="leading-relaxed">{asg.instructions}</p>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 pt-1">
                      <span className="flex items-center gap-1 text-amber-400">
                        <Calendar className="w-3.5 h-3.5" /> {ui("Due:")} {asg.dueDate}
                      </span>
                      <span>{ui("Maximum Marks:")} <strong className="text-white">{asg.maxMarks}</strong></span>
                    </div>
                  </div>

                  {/* Rubric Points */}
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                      {ui("Evaluation Rubric:")}
                    </span>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-300">
                      {asg.rubric.map((r, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] text-slate-300">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Existing feedback or submit action */}
                  {asg.feedback && (
                    <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-800/50 text-xs text-emerald-200">
                      <strong>{ui("Faculty Feedback:")}</strong> {asg.feedback}
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-between">
                    {asg.submittedFileName && (
                      <span className="text-xs text-slate-400 flex items-center gap-1.5">
                        <FileCheck className="w-3.5 h-3.5 text-emerald-400" />
                        {ui("Uploaded:")} <strong className="text-slate-200">{asg.submittedFileName}</strong>
                      </span>
                    )}

                    {!isGraded && (
                      <button
                        onClick={() => handleOpenSubmitModal(asg.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow ml-auto"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isSubmittedLocally || asg.submissionStatus === 'submitted' ? ui('Resubmit Document') : ui('Submit Assignment')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      )}

      {/* CATEGORY 3: RESOURCES */}
      {activeCategory === 'resources' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {subject.resources.length === 0 ? (
            <div className="col-span-2 p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400 text-xs">
              {ui("No supplementary reading materials attached to this paper.")}
            </div>
          ) : (
            subject.resources.map((res) => (
              <div
                key={res.id}
                className="p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                      {res.fileType} • {res.fileSize}
                    </span>
                    <span className="text-[10px] text-slate-400">{res.author}</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-white mb-2 leading-snug">
                    {res.title}
                  </h4>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {res.description}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <button
                    onClick={() => {
                      if (res.downloadUrl && res.downloadUrl.startsWith('/api/') && res.fileType === 'PDF') {
                        window.open(`${apiBase}${res.downloadUrl}?inline=1`, '_blank', 'noopener,noreferrer');
                        return;
                      }
                      setPreviewDoc({
                        title: res.title,
                        type: `${res.fileType} Document (${res.fileSize})`,
                        description: res.description,
                      });
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Preview")}</span>
                  </button>
                  {res.downloadUrl ? (
                    <button type="button" onClick={() => void openMaterial(res.downloadUrl!, res.originalFilename || res.title)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-400">
                      <Download className="w-3.5 h-3.5" /> {res.fileType === 'Link' ? ui('Open link') : ui('Download')}
                    </button>
                  ) : <span className="text-xs text-slate-400">{ui("No attachment")}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* CATEGORY 4: SYLLABUS */}
      {activeCategory === 'syllabus' && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <span className="text-xs font-mono text-emerald-400 font-semibold">
                {ui("University Curriculum Framework (MLCU / TREDA)")}
              </span>
              <h3 className="text-base font-bold text-white">
                {ui("Detailed Unit-Wise Syllabus & Learning Outcomes")}
              </h3>
            </div>
          </div>
          {subject.syllabusResources?.map((resource) => (
            <div key={resource.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 p-4">
              <div>
                <h4 className="text-sm font-semibold text-white">{resource.title}</h4>
                {resource.description && <p className="text-xs text-slate-400">{resource.description}</p>}
              </div>
              {resource.downloadUrl && <button type="button"
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-300"
                onClick={() => void openMaterial(resource.downloadUrl!, resource.originalFilename || resource.title)}>{ui("Download syllabus")}</button>}
            </div>
          ))}
          {!subject.syllabusResources?.length && !subject.syllabusUnits.length && (
            <p className="text-sm text-slate-400">{ui("No syllabus has been published for this subject.")}</p>
          )}

          <div className="space-y-4">
            {subject.syllabusUnits.map((unit) => (
              <div key={unit.unitNumber} className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h4 className="text-xs sm:text-sm font-bold text-emerald-300">
                    {ui("Unit")} {unit.unitNumber}: {unit.title}
                  </h4>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {unit.recommendedHours !== undefined && unit.recommendedHours + " Teaching Hours"}
                  </span>
                </div>

                <div className="mb-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    {ui("Curricular Topics:")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {unit.topics.map((t, idx) => (
                      <span key={idx} className="px-2 py-0.5 rounded bg-slate-900 text-xs text-slate-300 border border-slate-800">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-900 text-xs text-slate-400">
                  <strong className="text-slate-300">{ui("Learning Outcome:")}</strong> {unit.learningOutcomes.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CATEGORY 5: PREVIOUS YEAR QUESTIONS */}
      {activeCategory === 'pyq' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-800/40 text-xs text-emerald-200">
            {ui("Past examination papers for")} <strong>{subject.code}</strong> {ui("curated from university end-semester cycles. Use for revision and question paper pattern analysis.")}
          </div>

          {subject.pyqPapers.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400 text-xs">
              {ui("No previous year papers archived for this advanced paper yet.")}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {subject.pyqPapers.map((pyq) => (
                <div
                  key={pyq.id}
                  className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 text-purple-300 border border-purple-500/30">
                      {pyq.examYear} {ui("University Paper")}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-white mt-1.5 truncate">
                      {pyq.examSession}
                    </h4>
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      {[pyq.totalMarks && (pyq.totalMarks + ' Marks'), pyq.duration, pyq.fileSize].filter(Boolean).join(' / ')}
                    </span>
                  </div>

                  {pyq.downloadUrl && <button type="button"
                    onClick={() => void openMaterial(pyq.downloadUrl!, pyq.originalFilename || pyq.examSession)}
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
                    aria-label={'Download ' + pyq.examSession}>
                    <Download className="w-4 h-4" />
                  </button>}

                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CATEGORY 6: PREVIOUSLY SUBMITTED DOCUMENTS */}
      {activeCategory === 'submittedDocs' && connected && <StudentAssessmentsPanel key="submissions" subject={subject} submissionsOnly />}
      {activeCategory === 'submittedDocs' && !connected && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white">
                {ui("Archived Student Submissions & Fieldwork Logs")}
              </h3>
              <p className="text-xs text-slate-400">
                Official institutional record of papers, case studies, and field notes submitted for {subject.code}.
              </p>
            </div>
          </div>

          {subject.submittedDocs.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400 text-xs">
              {ui("No documents submitted yet for this paper. Use the Assignments section to upload your work.")}
            </div>
          ) : (
            <div className="space-y-3">
              {subject.submittedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{doc.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          doc.status === 'Graded'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : doc.status === 'Accepted'
                            ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {doc.status} {doc.score && `• ${doc.score}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-3">
                      <span>{ui("File:")} <strong className="text-slate-300">{doc.fileName}</strong> ({doc.fileSize})</span>
                      <span>•</span>
                      <span>{ui("Submitted:")} {doc.submittedDate}</span>
                    </div>
                    {doc.facultyNotes && (
                      <p className="text-[11px] text-slate-300 italic pt-1">
                        Supervisor remark: &ldquo;{doc.facultyNotes}&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => alert(`Opening archived document file: ${doc.fileName}`)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition-colors self-start sm:self-auto"
                  >
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{ui("View Submission")}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assignment Upload Modal */}
      {submittingAssignmentId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative">
            <button
              onClick={() => setSubmittingAssignmentId(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-white mb-1">
              {ui("Submit Academic Assignment")}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Uploading for student <strong className="text-emerald-400">Priya Sharma (MSW-2026-042)</strong>
            </p>

            {submissionSuccess ? (
              <div className="p-6 rounded-xl bg-emerald-950/40 border border-emerald-700/50 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <h4 className="text-sm font-bold text-white">{ui("Assignment Uploaded Successfully!")}</h4>
                <p className="text-xs text-emerald-300">
                  Your document has been registered in the academic records for faculty evaluation.
                </p>
              </div>
            ) : (
              <form onSubmit={handleConfirmSubmission} className="space-y-4">
                <div className="p-4 rounded-xl border-2 border-dashed border-slate-700 hover:border-emerald-500 bg-slate-950/60 text-center cursor-pointer transition-colors">
                  <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <span className="block text-xs font-semibold text-slate-200">
                    {ui("Click to select file or drag PDF / Word document here")}
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-1">
                    {ui("Accepts PDF, DOCX up to 25 MB")}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    id="modal-file-upload"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setUploadedFileName(e.target.files[0].name);
                      }
                    }}
                  />
                  <label
                    htmlFor="modal-file-upload"
                    className="mt-3 inline-block px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-400 cursor-pointer"
                  >
                    {ui("Choose Document")}
                  </label>
                  {uploadedFileName && (
                    <div className="mt-2 text-xs text-emerald-300 font-mono font-medium">
                      {ui("Selected:")} {uploadedFileName}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {ui("Student Submission Notes / Cover Remarks (Optional)")}
                  </label>
                  <textarea
                    rows={3}
                    value={submissionNotes}
                    onChange={(e) => setSubmissionNotes(e.target.value)}
                    placeholder={ui("Provide any context, field observations, or supervisor notes...")}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSubmittingAssignmentId(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                  >
                    {ui("Cancel")}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
                  >
                    {ui("Confirm & Submit")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative">
            <button
              onClick={() => setPreviewDoc(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-wider block mb-1">
              {ui("Document Preview •")} {previewDoc.type}
            </span>
            <h3 className="text-base font-bold text-white mb-3">
              {previewDoc.title}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed mb-4">
              {previewDoc.description}
            </p>
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
              Sample academic resource rendering preview. Complete document available via direct download.
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-700"
              >
                {ui("Close Preview")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
