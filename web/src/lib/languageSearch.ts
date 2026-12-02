import type { Choice } from './languages'

export const simplify = (text: string) => {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es')
}

const rank = (choice: Choice, wanted: string) => {
  const name = simplify(choice.name)
  if (choice.code === wanted) return 0
  if (name.startsWith(wanted)) return 1
  if (name.includes(wanted)) return 2
  return 3
}

export const matching = (choices: Choice[], query: string) => {
  const wanted = simplify(query.trim())
  if (!wanted) return choices
  return choices
    .map((choice) => ({ choice, rank: rank(choice, wanted) }))
    .filter((item) => item.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.choice)
}
