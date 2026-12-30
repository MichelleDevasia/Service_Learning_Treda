import { useStudentText } from '../../../i18n/useStudentText';
import React from 'react';
import { BookOpen, Video, FileText, FolderGit2, ArrowRight, UserCheck } from 'lucide-react';
import type { Subject } from '../../../types/student';

interface SubjectCardProps {
  subject: Subject;
  onOpenSubject: (subject: Subject) => void;
}

export const SubjectCard: React.FC<SubjectCardProps> = ({ subject, onOpenSubject }) => {
  const ui = useStudentText();
  return (
    <div className="flex flex-col justify-between rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-600/60 shadow-lg hover:shadow-xl transition-all duration-200 overflow-hidden text-left group">
      {/* Top Banner (Google Classroom styled banner) */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 border-b border-slate-800/80 relative">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {subject.code}
          </span>
          <span className="text-[10px] text-slate-400 font-medium">
            {ui("Semester")} {subject.semester} • {subject.credits} {ui("Credits")}
          </span>
        </div>

        <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-emerald-300 transition-colors line-clamp-2">
          {subject.name}
        </h3>

        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-300">
          <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">{subject.facultyName}</span>
        </div>
      </div>

      {/* Body: Description */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed mb-4">
          {subject.description}
        </p>

        {/* Resource Badges */}
        <div className="grid grid-cols-3 gap-2 py-2.5 px-3 rounded-xl bg-slate-950/70 border border-slate-800/70 text-[11px] text-slate-300 mb-4">
          <div className="flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{subject.videos.length} {ui("Videos")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{subject.assignments.length} {ui("Tasks")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <FolderGit2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>{subject.resources.length} {ui("Docs")}</span>
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={() => onOpenSubject(subject)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white text-xs font-semibold transition-all duration-200 cursor-pointer shadow-sm group-hover:shadow"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{ui("Open Class Folder")}</span>
          <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    </div>
  );
};

