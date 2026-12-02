import React, { useState } from 'react';
import {
  Paintbrush,
  Eye,
  CheckCircle2,
  RotateCcw,
  UploadCloud,
  FileCheck,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { CMSLoginPageConfig } from '../../types/admin';
import tredaLogo from '../../assets/treda-logo.jpg';
import tredaSeminarHero from '../../assets/treda-seminar-hero.jpg';

export const LoginPageCMS: React.FC = () => {
  const [config, setConfig] = useState<CMSLoginPageConfig>(adminDataService.getCMSConfig());
  const [previewMode, setPreviewMode] = useState<'editor' | 'split'>('split');
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const portalBaseUrl = (import.meta.env.VITE_PORTAL_URL || 'http://localhost:5173').replace(/\/$/, '');
  const portalLoginUrl = `${portalBaseUrl}/login`;

  const handleChange = (field: keyof CMSLoginPageConfig, value: string) => {
    setConfig((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveDraft = () => {
    adminDataService.updateCMSConfig(config, false);
    setSaveStatus('Draft configuration saved in local cache.');
    setTimeout(() => setSaveStatus(null), 3000);
  };

  const handlePublish = () => {
    const updated = adminDataService.updateCMSConfig(config, true);
    setConfig(updated);
    setSaveStatus('Changes published successfully! Public portal configuration is live.');
    setTimeout(() => setSaveStatus(null), 3500);
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset all portal customizations to official TREDA defaults?')) {
      const def = adminDataService.resetCMSConfig();
      setConfig(def);
      setSaveStatus('Restored official TREDA brand defaults.');
      setTimeout(() => setSaveStatus(null), 3000);
    }
  };

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* CMS Module Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
              CMS Module
            </span>
            <span className="text-xs text-slate-400">
              Published: {config.publishedAt} {config.isDraft ? '(Draft pending)' : '(Live)'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Paintbrush className="w-5 h-5 text-amber-400" />
            <span>Portal Login Page CMS</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Edit branding, typography, accreditation badges, hero images and institutional messaging displayed on the public Student & User portal.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Restore official defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleSaveDraft}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-amber-950/40 text-amber-400 hover:text-amber-300 text-xs font-bold border border-slate-700 hover:border-amber-700 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            onClick={handlePublish}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-slate-950" />
            <span>Publish Immediately</span>
          </button>
        </div>
      </div>

      {/* Save Notification */}
      {saveStatus && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-800/80 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveStatus}</span>
        </div>
      )}

      {/* Security Safety Banner */}
      <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          <strong className="text-slate-300">Authentication Safety Guard:</strong> Content customizations modify presentation layers only. Core authentication, rate limiting, and CAPTCHA security logic cannot be disabled via this interface.
        </span>
      </div>

      {/* Mode Switcher (Split screen vs Full editor) */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode('split')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
              previewMode === 'split'
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Split View (Editor + Live Preview)
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('editor')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
              previewMode === 'editor'
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Full Editor Only
          </button>
        </div>

        <a
          href={portalLoginUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1"
        >
          <span>Open Live Portal in New Tab</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Main CMS Layout (Split View or Editor) */}
      <div className={`grid gap-6 ${previewMode === 'split' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Editor Form Columns (5 or 12 cols) */}
        <div className={`space-y-6 ${previewMode === 'split' ? 'lg:col-span-6' : 'max-w-4xl'}`}>
          {/* Section 1: Institutional Identity */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              1. Institutional Identity & Headers
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Website Page Title
                </label>
                <input
                  type="text"
                  value={config.siteTitle}
                  onChange={(e) => handleChange('siteTitle', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Organization Legal Name
                </label>
                <input
                  type="text"
                  value={config.organizationName}
                  onChange={(e) => handleChange('organizationName', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Accreditation & Heritage Badge
                </label>
                <input
                  type="text"
                  value={config.accreditationBadge}
                  onChange={(e) => handleChange('accreditationBadge', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Hero Tagline & Storytelling */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              2. Left-Panel Hero & Storytelling Copy
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Primary Headline Tagline
                </label>
                <input
                  type="text"
                  value={config.heroTagline}
                  onChange={(e) => handleChange('heroTagline', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Educational Mission Subtitle
                </label>
                <textarea
                  rows={3}
                  value={config.heroDescription}
                  onChange={(e) => handleChange('heroDescription', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Service Learning Quotation
                </label>
                <textarea
                  rows={2}
                  value={config.quote}
                  onChange={(e) => handleChange('quote', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Quotation Attribution
                </label>
                <input
                  type="text"
                  value={config.quoteAuthor}
                  onChange={(e) => handleChange('quoteAuthor', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Branding Images */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              3. Visual Assets & Media
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <span className="block text-xs font-semibold text-slate-300 mb-2">Portal Logo</span>
                <img
                  src={tredaLogo}
                  alt="Logo"
                  className="w-16 h-16 rounded-xl object-contain mx-auto bg-white p-1 mb-2 border border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => alert('Logo file selector active (stored in asset pipeline).')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 flex items-center gap-1 mx-auto cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Replace Logo</span>
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <span className="block text-xs font-semibold text-slate-300 mb-2">Seminar Hero Banner</span>
                <img
                  src={tredaSeminarHero}
                  alt="Seminar Hero"
                  className="w-full h-16 rounded-xl object-cover mb-2 border border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => alert('Hero banner image uploader ready.')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 flex items-center gap-1 mx-auto cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Replace Photo</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 4: Portal Role Guidance Notices */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              4. Role Descriptions & Contact Details
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Student Login Notice
                </label>
                <input
                  type="text"
                  value={config.studentHint}
                  onChange={(e) => handleChange('studentHint', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Community Learner Login Notice
                </label>
                <input
                  type="text"
                  value={config.userHint}
                  onChange={(e) => handleChange('userHint', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Helpdesk Support Email
                  </label>
                  <input
                    type="email"
                    value={config.contactEmail}
                    onChange={(e) => handleChange('contactEmail', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Helpdesk Helpline Phone
                  </label>
                  <input
                    type="text"
                    value={config.contactPhone}
                    onChange={(e) => handleChange('contactPhone', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-950 border border-slate-800 text-white focus:border-amber-500 outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Interactive Preview Column (6 cols) */}
        {previewMode === 'split' && (
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold flex items-center gap-1.5 text-amber-400">
                <Eye className="w-3.5 h-3.5" />
                <span>Live Rendering Preview (Educational Portal)</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500">{portalLoginUrl}</span>
            </div>

            {/* Mock Portal Preview Card */}
            <div className="rounded-3xl border border-slate-800 bg-[#0b1219] p-5 shadow-2xl overflow-hidden space-y-4">
              {/* Header Badges in Preview */}
              <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
                <div className="flex items-center gap-2 mb-2">
                  <img
                    src={tredaLogo}
                    alt="Logo"
                    className="w-7 h-7 rounded-lg object-contain bg-white p-0.5"
                  />
                  <div>
                    <div className="text-[11px] font-bold text-white uppercase">
                      {config.organizationName}
                    </div>
                    <div className="text-[10px] text-emerald-400">
                      {config.accreditationBadge}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <h3 className="text-base font-extrabold text-white leading-tight">
                    {config.heroTagline}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {config.heroDescription}
                  </p>
                </div>

                <div className="mt-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-[11px] text-slate-300 italic">
                  "{config.quote}"
                  <span className="block not-italic text-[10px] text-emerald-400 mt-1">
                    — {config.quoteAuthor}
                  </span>
                </div>
              </div>

              {/* Authentication Form Card in Preview */}
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-inner">
                <div className="text-center mb-3">
                  <div className="text-xs font-bold text-white">Welcome to Portal Sign In</div>
                  <div className="text-[10px] text-slate-400">Select role: User or Student</div>
                </div>

                {/* 2-Role Switcher Simulation */}
                <div className="grid grid-cols-2 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-3 text-center text-xs font-semibold">
                  <div className="py-1.5 rounded-lg bg-slate-800 text-white">User (Learner)</div>
                  <div className="py-1.5 text-slate-500">Student (Academic ID)</div>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-emerald-950/30 border border-emerald-800/40 text-emerald-300">
                    {config.userHint}
                  </div>
                  <div className="h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center px-2.5 text-slate-500 text-[10px]">
                    Email or Registered Username
                  </div>
                  <div className="h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center px-2.5 text-slate-500 text-[10px]">
                    Password
                  </div>
                  <div className="h-9 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center text-xs">
                    Sign In to Portal →
                  </div>
                </div>
              </div>

              {/* Footer Notice Preview */}
              <div className="text-center text-[10px] text-slate-500 border-t border-slate-800 pt-2">
                <div>Support: {config.contactEmail} • {config.contactPhone}</div>
                <div className="mt-0.5">{config.footerNotice}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

