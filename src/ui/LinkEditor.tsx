import type { WebLink } from '../domain/types'
import { strings } from '../strings'
import { Button } from './Button'
import { Field } from './Field'
import { Input } from './Input'
import styles from './LinkEditor.module.css'

const l = strings.links

/** Rows of named web links to edit; empty rows are dropped when the form is saved. */
export function LinkEditor({
  addLabel = l.add,
  hint = l.hint,
  legend = l.title,
  links,
  nameLabel = l.name,
  onChange,
}: {
  addLabel?: string
  hint?: string
  legend?: string
  links: WebLink[]
  nameLabel?: string
  onChange: (links: WebLink[]) => void
}) {
  const change = (id: string, update: Partial<WebLink>) =>
    onChange(links.map((link) => (link.id === id ? { ...link, ...update } : link)))
  return (
    <fieldset className={styles.editor}>
      <legend className={styles.legend}>{legend}</legend>
      {links.map((link) => (
        <div className={styles.row} key={link.id}>
          <Field label={nameLabel}>
            <Input onChange={(event) => change(link.id, { name: event.target.value })} value={link.name} />
          </Field>
          <Field label={l.url}>
            <Input
              inputMode="url"
              onChange={(event) => change(link.id, { url: event.target.value })}
              placeholder={l.placeholder}
              value={link.url}
            />
          </Field>
          <Button
            aria-label={l.remove(link.name || link.url || legend)}
            icon="close"
            onClick={() => onChange(links.filter((item) => item.id !== link.id))}
            title={l.remove(link.name || link.url || legend)}
            variant="ghost"
          />
        </div>
      ))}
      <Button
        className={styles.add}
        icon="plus"
        onClick={() => onChange([...links, { id: crypto.randomUUID(), name: '', url: '' }])}
        size="small"
      >
        {addLabel}
      </Button>
      <p className={styles.hint}>{hint}</p>
    </fieldset>
  )
}
