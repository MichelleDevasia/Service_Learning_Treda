import { useContext, useState, type ReactNode } from 'react'
import { names, StudentLanguage, useStudentText, type Language } from './useStudentText'
import './student.css'

export function StudentLanguageProvider({ children }: { children: ReactNode }) {
  const [language, change] = useState<Language>('en')
  return <StudentLanguage.Provider value={{ language, change }}>
    <div className="student-language" lang={language}>{children}</div>
  </StudentLanguage.Provider>
}

export function LanguageSelector() {
  const context = useContext(StudentLanguage)
  const t = useStudentText()
  if (!context) return null
  return <select aria-label={t('Language')} value={context.language}
    onChange={event => context.change(event.target.value as Language)}
    className="min-h-9 rounded-lg border border-slate-600 bg-slate-900 px-1 text-sm text-white focus-visible:outline-2 focus-visible:outline-teal-300 sm:px-2">
    {Object.entries(names).map(([code, name]) => <option key={code} lang={code} value={code}>{name}</option>)}
  </select>
}
