export const toSeconds = (stamp: string) => {
  return stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0)
}
