// Keeps styling central: colours and font sizes come only from src/ui/tokens.css.
// Fails on raw colours or font sizes elsewhere, and on var(--x) with no definition.
//   node scripts/check-styles.mjs
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const tokensFile = 'src/ui/tokens.css'

function filesIn(dir, pattern) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return filesIn(path, pattern)
    return pattern.test(entry.name) ? [path] : []
  })
}

const problems = []
const report = (file, index, text, message) => {
  const line = text.slice(0, index).split('\n').length
  problems.push(`${relative(root, file)}:${line} ${message}`)
}

const cssFiles = filesIn(join(root, 'src'), /\.css$/)
const defined = new Set()
for (const file of cssFiles) {
  for (const match of readFileSync(file, 'utf8').matchAll(/(--[a-z0-9-]+)\s*:/gi)) defined.add(match[1])
}

// Custom properties components set in style objects, such as { '--fill': '40%' }.
for (const file of filesIn(join(root, 'src'), /\.tsx?$/)) {
  for (const match of readFileSync(file, 'utf8').matchAll(/['"](--[a-z0-9-]+)['"]\s*:/gi)) defined.add(match[1])
}

const rawColour = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b|\b(?:rgba?|hsla?)\(|(?<![\w-])(?:white|black|red|green|blue|gray|grey|orange|yellow)(?![\w-])/gi

// Module class names are the file name plus the class, so file names must be unique.
const moduleNames = new Map()
for (const file of cssFiles.filter((path) => path.endsWith('.module.css'))) {
  const name = file.split('/').pop()
  if (moduleNames.has(name)) problems.push(`${relative(root, file)} has the same name as ${relative(root, moduleNames.get(name))}`)
  moduleNames.set(name, file)
}
for (const file of cssFiles) {
  if (relative(root, file) === tokensFile) continue
  const text = readFileSync(file, 'utf8')
  for (const declaration of text.matchAll(/([{;]\s*)((?:--)?[a-z][a-z0-9-]*)\s*:\s*([^;{}]+)/gi)) {
    const [, lead, property, value] = declaration
    const at = declaration.index + lead.length
    for (const colour of value.matchAll(rawColour)) report(file, at, text, `raw colour ${colour[0]} in ${property}; use a token`)
    if (property === 'font-size' && /\d(px|rem|em)\b/.test(value)) report(file, at, text, `raw font-size ${value.trim()}; use a --text-* token`)
  }
  for (const use of text.matchAll(/var\((--[a-z0-9-]+)/gi)) {
    if (!defined.has(use[1])) report(file, use.index, text, `${use[1]} is not defined`)
  }
}

for (const file of filesIn(join(root, 'src'), /\.(tsx?|jsx?)$/)) {
  if (/\.test\.tsx?$/.test(file)) continue
  const text = readFileSync(file, 'utf8')
  for (const colour of text.matchAll(/['"`]#(?:[0-9a-f]{6}|[0-9a-f]{3})['"`]/gi)) report(file, colour.index, text, `raw colour ${colour[0]}; use a token`)
  for (const use of text.matchAll(/var\((--[a-z0-9-]+)/gi)) {
    if (!defined.has(use[1])) report(file, use.index, text, `${use[1]} is not defined`)
  }
}

if (problems.length) {
  console.error(problems.join('\n'))
  console.error(`\n${problems.length} styling problem${problems.length === 1 ? '' : 's'}: colours and font sizes belong in ${tokensFile}.`)
  process.exit(1)
}
console.log('Styles use tokens only.')
