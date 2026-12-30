import { useStudentText } from '../../../i18n/useStudentText';
import { courseAccessLabel, useCourseAccessExpired } from '../../../services/courseAccess';
import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Star,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Video,
  FileText,
  HelpCircle,
  Play,
  Sparkles,
  Check,
} from 'lucide-react';
import type { Course } from '../../../types/course';
import { useCourseLearning } from '../../../context/CourseLearningContext';

interface CourseOverviewPageProps {
  course: Course;
  onBack: () => void;
  onStartLearning: (course: Course) => void;
}

export const CourseOverviewPage: React.FC<CourseOverviewPageProps> = ({
  course,
  onBack,
  onStartLearning,
}) => {
  const ui = useStudentText();
  const {
    courses,
    enrollCourse,
    cancelEnrolment,
    isEnrolled,
    calculateCourseProgressPercentage,
    courseError,
  } = useCourseLearning();
  const activeCourse = courses.find((c) => c.id === course.id) || course;
  const enrolled = isEnrolled(activeCourse.id);
  const expired = useCourseAccessExpired(activeCourse);
  const progressPct = enrolled ? calculateCourseProgressPercentage(activeCourse.id) : 0;
  const [cancelling, setCancelling] = useState(false);

  // Track expanded syllabus modules
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({
    mod_1: true,
  });

  const [showEnrollConfirm, setShowEnrollConfirm] = useState(false);

  const toggleModule = (modId: string) => {
    setExpandedModules((prev) => ({
      ...prev,
      [modId]: !prev[modId],
    }));
  };

  const handleEnrollClick = async () => {
    if (enrolled) {
      onStartLearning(activeCourse);
      return;
    }
    if (expired) return;
    const success = await enrollCourse(activeCourse.id);
    if (success) {
      setShowEnrollConfirm(true);
    }
  };

  const handleCancelClick = async () => {
    if (!window.confirm(`Cancel your enrolment in "${activeCourse.title}"?`)) return;
    setCancelling(true);
    await cancelEnrolment(activeCourse.id);
    setCancelling(false);
  };

  return (
    <div className="space-y-8 text-left">
      {/* Back button */}
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
          title={ui("Back to Catalogues")}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="text-xs text-slate-400">
          {ui("Course Catalogue /")} <strong className="text-teal-400">{course.category}</strong>
        </span>
      </div>

      {/* Main Course Header Grid */}
      {courseError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {courseError}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Info */}
        <div className="lg:col-span-8 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{course.category}</span>
          </div>

          <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
            {activeCourse.title}
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {activeCourse.summary || activeCourse.shortDescription || 'Course summary will be added by faculty soon.'}
          </p>

          {activeCourse.fullDescription && activeCourse.fullDescription !== activeCourse.summary && (
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-teal-400 block">
                {ui("Course Description")}
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">{activeCourse.fullDescription}</p>
            </div>
          )}

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">{ui("Rating")}</span>
              <div className="flex items-center gap-1 mt-0.5 text-amber-400 font-bold text-xs">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                {activeCourse.rating !== null && activeCourse.ratingCount > 0 ? (
                  <>
                    <span>{activeCourse.rating}</span>
                    <span className="text-slate-400 font-normal">({activeCourse.ratingCount} {ui("reviews)")}</span>
                  </>
                ) : (
                  <span className="text-slate-400 font-normal">{ui("Not available yet")}</span>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">{ui("Duration")}</span>
              <div className="flex items-center gap-1 mt-0.5 text-white font-bold text-xs">
                <Clock className="w-3.5 h-3.5 text-teal-400" />
                <span>{activeCourse.estimatedHours} {ui("Hours")}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">{ui("Level")}</span>
              <span className="text-white font-bold text-xs block mt-0.5">{activeCourse.level}</span>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">{ui("Languages")}</span>
              <span className="text-white font-bold text-xs block mt-0.5 truncate">
                {activeCourse.languages.length > 0 ? activeCourse.languages.join(', ') : 'English'}
              </span>
            </div>
          </div>

          {/* Course Enrolment & Completion */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                {ui("Course Enrolment & Completion")}
              </span>
              <div className="flex flex-wrap items-center gap-4 mt-1 text-xs text-slate-300">
                <span>{ui("Total Enrolled:")} <strong className="text-white">{activeCourse.enrolledCount.toLocaleString()}</strong></span>
                <span>•</span>
                <span>
                  {ui("Completed Learners:")}{' '}
                  <strong className="text-teal-400">
                    {activeCourse.completedCount !== null
                      ? activeCourse.completedCount.toLocaleString()
                      : ui('Not available yet')}
                  </strong>
                </span>
                {typeof activeCourse.averageCompletionSeconds === 'number' && (
                  <>
                    <span>•</span>
                    <span>
                      {ui("Avg. Elapsed Completion:")}{' '}
                      <strong className="text-white">
                        {activeCourse.averageCompletionSeconds >= 3600
                          ? `${Math.round(activeCourse.averageCompletionSeconds / 3600)}h`
                          : `${Math.max(1, Math.round(activeCourse.averageCompletionSeconds / 60))}m`}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Enrollment Card */}
        <div className="lg:col-span-4 rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 sticky top-24">
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-black">
            <img
              src={course.thumbnail}
              alt={course.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-teal-500/90 text-white flex items-center justify-center shadow-lg">
                <Play className="w-5 h-5 ml-0.5" />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <p className={expired ? 'text-sm text-amber-300' : 'text-sm text-slate-300'}>{courseAccessLabel(activeCourse, expired)}</p>
            {enrolled ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-teal-950/40 border border-teal-800/60 text-xs">
                  <div className="flex justify-between font-semibold text-teal-300 mb-1">
                    <span>{ui("Course in Progress")}</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full bg-teal-400 rounded-full"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <button
                  onClick={() => onStartLearning(activeCourse)}
                  className="w-full py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-all shadow-lg hover:shadow-teal-900/30 cursor-pointer"
                >
                  {expired ? "View progress, finals and certificates" : ui("Resume Learning Environment")}
                </button>

                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancelClick}
                  className="w-full py-2.5 rounded-2xl bg-slate-950 hover:bg-rose-950/60 border border-slate-800 hover:border-rose-700/60 disabled:opacity-50 text-slate-300 hover:text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {cancelling ? 'Cancelling Enrolment...' : ui('Cancel Enrolment')}
                </button>
              </div>
            ) : (
              <button
                disabled={expired}
                onClick={handleEnrollClick}
                className="w-full py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-bold transition-all shadow-lg hover:shadow-teal-900/40 cursor-pointer"
              >
                {expired ? ui('Course access ended') : ui('Enroll in Course - Free Access')}
              </button>
            )}

            <div className="space-y-2 text-xs text-slate-400 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{ui("Full access to all video lectures & slides")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{ui("Graded clinical assignments & interactive quizzes")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{ui("One-on-one session booking with TREDA trainers")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{ui("Certificate after meeting course requirements and passing all finals")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Learning Outcomes */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
        <h3 className="text-base font-bold text-white">
          {ui("What You Will Master in This Certification:")}
        </h3>
        {activeCourse.learningOutcomes.length === 0 ? (
          <p className="text-xs text-slate-400">
            {ui("Learning outcomes will be updated by course faculty.")}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-300">
            {activeCourse.learningOutcomes.map((outcome, idx) => (
              <div key={idx} className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/60 border border-slate-850">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{outcome}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section B: Course Syllabus & Modular Breakdown */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <span className="text-xs font-mono font-bold uppercase text-teal-400">
              {ui("Curriculum Architecture")}
            </span>
            <h3 className="text-lg font-bold text-white">
              {ui("Course Syllabus & Modular Breakdown")}
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            {activeCourse.modules.length} {ui("Modules • Self-paced learning")}
          </span>
        </div>

        <div className="space-y-3">
          {activeCourse.modules.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-950/80 border border-slate-800 text-center text-xs text-slate-400">
              {ui("Course syllabus modules are currently being prepared.")}
            </div>
          ) : (
            activeCourse.modules.map((mod) => {
            const isExpanded = !!expandedModules[mod.id];
            return (
              <div
                key={mod.id}
                className="rounded-2xl bg-slate-950/80 border border-slate-850 overflow-hidden"
              >
                <button
                  onClick={() => toggleModule(mod.id)}
                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-900/60 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono font-semibold uppercase text-teal-400 block">
                      {ui("Module")} {mod.number} • {mod.estimatedMinutes} {ui("Minutes")}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                      {mod.title}
                    </h4>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-800 text-slate-300 shrink-0">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="p-4 sm:p-5 pt-0 space-y-3 text-xs text-slate-300 border-t border-slate-900">
                    <p className="text-slate-400 leading-relaxed">{mod.description}</p>

                    <div className="space-y-2 pt-2">
                      {/* Videos in module */}
                      {mod.videos.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Video className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                            <span className="text-white truncate">{v.title}</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0 ml-2">
                            {v.durationFormatted}
                          </span>
                        </div>
                      ))}

                      {/* Assignments in module */}
                      {mod.assignments.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span className="text-white truncate">{a.title}</span>
                          </div>
                          <span className="text-[11px] text-amber-300 shrink-0 ml-2">
                            {a.maxMarks} {ui("Marks")} ({a.estimatedMinutes} {ui("mins)")}
                          </span>
                        </div>
                      ))}

                      {/* Quizzes in module */}
                      {mod.quizzes.map((q) => (
                        <div
                          key={q.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <HelpCircle className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            <span className="text-white truncate">{q.title}</span>
                          </div>
                          <span className="text-[11px] text-blue-300 shrink-0 ml-2">
                            {q.questions.length} MCQs
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
          )}
        </div>
      </div>

      {/* Instructor Profile */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
        <h3 className="text-base font-bold text-white">{ui("Course Faculty & Clinical Director")}</h3>
        <div className="flex items-start gap-4">
          {activeCourse.instructor?.avatarUrl ? (
            <img
              src={activeCourse.instructor.avatarUrl}
              alt={activeCourse.instructor.name}
              className="w-14 h-14 rounded-2xl object-cover border border-teal-500/40 shrink-0 shadow"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-teal-950 border border-teal-500/40 text-teal-300 flex items-center justify-center font-bold text-lg shrink-0">
              {(activeCourse.instructor?.name || 'T').charAt(0)}
            </div>
          )}
          <div className="space-y-1 text-xs">
            <h4 className="text-sm font-bold text-white">
              {activeCourse.instructor?.name || 'TREDA Faculty'}
            </h4>
            <span className="text-teal-400 block">
              {activeCourse.instructor?.role || ui('Course Instructor')}
            </span>
            <span className="text-slate-400 block">
              {activeCourse.instructor?.organization || 'TREDA Research Association'}
            </span>
            <p className="text-slate-300 leading-relaxed pt-1">
              {activeCourse.instructor?.bio || 'Faculty biography will be updated soon.'}
            </p>
          </div>
        </div>
      </div>

      {/* Enrollment Confirmation Modal */}
      {showEnrollConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-teal-600/60 p-6 text-center shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-bold text-white">
              {ui("Enrollment Confirmed!")}
            </h3>

            <p className="text-xs text-slate-300 leading-relaxed">
              {ui("You are now enrolled in")} <strong className="text-white">{course.title}</strong>{ui(". Your learning progress will be saved automatically to your dashboard.")}
            </p>

            <button
              onClick={() => {
                setShowEnrollConfirm(false);
                onStartLearning(course);
              }}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-lg"
            >
              {ui("Enter Learning Environment Now")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
