import type { Language } from '../api'

export type Choice = { code: string; name: string }

const FIRST_LANGUAGES = ['es', 'en']

export const capitalized = (name: string) => {
  return name.charAt(0).toLocaleUpperCase('es') + name.slice(1)
}

export const languageChoices = (languages: Language[]): Choice[] => {
  const choices = languages.map(({ code, name }) => ({ code, name: capitalized(name) }))
  const first = FIRST_LANGUAGES.flatMap((code) => choices.filter((choice) => choice.code === code))
  const rest = choices
    .filter((choice) => !FIRST_LANGUAGES.includes(choice.code))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return [{ code: 'auto', name: 'Detectar automáticamente' }, ...first, ...rest]
}
