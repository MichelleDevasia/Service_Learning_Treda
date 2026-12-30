import { useStudentText } from '../../../i18n/useStudentText';
import React, { useState } from 'react';
import {
  Newspaper,
  Download,
  Eye,
  Search,
  Calendar,
  X,
} from 'lucide-react';
import { TREDA_PUBLICATIONS } from '../../../data/studentData';
import { authService } from '../../../services/authService';
import { LivePublicationsView } from './LivePublicationsView';
import type { JournalNewsletterItem } from '../../../types/student';

export const JournalsView: React.FC = () => authService.isBackendConfigured()
  ? <LivePublicationsView />
  : <DemoPublicationsView />;

const DemoPublicationsView: React.FC = () => {
  const ui = useStudentText();
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingPublication, setViewingPublication] = useState<JournalNewsletterItem | null>(null);

  const filteredPublications = TREDA_PUBLICATIONS.filter((pub) => {
    const matchesType = selectedType === 'all' || pub.type === selectedType;
    const matchesSearch =
      pub.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pub.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pub.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6 text-left">
      {/* Top Banner */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Newspaper className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                TREDA Institutional Publications, Journals & Newsletters
              </h1>
              <p className="text-xs text-slate-400">
                Official peer-reviewed journals, quarterly mental health newsletters, and community research bulletins.
              </p>
            </div>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search papers or keywords..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Filter Categories */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {['all', 'Journal', 'Newsletter', 'Research Monograph', 'Bulletin'].map((type) => (
          <button
            key={type}
            onClick={() => setSelectedType(type)}
            className={`px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
              selectedType === type
                ? 'bg-emerald-600 text-white border-emerald-500 font-semibold'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {type === 'all' ? ui('All Publications') : type}
          </button>
        ))}
      </div>

      {/* Publications Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPublications.map((pub) => (
          <div
            key={pub.id}
            className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {pub.type}
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> {pub.date}
                </span>
              </div>

              <h3 className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-2">
                {pub.title}
              </h3>

              <span className="text-[11px] text-emerald-400 block font-mono">
                {pub.issue} • {pub.pages} Pages • {pub.downloadSize}
              </span>

              <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                {pub.description}
              </p>

              <div className="flex flex-wrap gap-1 pt-1">
                {pub.tags.map((tag, idx) => (
                  <span key={idx} className="px-1.5 py-0.2 rounded text-[10px] bg-slate-950 text-slate-400 border border-slate-800">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                onClick={() => setViewingPublication(pub)}
                className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span>Read Abstract</span>
              </button>
              <button
                onClick={() => alert(`Downloading "${pub.title}" (${pub.downloadSize})`)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-400 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Publication Abstract Modal */}
      {viewingPublication && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative">
            <button
              onClick={() => setViewingPublication(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-block mb-1">
              {viewingPublication.type} • {viewingPublication.issue}
            </span>
            <h3 className="text-base font-bold text-white mb-2">
              {viewingPublication.title}
            </h3>
            <span className="text-xs text-slate-400 block mb-4">
              Published by TREDA Academic Research Directorate • {viewingPublication.date}
            </span>

            <div className="text-xs text-slate-300 space-y-3 leading-relaxed mb-6">
              <strong className="text-white block">Full Document Summary & Scope:</strong>
              <p className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                {viewingPublication.description}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {viewingPublication.tags.map((t, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded text-[11px] bg-slate-800 text-emerald-300">
                    #{t}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                onClick={() => setViewingPublication(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {ui("Close")}
              </button>
              <button
                onClick={() => {
                  alert(`Downloading complete document: ${viewingPublication.title}`);
                  setViewingPublication(null);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                {ui("Download PDF")} ({viewingPublication.downloadSize})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
