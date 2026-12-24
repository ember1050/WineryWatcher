// Stops a deploy while CHANGELOG.md lists changes under Unreleased. Every push to main
// goes live, so those changes need their version heading first, or the app tells no one.
//   node scripts/check-release.mjs
import { readFileSync } from 'node:fs'

const lines = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split('\n')
const start = lines.findIndex((line) => /^## Unreleased\s*$/.test(line))
const end = start === -1 ? -1 : lines.findIndex((line, index) => index > start && line.startsWith('## '))
const waiting = start === -1 ? [] : lines.slice(start + 1, end === -1 ? undefined : end).filter((line) => line.startsWith('- '))

if (waiting.length > 0) {
  console.error(
    `CHANGELOG.md lists ${waiting.length} change(s) under Unreleased. Rename it to this release's version, YYMMDD.Major.Minor.Patch, and start a new, empty Unreleased above it.`,
  )
  process.exit(1)
}
console.log('CHANGELOG.md has nothing waiting under Unreleased.')
