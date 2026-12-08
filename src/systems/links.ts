import { isWebAddress } from '../domain/domain'
import type { WebLink } from '../domain/types'
import { strings } from '../strings'
import { CommandError } from './winery'

/** Drops empty rows and trims the rest; each link needs a web address, and is named by it when unnamed. */
export function cleanLinks(links: WebLink[]): WebLink[] {
  return links
    .map((link) => ({ ...link, name: link.name.trim(), url: link.url.trim() }))
    .filter((link) => link.name || link.url)
    .map((link) => {
      if (!isWebAddress(link.url)) throw new CommandError(strings.links.invalid(link.name || link.url))
      return { ...link, name: link.name || link.url }
    })
}
