import { describe, expect, it } from 'vitest'
import { readSetting, savedChoice, writeSetting } from './settings'

describe('savedChoice', () => {
  it('uses the saved value only when it is still one of the choices', () => {
    expect(savedChoice('small', ['tiny', 'small', 'medium'], 'medium')).toBe('small')
    expect(savedChoice('large-v2', ['tiny', 'small', 'medium'], 'medium')).toBe('medium')
    expect(savedChoice(null, ['tiny', 'small', 'medium'], 'medium')).toBe('medium')
  })
})

describe('readSetting and writeSetting', () => {
  it('do not fail where the browser cannot save', () => {
    expect(writeSetting('model', 'small')).toBe(false)
    expect(readSetting('model')).toBeNull()
  })
})
