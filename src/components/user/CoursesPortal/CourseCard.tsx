import { useStudentText } from '../../../i18n/useStudentText';
import React from 'react';
import { Clock, Globe, Users, Star, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { Course } from '../../../types/course';
import { useCourseLearning } from '../../../context/CourseLearningContext';

interface CourseCardProps {
  course: Course;
  onSelectCourse: (course: Course) => void;
}

export const CourseCard: React.FC<CourseCardProps> = ({ course, onSelectCourse }) => {
  const ui = useStudentText();
  const { isEnrolled, calculateCourseProgressPercentage } = useCourseLearning();
  const enrolled = isEnrolled(course.id);
  const progressPct = enrolled ? calculateCourseProgressPercentage(course.id) : 0;

  return (
    <div className="flex flex-col justify-between rounded-2xl bg-slate-900 border border-slate-800 hover:border-teal-500/60 shadow-lg hover:shadow-xl transition-all duration-200 overflow-hidden text-left group">
      {/* Course Thumbnail */}
      <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
        <img
          src={course.thumbnail}
          alt={course.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-black/20" />

        {/* Level Tag */}
        <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-black/60 text-white backdrop-blur-md border border-white/20">
          {course.level}
        </span>

        {/* Enrolled Status Pill */}
        {enrolled && (
          <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-teal-500/90 text-white backdrop-blur-md flex items-center gap-1 shadow">
            <CheckCircle2 className="w-3 h-3" />
            <span>{ui("Enrolled (")}{progressPct}%)</span>
          </span>
        )}
      </div>

      {/* Course Details */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400">
            {course.category}
          </span>

          <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-teal-300 transition-colors line-clamp-2">
            {course.title}
          </h3>

          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
            {course.shortDescription}
          </p>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-3">
          {/* Metadata chips */}
          <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-1 truncate">
              <Clock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>{course.estimatedHours} {ui("Hours")}</span>
            </div>
            <div className="flex items-center gap-1 truncate">
              <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="truncate">{course.languages.join(', ')}</span>
            </div>
            <div className="flex items-center gap-1 truncate">
              <Users className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{course.enrolledCount} {ui("Learners")}</span>
            </div>
          </div>

          {/* Instructor & CTA */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 text-amber-400 text-xs font-bold">
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              {course.rating !== null && course.ratingCount > 0 ? (
                <>
                  <span>{course.rating}</span>
                  <span className="text-slate-500 text-[11px] font-normal">({course.ratingCount})</span>
                </>
              ) : (
                <span className="text-slate-400 text-[11px] font-normal">{ui("No ratings yet")}</span>
              )}
            </div>

            <button
              onClick={() => onSelectCourse(course)}
              className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                enrolled
                  ? 'bg-teal-600 hover:bg-teal-500 text-white shadow'
                  : 'bg-slate-800 hover:bg-teal-600 text-slate-200 hover:text-white'
              }`}
            >
              <span>{enrolled ? ui('Resume Learning') : ui('View Course')}</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
