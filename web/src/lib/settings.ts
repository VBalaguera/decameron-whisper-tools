const PREFIX = 'decameron.'

export const readSetting = (name: string) => {
  try {
    return localStorage.getItem(PREFIX + name)
  } catch {
    return null
  }
}

export const writeSetting = (name: string, value: string) => {
  try {
    localStorage.setItem(PREFIX + name, value)
    return true
  } catch {
    return false
  }
}

export const savedChoice = (saved: string | null, allowed: string[], fallback: string) => {
  return saved !== null && allowed.includes(saved) ? saved : fallback
}
