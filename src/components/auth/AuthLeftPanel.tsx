import type { LoginPageContent } from '../../types/loginPage';
import React, { useState, useEffect } from 'react';
import { HeartPulse, BookOpen, Users, Award, ShieldCheck, ChevronRight, Phone } from 'lucide-react';
import tredaLogo from '../../assets/treda-logo-reverse.png';
import heroBg from '../../assets/treda-seminar-hero.jpg';

interface Pillar {
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
}

const PILLARS: Pillar[] = [
  {
    title: 'Counselling & Psychology',
    subtitle: 'Postgraduate MSc & MA degrees in Counselling Psychology in affiliation with MLCU, CBT clinical skills, and psychotherapy.',
    badge: 'Academic Programs',
    icon: <BookOpen className="w-4 h-4 text-emerald-400" />,
  },
  {
    title: 'Addiction Rehabilitation & Therapy',
    subtitle: 'Clinical addiction counselling, therapeutic intervention methods, and 30-day residential rehabilitation training.',
    badge: 'Clinical Excellence',
    icon: <HeartPulse className="w-4 h-4 text-emerald-400" />,
  },
  {
    title: 'Social Work & Community Development',
    subtitle: 'Master of Social Work (MSW) specialised in Medical & Psychiatry, field placements, and grassroots community empowerment.',
    badge: 'Fieldwork & Impact',
    icon: <Users className="w-4 h-4 text-emerald-400" />,
  },
  {
    title: 'Professional Internships & Training',
    subtitle: 'Accredited certificate courses, university internship supervision, school counselling, and certified seminar workshops.',
    badge: 'Career Training',
    icon: <Award className="w-4 h-4 text-emerald-400" />,
  },
];

export const AuthLeftPanel: React.FC<{ content?: LoginPageContent | null }> = ({ content }) => {
  const [activePillarIndex, setActivePillarIndex] = useState(0);

  // Auto-rotate pillars every 6 seconds with manual override dots
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    function updateRotation() {
      window.clearInterval(timer);
      if (!motion.matches) {
        timer = window.setInterval(() => {
          setActivePillarIndex((prev) => (prev + 1) % PILLARS.length);
        }, 6000);
      }
    }
    updateRotation();
    motion.addEventListener('change', updateRotation);
    return () => {
      window.clearInterval(timer);
      motion.removeEventListener('change', updateRotation);
    };
  }, []);

  const activePillar = PILLARS[activePillarIndex];

  return (
    <div className="story w-full flex flex-col text-ink">
      <div className="story-photo">
        <img
          src={content?.heroImageUrl || heroBg}
          alt="TREDA Psychology and Counselling Seminar"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      </div>

      {/* Top Header: Logo and Organization Identification */}
      <div className="story-heading">
        <div className="flex items-center gap-3.5">
          <img
            src={content?.logoUrl || tredaLogo}
            alt="TREDA Official Emblem"
            className="h-12 w-auto object-contain"
            onError={(e) => {
              // Graceful fallback to text if image fails
              (e.currentTarget as HTMLElement).style.display = 'none';
            }}
          />
          <div className="text-left border-l border-white/20 pl-3">
            <span className="institution">
              {content?.siteTitle || "TREDA BANGALORE"}
            </span>
            <span className="block text-[11px] text-slate-300 font-medium">
              {content?.organizationName || "Training Institute & Educational Portal"}
            </span>
          </div>
        </div>

        {/* Credibility Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-clay">
          {content ? (content.accreditationBadge && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-950/60 px-2.5 py-1">
              <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-400" />
              {content.accreditationBadge}
            </span>
          )) : <>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-600/30">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>30+ Years of Service (Est. 1993)</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/60 border border-slate-700/60 text-slate-300">
            <span>OCD Fathers • NITI Aayog Registered</span>
          </span>
          </>}
        </div>
      </div>

      {/* Center Hero: Taglines & Rotating Focus Pillars */}
      <div className="story-copy">
        <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.15] text-white">
          {content ? content.heroTagline : <>Learning that empowers.{' '}
          <span className="block italic text-clay">
            Knowledge that transforms.
          </span></>}
        </h1>

        <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed font-normal">
          {content ? content.heroDescription : "Explore education, psychology, counselling and social development through structured learning, clinical fieldwork, and professional training."}
        </p>

        {content?.quote && (
          <blockquote className="mt-4 border-l-2 border-emerald-400/60 pl-3 text-sm italic text-slate-200">
            {content.quote}
            {content.quoteAuthor && <cite className="mt-1 block text-xs not-italic text-emerald-300">{content.quoteAuthor}</cite>}
          </blockquote>
        )}
        {/* Dynamic Pillar Card */}
        <div className="mt-6 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-x-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-900/50 border border-emerald-700/40">
                {activePillar.icon}
              </span>
              <span className="text-xs uppercase font-bold tracking-wider text-emerald-400">
                {activePillar.badge}
              </span>
            </div>
            {/* Carousel navigation dots */}
            <div className="flex items-center" role="group" aria-label="Educational Highlights">
              {PILLARS.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActivePillarIndex(idx)}
                  aria-pressed={idx === activePillarIndex}
                  className={`story-dot ${
                    idx === activePillarIndex ? 'text-clay' : 'text-slate-500'
                  }`}
                  aria-label={`Show highlight ${idx + 1}`}
                />
              ))}
            </div>
          </div>

          <h3 className="text-base font-semibold text-white tracking-wide">
            {activePillar.title}
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-normal">
            {activePillar.subtitle}
          </p>
        </div>
      </div>

      {/* Bottom Footer Details: Authentic Contact & Academic Affiliation */}
      <div className="story-footer border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center gap-4">
          <a
            href={'tel:' + (content?.contactPhone || '+919036370469').replace(/[^+0-9]/g, '')}
            className="flex items-center gap-1.5 hover:text-emerald-300 transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-emerald-400" />
            <span>Training Institute {content?.contactPhone || "+91 9036370469"}</span>
          </a>
          <span className="hidden sm:inline text-slate-600">•</span>
          <span className="hidden sm:inline text-slate-300">Sarjapur Road, Bangalore</span>
        </div>

        <a
          href="https://www.tredabangalore.org/en/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
        >
          <span>Official Organization</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};
