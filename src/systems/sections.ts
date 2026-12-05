import type { CellarSection } from '../domain/types'
import { strings } from '../strings'
import { CommandError, type Command } from './winery'

/** Replaces the sections drawn on one cellar's map, as saved from the layout editor. */
export const saveSections: Command<{ cellarId: string; sections: CellarSection[] }> = (state, { cellarId, sections }) => {
  const named = sections.map((section) => ({ ...section, cellarId, name: section.name.trim() }))
  if (named.some((section) => !section.name)) throw new CommandError(strings.map.sections.nameRequired)
  return {
    changes: { cellarSections: [...state.cellarSections.filter((section) => section.cellarId !== cellarId), ...named] },
  }
}
