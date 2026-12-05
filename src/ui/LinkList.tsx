import { isWebAddress } from '../domain/domain'
import styles from './LinkList.module.css'
import { Icon } from './ui'

/** Links that open in a new tab. Anything but a web address is left out. */
export function LinkList({ label, links }: { label: string; links: Array<{ id: string; name: string; url: string }> }) {
  const safe = links.filter((link) => isWebAddress(link.url))
  if (safe.length === 0) return null
  return (
    <ul aria-label={label} className={styles.links}>
      {safe.map((link) => (
        <li key={link.id}>
          <a className={styles.link} href={link.url} rel="noopener noreferrer" target="_blank">
            <Icon name="file" size={13} />
            {link.name}
          </a>
        </li>
      ))}
    </ul>
  )
}
