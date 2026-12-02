import { describe, expect, it } from 'vitest'
import { matching, simplify } from './languageSearch'

const choices = [
  { code: 'auto', name: 'Detectar automáticamente' },
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'Inglés' },
  { code: 'ar', name: 'Árabe' },
  { code: 'el', name: 'Griego' },
  { code: 'sl', name: 'Esloveno' },
]

const codes = (query: string) => {
  return matching(choices, query).map((choice) => choice.code)
}

describe('simplify', () => {
  it('removes accents and upper case', () => {
    expect(simplify('Árabe Inglés ÑU')).toBe('arabe ingles nu')
  })
})

describe('matching', () => {
  it('returns every choice for an empty or blank query', () => {
    expect(codes('')).toEqual(choices.map((choice) => choice.code))
    expect(codes('   ')).toEqual(choices.map((choice) => choice.code))
  })

  it('ignores accents, upper case and surrounding spaces', () => {
    expect(codes('  ARABE ')).toEqual(['ar'])
    expect(codes('inglés')).toEqual(['en'])
  })

  it('puts the exact code first, then names that start with the query, then names that contain it', () => {
    expect(codes('es')).toEqual(['es', 'sl', 'en'])
    expect(codes('e')).toEqual(['es', 'sl', 'auto', 'en', 'ar', 'el'])
  })

  it('returns nothing when no language matches', () => {
    expect(codes('klingon')).toEqual([])
  })
})
