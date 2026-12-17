import React, { useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';
import { initialCMSConfig } from '../../data/initialAdminData';
import type { LoginPageContent } from '../../../../src/types/loginPage';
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

interface CMSState {
  content: LoginPageContent | null;
  revision: number;
  hasDraft: boolean;
  publishedAt: string | null;
}

const endpoint = '/api/v1/admin/login-page';
const defaults = { ...initialCMSConfig, logoUrl: '', heroImageUrl: '' };
const textError = (err: unknown) => {
  const message = err instanceof Error ? err.message : 'The login page update failed.';
  try {
    const errors = JSON.parse(message);
    if (Array.isArray(errors)) {
      return errors.map(item => item.loc?.at(-1) + ': ' + item.msg).join(' ');
    }
  } catch { /* Use the API error message. */ }
  return message;
};

export const LoginPageCMS: React.FC = () => {
  const connected = adminAuthService.isBackendConfigured();
  const [config, setConfig] = useState<CMSLoginPageConfig>(() => connected ? defaults : adminDataService.getCMSConfig());
  const [revision, setRevision] = useState(0);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [officialDefaults, setOfficialDefaults] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [ready, setReady] = useState(!connected);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previewMode, setPreviewMode] = useState<'editor' | 'split'>('split');
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const portalBaseUrl = (import.meta.env.VITE_PORTAL_URL || 'http://localhost:5173').replace(/\/$/, '');
  const portalLoginUrl = `${portalBaseUrl}/login`;

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    adminAuthService.request<CMSState>(endpoint, { signal: controller.signal })
      .then(state => {
        if (controller.signal.aborted) return;
        setConfig({ ...defaults, ...state.content });
        setOfficialDefaults(!state.content);
        setRevision(state.revision);
        setPublishedAt(state.publishedAt);
        setHasDraft(state.hasDraft);
        setDirty(false);
        setReady(true);
      })
      .catch(err => { if (!controller.signal.aborted) setError(textError(err)); });
    return () => controller.abort();
  }, [connected, reload]);

  const handleChange = (field: keyof LoginPageContent, value: string) => {
    if (busy || !ready) return;
    setConfig(prev => ({ ...prev, [field]: value }));
    setOfficialDefaults(false);
    setDirty(true);
  };

  const persist = async (publish: boolean) => {
    if (!ready || busy) return;
    setError('');
    setSaveStatus(null);
    if (!connected) {
      setConfig(adminDataService.updateCMSConfig(config, publish));
      setSaveStatus('Saved in this browser for demo mode.');
      setDirty(false);
      return;
    }
    const content: LoginPageContent = {
      siteTitle: config.siteTitle, organizationName: config.organizationName,
      accreditationBadge: config.accreditationBadge, heroTagline: config.heroTagline,
      heroDescription: config.heroDescription, quote: config.quote, quoteAuthor: config.quoteAuthor,
      logoUrl: config.logoUrl, heroImageUrl: config.heroImageUrl, contactEmail: config.contactEmail,
      contactPhone: config.contactPhone, footerNotice: config.footerNotice, studentHint: config.studentHint, userHint: config.userHint,
    };
    setBusy(true);
    try {
      const state = await adminAuthService.request<CMSState>(endpoint + (publish ? '/publish' : '/draft'), {
        method: publish ? 'POST' : 'PUT',
        body: JSON.stringify({ revision, content: officialDefaults ? null : content }),
      });
      setConfig({ ...defaults, ...state.content });
      setRevision(state.revision);
      setHasDraft(state.hasDraft);
      setPublishedAt(state.publishedAt);
      setDirty(false);
      setSaveStatus(publish ? 'Published to the public login page.' : 'Draft saved.');
    } catch (err) { setError(textError(err)); }
    finally { setBusy(false); }
  };

  const handleResetDefaults = () => {
    setConfig(defaults);
    setOfficialDefaults(true);
    setDirty(true);
    setError('');
    setSaveStatus('Official TREDA defaults loaded in the editor. Publish to apply them publicly.');
  };

  function changeImage(field: 'logoUrl' | 'heroImageUrl', file?: File) {
    if (!file || busy || !ready) return;
    setError('');
    if (file.size > 2 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a PNG, JPEG, or WebP image of up to 2 MiB.');
      return;
    }
    setBusy(true);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const value = reader.result;
        setConfig(old => ({ ...old, [field]: value }));
        setOfficialDefaults(false);
        setDirty(true);
      }
    };
    reader.onerror = () => setError('The selected image could not be read.');
    reader.onloadend = () => setBusy(false);
    reader.readAsDataURL(file);
  }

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
              {connected ? (publishedAt ? 'Published ' + new Date(publishedAt).toLocaleString() : 'Public page uses official defaults') : 'Demo mode'}
              {dirty ? ' ? Unsaved edits' : hasDraft ? ' ? Saved draft pending publication' : ''}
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
            disabled={busy || !ready}
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Restore official defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            disabled={busy || !ready}
            onClick={() => void persist(false)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-amber-950/40 text-amber-400 hover:text-amber-300 text-xs font-bold border border-slate-700 hover:border-amber-700 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            disabled={busy || !ready}
            onClick={() => void persist(true)}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-slate-950" />
            <span>Publish Immediately</span>
          </button>
        </div>
      </div>

      {connected && !ready && !error && <p role="status" className="text-sm text-slate-300">Loading login page content...</p>}
      {error && <div className="rounded-xl border border-rose-700 p-3 text-sm text-rose-300">
        <p role="alert">{error}</p>
        {connected && <button type="button" disabled={busy} className="mt-2 underline" onClick={() => {
          if (dirty && !window.confirm('Reload the saved login page and discard unsaved changes?')) return;
          setReady(false);
          setError('');
          setSaveStatus(null);
          setReload(value => value + 1);
        }}>Reload saved content</button>}
      </div>}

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
        <fieldset disabled={busy || !ready} className={`min-w-0 space-y-6 ${previewMode === 'split' ? 'lg:col-span-6' : 'max-w-4xl'}`}>
          {/* Section 1: Institutional Identity */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              1. Institutional Identity & Headers
            </h2>

            <div className="space-y-3">
              <div>
                <label htmlFor="cms-siteTitle" className="block text-xs font-semibold text-slate-300 mb-1">
                  Website Page Title
                </label>
                <input id="cms-siteTitle"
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
                <label htmlFor="cms-heroTagline" className="block text-xs font-semibold text-slate-300 mb-1">
                  Primary Headline Tagline
                </label>
                <input id="cms-heroTagline"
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
                  src={(config.logoUrl.startsWith("data:") && config.logoUrl) || tredaLogo}
                  alt="Logo"
                  className="w-16 h-16 rounded-xl object-contain mx-auto bg-white p-1 mb-2 border border-slate-700"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-200">
                  <UploadCloud className="h-3.5 w-3.5" />
                  Replace Logo
                  <input type="file" aria-label="Replace Logo" className="sr-only" accept="image/png,image/jpeg,image/webp"
                    disabled={busy || !ready} onChange={event => {
                      changeImage('logoUrl', event.target.files?.[0]);
                      event.target.value = '';
                    }} />
                </label>
                {config.logoUrl.startsWith('data:') && <button type="button" className="ml-2 text-xs underline"
                  disabled={busy || !ready} onClick={() => handleChange('logoUrl', '')}>Use default</button>}
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <span className="block text-xs font-semibold text-slate-300 mb-2">Seminar Hero Banner</span>
                <img
                  src={(config.heroImageUrl.startsWith("data:") && config.heroImageUrl) || tredaSeminarHero}
                  alt="Seminar Hero"
                  className="w-full h-16 rounded-xl object-cover mb-2 border border-slate-700"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-200">
                  <UploadCloud className="h-3.5 w-3.5" />
                  Replace Photo
                  <input type="file" aria-label="Replace Photo" className="sr-only" accept="image/png,image/jpeg,image/webp"
                    disabled={busy || !ready} onChange={event => {
                      changeImage('heroImageUrl', event.target.files?.[0]);
                      event.target.value = '';
                    }} />
                </label>
                {config.heroImageUrl.startsWith('data:') && <button type="button" className="ml-2 text-xs underline"
                  disabled={busy || !ready} onClick={() => handleChange('heroImageUrl', '')}>Use default</button>}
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
              <label className="block text-xs font-semibold text-slate-300">
                Footer notice
                <textarea className="mt-1 block w-full rounded-xl border border-slate-700 bg-slate-950 p-2 text-slate-100"
                  rows={2} value={config.footerNotice} onChange={event => handleChange('footerNotice', event.target.value)} />
              </label>
            </div>
          </div>
        </fieldset>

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
              <img src={(config.heroImageUrl.startsWith('data:') && config.heroImageUrl) || tredaSeminarHero}
                alt="Hero preview" className="h-28 w-full rounded-xl object-cover" />
              {/* Header Badges in Preview */}
              <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
                <div className="flex items-center gap-2 mb-2">
                  <img
                    src={(config.logoUrl.startsWith("data:") && config.logoUrl) || tredaLogo}
                    alt="Logo"
                    className="w-7 h-7 rounded-lg object-contain bg-white p-0.5"
                  />
                  <div>
                    <div className="text-[11px] font-bold text-white uppercase">
                      {config.siteTitle}
                    </div>
                    <div className="text-[11px] text-slate-300">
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
                  <p className="text-slate-300">{config.studentHint}</p>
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

