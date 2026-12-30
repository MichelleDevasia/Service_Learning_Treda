import type { LoginPageContent } from '../../types/loginPage';
import React, { useState } from 'react';
import { ExternalLink, X, Mail, Phone, MapPin, Shield, FileText } from 'lucide-react';

export const Footer: React.FC<{ loginContent?: LoginPageContent | null; compact?: boolean; hint?: string }> = ({ loginContent, compact, hint }) => {
  const [activeModal, setActiveModal] = useState<'privacy' | 'terms' | 'contact' | null>(null);

  return (
    <>
      {compact ? <footer className="login-links">
        <button onClick={() => setActiveModal('contact')}>Need help?</button>
        <button onClick={() => setActiveModal('privacy')}>Privacy</button>
        <button onClick={() => setActiveModal('terms')}>Terms</button>
      </footer> : <footer className="w-full py-6 px-4 sm:px-8 border-t border-slate-800/80 bg-slate-950/70 text-slate-400 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
            <span className="font-semibold text-slate-300">
              © {new Date().getFullYear()} TREDA Bangalore.
            </span>
            <span className="hidden sm:inline text-slate-700">|</span>
            <span className="text-[11px] text-slate-400">
              {loginContent ? loginContent.footerNotice : "Treatment, Rehabilitation and Education of Drug Abuse (Run by OCD Fathers)"}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            <a
              href="https://www.tredabangalore.org/en/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-emerald-400 transition-colors inline-flex items-center gap-1"
            >
              <span>Official Website</span>
              <ExternalLink className="w-3 h-3" />
            </a>

            <button
              type="button"
              onClick={() => setActiveModal('privacy')}
              className="hover:text-slate-200 transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('terms')}
              className="hover:text-slate-200 transition-colors cursor-pointer"
            >
              Terms & Conditions
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('contact')}
              className="hover:text-slate-200 transition-colors cursor-pointer"
            >
              Contact & Support
            </button>
          </div>
        </div>
      </footer>}

      {/* Privacy Policy Modal */}
      {activeModal === 'privacy' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 text-left shadow-2xl relative max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-emerald-400">
                <Shield className="w-5 h-5" />
                <h3 className="text-base font-semibold text-white">Privacy Policy</h3>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto py-4 text-xs text-slate-300 space-y-3 leading-relaxed">
              <p>
                <strong>TREDA Bangalore</strong> (Treatment, Rehabilitation and Education of Drug Abuse) respects individual confidentiality and clinical data privacy in accordance with Indian information technology regulations.
              </p>
              <p>
                1. <strong>Academic and Learner Data:</strong> Information collected during registration (name, contact details, enrollment records) is strictly utilized for educational management, coursework verification, and institutional credentials.
              </p>
              <p>
                2. <strong>Confidentiality in Counselling & Psychology:</strong> TREDA maintains ethical boundaries adhering to clinical psychology and social work standards. Case study submissions, clinical journals, and client notes handled by students are strictly de-identified.
              </p>
              <p>
                3. <strong>Data Security:</strong> We implement encrypted transmission, role-based database access, and secure authentication tokens. No credentials or passwords are exchanged in plaintext.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-800 text-right">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terms & Conditions Modal */}
      {activeModal === 'terms' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 text-left shadow-2xl relative max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-emerald-400">
                <FileText className="w-5 h-5" />
                <h3 className="text-base font-semibold text-white">Terms & Conditions of Portal Usage</h3>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto py-4 text-xs text-slate-300 space-y-3 leading-relaxed">
              <p>
                Welcome to the <strong>TREDA Educational & Training Portal</strong>. By accessing this platform, users agree to abide by the academic code of conduct:
              </p>
              <p>
                1. <strong>Institutional Credential Integrity:</strong> Student accounts are non-transferable and issued solely to admitted students. Unauthorized sharing of credentials constitutes grounds for academic discipline.
              </p>
              <p>
                2. <strong>Administrative Oversight:</strong> System administrators reserve the right to audit login sessions and revoke unauthorized access.
              </p>
              <p>
                3. <strong>Educational Resources:</strong> All curricular materials, lecture outlines, case studies, and certification contents are intellectual property of TREDA and affiliated bodies.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-800 text-right">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-medium cursor-pointer"
              >
                Accept & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contact & Support Modal */}
      {activeModal === 'contact' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 text-left shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h3 className="text-base font-semibold text-white">TREDA Support & Campus Helpdesk</h3>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3.5 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white block">Campus Address:</span>
                  <span>Doddakannelli, Carmelaram Post, Sarjapur Road, Bangalore - 560035, Karnataka, India</span>
                </div>
              </div>

              {compact && hint && <p className="mb-3">{hint}</p>}
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white block">Department Helplines:</span>
                  <p>• Training Institute & Courses: {loginContent?.contactPhone || "+91 9036370469"}</p>
                  <p>• Counselling Department: +91 9740628263 / +91 9611393454</p>
                  <p>• De-Addiction Center: +91 8123592753 / 080 28439505</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white block">Email:</span>
                  <a href={'mailto:' + (loginContent?.contactEmail || 'bangaloretreda@gmail.com')}>
                    {loginContent?.contactEmail || 'bangaloretreda@gmail.com'}
                  </a>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-800 text-right">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
