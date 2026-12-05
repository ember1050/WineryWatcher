import { vesselLabel } from '../../domain/domain'
import type { CellarSection, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Field, FormError } from '../../ui/Field'
import { Input } from '../../ui/Input'
import styles from './LayoutTools.module.css'

const t = strings.map.layout
const s = strings.map.sections

/** Tools for the layout editor: for the chosen tanks or section, copies, and new sections. */
export function LayoutTools({
  copied,
  error,
  onAddSection,
  onCopy,
  onDeleteSection,
  onEditTank,
  onLayerSection,
  onLineUp,
  onMatchSize,
  onPaste,
  onRenameSection,
  onResize,
  onSpaceEvenly,
  section,
  selected,
  unsaved,
}: {
  /** The tank last copied, which Paste copies again. */
  copied?: Vessel
  error?: string | null
  onAddSection: () => void
  onCopy: (vesselId: string) => void
  onDeleteSection: () => void
  onEditTank: (vesselId: string) => void
  onLayerSection: (front: boolean) => void
  onLineUp: (direction: 'row' | 'column') => void
  onMatchSize: () => void
  onPaste: () => void
  onRenameSection: (name: string) => void
  onResize: (larger: boolean) => void
  onSpaceEvenly: () => void
  /** The chosen section, when a section rather than tanks is chosen. */
  section?: CellarSection
  selected: Vessel[]
  unsaved: boolean
}) {
  const [first] = selected
  return (
    <div className={styles.tools}>
      <div className={styles.about}>
        <strong>{t.title}</strong>
        <span>{t.help}</span>
      </div>
      <p className={styles.status}>
        {section
          ? s.selected(section.name)
          : selected.length === 0
            ? t.none
            : selected.length === 1
              ? t.one(vesselLabel(first))
              : t.many(selected.length)}
        {unsaved && <span>{t.unsaved}</span>}
      </p>
      <div aria-label={t.title} className={styles.actions} role="group">
        {section ? (
          <>
            <Field label={s.name}>
              <Input onChange={(event) => onRenameSection(event.target.value)} value={section.name} />
            </Field>
            <Button onClick={() => onLayerSection(true)} size="small">
              {s.toFront}
            </Button>
            <Button onClick={() => onLayerSection(false)} size="small">
              {s.toBack}
            </Button>
            <Button onClick={onDeleteSection} size="small" variant="danger">
              {s.remove}
            </Button>
          </>
        ) : (
          selected.length > 0 && (
            <>
              <Button onClick={() => onResize(false)} size="small">
                {t.smaller}
              </Button>
              <Button onClick={() => onResize(true)} size="small">
                {t.larger}
              </Button>
            </>
          )
        )}
        {selected.length > 1 && (
          <>
            <Button onClick={onMatchSize} size="small">
              {t.sameSize}
            </Button>
            <Button onClick={() => onLineUp('row')} size="small">
              {t.row}
            </Button>
            <Button onClick={() => onLineUp('column')} size="small">
              {t.column}
            </Button>
            <Button disabled={selected.length < 3} onClick={onSpaceEvenly} size="small">
              {t.spaceEvenly}
            </Button>
          </>
        )}
        {selected.length === 1 && (
          <>
            <Button onClick={() => onCopy(first.id)} size="small">
              {t.copy}
            </Button>
            <Button onClick={() => onEditTank(first.id)} size="small">
              {t.editTank}
            </Button>
          </>
        )}
        {copied && (
          <Button icon="plus" onClick={onPaste} size="small">
            {t.paste(vesselLabel(copied))}
          </Button>
        )}
        <Button icon="plus" onClick={onAddSection} size="small">
          {s.add}
        </Button>
      </div>
      {error && <FormError>{error}</FormError>}
    </div>
  )
}
