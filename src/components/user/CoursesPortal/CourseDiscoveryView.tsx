import { useStudentText } from '../../../i18n/useStudentText';
import React, { useState } from 'react';
import {
  Search,
  BookOpenCheck,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import { CourseCard } from './CourseCard';
import { useCourseLearning } from '../../../context/CourseLearningContext';
import type { Course } from '../../../types/course';

interface CourseDiscoveryViewProps {
  onOpenCourse: (course: Course) => void;
}

export const CourseDiscoveryView: React.FC<CourseDiscoveryViewProps> = ({ onOpenCourse }) => {
  const ui = useStudentText();
  const { courses, courseError, isLoadingCourses } = useCourseLearning();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedLevel, setSelectedLevel] = useState('all');
  const [selectedLanguage, setSelectedLanguage] = useState('all');

  const uniqueCats = Array.from(new Set(courses.map((c) => c.category).filter(Boolean)));
  const categories = [
    { id: 'all', label: 'All Catalogues' },
    ...uniqueCats.map((cat) => ({ id: cat, label: cat })),
  ];

  const filteredCourses = courses.filter((c) => {
    const matchesSearch =
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.shortDescription.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.category.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory = selectedCategory === 'all' || c.category === selectedCategory;
    const matchesLevel = selectedLevel === 'all' || c.level === selectedLevel;
    const matchesLanguage =
      selectedLanguage === 'all' || c.languages.includes(selectedLanguage);

    return matchesSearch && matchesCategory && matchesLevel && matchesLanguage;
  });

  return (
    <div className="space-y-6 text-left">
      {courseError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {courseError}
        </div>
      )}
      {isLoadingCourses && (
        <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
          {ui("Loading published courses...")}
        </div>
      )}
      {/* Hero Search & Discovery Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/40 border border-slate-800 text-left relative overflow-hidden shadow-xl">
        <div className="max-w-3xl space-y-3 relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{ui("TREDA Professional Certification Academy")}</span>
          </div>

          <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
            {ui("Explore Accredited Certification Courses in Mental Health & Addiction Care")}
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
            {ui("Gain clinical competencies through self-paced modular video lectures, case assessments, interactive faculty discussions, and university-endorsed certificates.")}
          </p>

          {/* Prominent Search Bar */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2 max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={ui("Search courses by name, specialization, or clinical topic...")}
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-950 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 shadow-inner"
              />
            </div>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                {ui("Clear")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="space-y-3">
        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-teal-600 text-white border-teal-500 font-semibold shadow-sm'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {ui(cat.label)}
            </button>
          ))}
        </div>

        {/* Secondary Level & Language Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1 text-slate-400">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-400" />
              <span>{ui("Filter By:")}</span>
            </span>

            {/* Level Select */}
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">{ui("All Difficulty Levels")}</option>
              <option value="Beginner">{ui("Beginner")}</option>
              <option value="Intermediate">{ui("Intermediate")}</option>
              <option value="Advanced">{ui("Advanced")}</option>
            </select>

            {/* Language Select */}
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all">{ui("All Available Languages")}</option>
              <option value="English">English</option>
              <option value="Kannada">Kannada</option>
              <option value="Hindi">Hindi</option>
            </select>
          </div>

          <span className="text-[11px] text-slate-400">
            {ui("Showing")} <strong className="text-white">{filteredCourses.length}</strong> {ui("certification courses")}
          </span>
        </div>
      </div>

      {/* Courses Grid */}
      {filteredCourses.length === 0 ? (
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-3">
          <BookOpenCheck className="w-10 h-10 text-slate-500 mx-auto" />
          <h3 className="text-base font-bold text-white">{ui("No Matching Courses Found")}</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {ui("Try adjusting your search keywords or clearing selected category and level filters.")}
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setSelectedLevel('all');
              setSelectedLanguage('all');
            }}
            className="px-4 py-2 rounded-xl bg-slate-800 text-teal-400 text-xs font-semibold hover:bg-slate-700 cursor-pointer"
          >
            {ui("Reset All Filters")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCourses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onSelectCourse={onOpenCourse}
            />
          ))}
        </div>
      )}
    </div>
  );
};
