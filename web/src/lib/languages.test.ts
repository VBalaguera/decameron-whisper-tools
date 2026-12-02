import { describe, expect, it } from 'vitest'
import { capitalized, languageChoices } from './languages'

describe('capitalized', () => {
  it('puts the first letter in upper case, accents included', () => {
    expect(capitalized('español')).toBe('Español')
    expect(capitalized('árabe')).toBe('Árabe')
    expect(capitalized('')).toBe('')
  })
})

describe('languageChoices', () => {
  const languages = [
    { code: 'de', name: 'alemán' },
    { code: 'en', name: 'inglés' },
    { code: 'ar', name: 'árabe' },
    { code: 'es', name: 'español' },
    { code: 'bg', name: 'búlgaro' },
  ]

  it('starts with automatic detection, then Spanish and English, then the rest in Spanish order', () => {
    expect(languageChoices(languages)).toEqual([
      { code: 'auto', name: 'Detectar automáticamente' },
      { code: 'es', name: 'Español' },
      { code: 'en', name: 'Inglés' },
      { code: 'de', name: 'Alemán' },
      { code: 'ar', name: 'Árabe' },
      { code: 'bg', name: 'Búlgaro' },
    ])
  })

  it('leaves out Spanish or English when the server does not send them', () => {
    expect(languageChoices([{ code: 'fr', name: 'francés' }]).map((choice) => choice.code)).toEqual(['auto', 'fr'])
  })

  it('offers only automatic detection while there are no languages', () => {
    expect(languageChoices([])).toEqual([{ code: 'auto', name: 'Detectar automáticamente' }])
  })
})
