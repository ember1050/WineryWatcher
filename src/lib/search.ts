/**
 * How the app's searches match (Emma, 2026-12-24: "soft so that you dont need to type everything
 * perfect"): every word, in any order; ä, ö, ü, and ß match a, o, u, and ss; and when nothing
 * matches exactly, a word a letter off still finds close matches. Codes and numbers such as A01
 * or 2026-PN-006 always match exactly, since there one letter is another tank or wine.
 */

/** Text as searches compare it: lower case, without accents, ß as ss. */
export function fold(text: string) {
  return text.toLocaleLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{Mn}/gu, '')
}

/** The words of a search, as compared. */
export function searchWords(query: string) {
  return fold(query).split(/\s+/).filter(Boolean)
}

/** Words a typo is forgiven in: four letters or more, and letters only. */
export const forgiving = (word: string) => word.length >= 4 && /^\p{L}+$/u.test(word)

/** Whether two words are the same but for one letter wrong, missing, or added, or two next to each other swapped. */
export function withinOneEdit(left: string, right: string) {
  if (left === right) return true
  if (Math.abs(left.length - right.length) > 1) return false
  if (left.length === right.length) {
    const differ = [...left].flatMap((letter, index) => (letter === right[index] ? [] : [index]))
    if (differ.length === 1) return true
    const [first, second] = differ
    return differ.length === 2 && second === first + 1 && left[first] === right[second] && left[second] === right[first]
  }
  const [shorter, longer] = left.length < right.length ? [left, right] : [right, left]
  let same = 0
  while (same < shorter.length && shorter[same] === longer[same]) same += 1
  return shorter.slice(same) === longer.slice(same + 1)
}

/** A name's words as compared: folded, and split wherever there's anything but a letter or digit. */
const nameWords = (name: string) => fold(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Words that seem the same: equal, or words of letters a letter off, one of them four letters or more. */
const sameWord = (left: string, right: string) =>
  left === right || (/^\p{L}+$/u.test(left) && /^\p{L}+$/u.test(right) && Math.max(left.length, right.length) >= 4 && withinOneEdit(left, right))

/**
 * The item a new name seems to repeat (Emma 2026-12-28): the same words in any order, but for case,
 * accents, or punctuation, or with a word a letter off. Codes and numbers must match exactly. One that
 * matches word for word comes before one a letter off.
 */
export function sameAs<T extends { name: string }>(name: string, items: T[]): T | undefined {
  const words = nameWords(name)
  if (words.length === 0) return undefined
  const matches = (item: T, same: (left: string, right: string) => boolean) => {
    const left = nameWords(item.name)
    if (left.length !== words.length) return false
    return words.every((word) => {
      const at = left.findIndex((other) => same(word, other))
      if (at >= 0) left.splice(at, 1)
      return at >= 0
    })
  }
  return items.find((item) => matches(item, (left, right) => left === right)) ?? items.find((item) => matches(item, sameWord))
}

/** Whether a forgiving word, a letter off, is a word of the text or how one starts. */
function nearly(word: string, textWords: string[]) {
  if (!forgiving(word)) return false
  return textWords.some((candidate) =>
    [candidate, ...[word.length - 1, word.length, word.length + 1].filter((length) => length < candidate.length).map((length) => candidate.slice(0, length))].some(
      (start) => withinOneEdit(word, start),
    ),
  )
}

/** Whether every word is in the text, in any order. Close lets a forgiving word be a letter off. */
export function matchesWords(text: string, words: string[], close = false) {
  const folded = fold(text)
  if (words.every((word) => folded.includes(word))) return true
  if (!close) return false
  const textWords = folded.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return words.every((word) => folded.includes(word) || nearly(word, textWords))
}

/** Whether a search could find close matches: some word is one a typo is forgiven in. */
export const canBeClose = (words: string[]) => words.some(forgiving)

/**
 * The items whose text has every word. When none do, the ones that match closely, with `close`
 * set so the screen can say they aren't exact.
 */
export function search<T>(items: T[], textOf: (item: T) => string, query: string) {
  const words = searchWords(query)
  if (words.length === 0) return { found: items, close: false }
  const exact = items.filter((item) => matchesWords(textOf(item), words))
  if (exact.length > 0 || !canBeClose(words)) return { found: exact, close: false }
  const found = items.filter((item) => matchesWords(textOf(item), words, true))
  return { found, close: found.length > 0 }
}
