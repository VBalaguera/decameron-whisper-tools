import { describe, expect, it } from 'vitest'
import { toSeconds } from './timestamps'

describe('toSeconds', () => {
  it('reads minutes, seconds and milliseconds', () => {
    expect(toSeconds('00:05.000')).toBe(5)
    expect(toSeconds('02:30.500')).toBe(150.5)
  })

  it('reads hours too', () => {
    expect(toSeconds('01:02:03.500')).toBe(3723.5)
  })
})
