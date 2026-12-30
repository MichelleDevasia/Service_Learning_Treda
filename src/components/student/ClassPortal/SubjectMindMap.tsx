import { useStudentText } from '../../../i18n/useStudentText';
import React from 'react';
import { Network, Video, FileText, FolderGit2 } from 'lucide-react';
import type { Subject, SubjectResourceCategory } from '../../../types/student';

interface SubjectMindMapProps {
  subject: Subject;
  onSelectChapterResource: (chapterId: string, category: SubjectResourceCategory) => void;
}

export const SubjectMindMap: React.FC<SubjectMindMapProps> = ({
  subject,
  onSelectChapterResource,
}) => {
  const ui = useStudentText();
  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/90 border border-slate-800 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Network className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              {ui("Chapter-Wise Resource Availability Mind Map")}
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {ui("Dynamic visual mapping of active learning materials for")} <strong className="text-slate-200">{subject.code}</strong>{ui(". Click any item to jump directly to its content.")}
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> {ui("Videos")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> {ui("Assignments")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> {ui("Resources")}
          </span>
        </div>
      </div>

      {/* Mind Map Tree Hierarchy */}
      <div className="mt-6 relative">
        {/* Subject Root Node */}
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-gradient-to-r from-emerald-950/70 to-slate-900 border border-emerald-700/50 shadow-md">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
            {subject.code.split(' ')[1] || 'SUB'}
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-white block truncate">
              {subject.code}: {subject.name}
            </span>
            <span className="text-[11px] text-emerald-400 block truncate">
              {ui("Semester")} {subject.semester} • {subject.chapters.length} {ui("Curricular Chapters Allocated")}
            </span>
          </div>
        </div>

        {Boolean(subject.mindMapTopics?.length) && (
          <ul aria-label={ui("Subject topics")} className="flex flex-wrap gap-2 pl-4">
            {subject.mindMapTopics?.map((topic, index) => (
              <li key={index} className="rounded-lg bg-slate-800 px-3 py-1 text-xs text-emerald-200">{topic}</li>
            ))}
          </ul>
        )}
        {!subject.chapters.length && !subject.mindMapTopics?.length && <p className="text-sm text-slate-400">{ui("No topics have been configured.")}</p>}

        {/* Tree Branches connecting chapters */}
        <div className="relative mt-4 pl-4 sm:pl-6 border-l-2 border-slate-800 ml-4 sm:ml-6 space-y-4">
          {subject.chapters.map((chapter) => {
            const chapterVideos = subject.videos.filter((v) => v.chapterId === chapter.id);
            const chapterAssignments = subject.assignments.filter((a) => a.chapterId === chapter.id);
            const chapterResources = subject.resources.filter((r) => r.chapterId === chapter.id);

            return (
              <div key={chapter.id} className="relative group">
                <div className="absolute -left-4 sm:-left-6 top-5 w-4 sm:w-6 h-0.5 bg-slate-800 group-hover:bg-emerald-600 transition-colors" />

                <div className="p-3.5 sm:p-4 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-slate-700 transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-400">
                        {ui("Unit")} {chapter.number}
                      </span>
                      <h4 className="text-xs sm:text-sm font-semibold text-slate-100">
                        {chapter.title}
                      </h4>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 sm:pt-0">
                      {chapter.hasVideos && chapterVideos.length > 0 && (
                        <button
                          onClick={() => onSelectChapterResource(chapter.id, 'videos')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-800/60 text-emerald-300 text-xs font-medium transition-colors cursor-pointer"
                          title={ui("Open lecture videos")}
                        >
                          <Video className="w-3 h-3 text-emerald-400" />
                          <span>{chapterVideos.length} {ui("Video")}{chapterVideos.length > 1 ? 's' : ''}</span>
                        </button>
                      )}

                      {chapter.hasAssignments && chapterAssignments.length > 0 && (
                        <button
                          onClick={() => onSelectChapterResource(chapter.id, 'assignments')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-950/40 hover:bg-amber-900/60 border border-amber-800/60 text-amber-300 text-xs font-medium transition-colors cursor-pointer"
                          title={ui("Open assignments")}
                        >
                          <FileText className="w-3 h-3 text-amber-400" />
                          <span>{chapterAssignments.length} {ui("Assignment")}{chapterAssignments.length > 1 ? 's' : ''}</span>
                        </button>
                      )}

                      {chapter.hasResources && chapterResources.length > 0 && (
                        <button
                          onClick={() => onSelectChapterResource(chapter.id, 'resources')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-950/40 hover:bg-blue-900/60 border border-blue-800/60 text-blue-300 text-xs font-medium transition-colors cursor-pointer"
                          title={ui("Open reading materials")}
                        >
                          <FolderGit2 className="w-3 h-3 text-blue-400" />
                          <span>{chapterResources.length} {ui("Resource")}{chapterResources.length > 1 ? 's' : ''}</span>
                        </button>
                      )}

                      {!chapter.hasVideos && !chapter.hasAssignments && !chapter.hasResources && (
                        <span className="text-[11px] text-slate-500 italic">
                          {ui("Syllabus theory unit (No uploads required)")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
