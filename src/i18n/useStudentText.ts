import { createContext, useContext } from 'react'
import english from './en.json'

export const names = { en: 'English', kn: 'ಕನ್ನಡ', hi: 'हिन्दी', ta: 'தமிழ்' }
export type Language = keyof typeof names
type Dictionary = Record<string, string>
const resources = import.meta.glob<Dictionary>('./*.json', { eager: true, import: 'default' })
const keys = new Map(Object.entries(english).map(([key, value]) => [value.toLowerCase(), key]))

export function translator(language: Language) {
  const dictionary = resources[`./${language}.json`]
  return (source: string) => {
    if (language === 'en' || !source) return source
    const parts = /^(\s*)(.*?)(\s*\(\d+\)|[:：]?\s*)$/s.exec(source)
    if (!parts) return source
    const key = keys.get(parts[2].toLowerCase())
    const value = key && dictionary?.[key]
    return value?.trim() ? parts[1] + value + parts[3] : source
  }
}

export const StudentLanguage = createContext<{ language: Language, change: (lang: Language) => void } | null>(null)
const translators = { en: translator('en'), kn: translator('kn'), hi: translator('hi'), ta: translator('ta') }
export function useStudentText() {
  return translators[useContext(StudentLanguage)?.language ?? 'en']
}
