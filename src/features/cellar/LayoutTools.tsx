import { vesselLabel } from '../../domain/domain'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { FormError } from '../../ui/Field'
import styles from './LayoutTools.module.css'

const t = strings.map.layout

/** Tools for the tanks chosen in the layout editor: size, line up, spacing, copies, and settings. */
export function LayoutTools({
  copied,
  error,
  onCopy,
  onEditTank,
  onLineUp,
  onMatchSize,
  onPaste,
  onResize,
  onSpaceEvenly,
  selected,
  unsaved,
}: {
  /** The tank last copied, which Paste copies again. */
  copied?: Vessel
  error?: string | null
  onCopy: (vesselId: string) => void
  onEditTank: (vesselId: string) => void
  onLineUp: (direction: 'row' | 'column') => void
  onMatchSize: () => void
  onPaste: () => void
  onResize: (larger: boolean) => void
  onSpaceEvenly: () => void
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
        {selected.length === 0 ? t.none : selected.length === 1 ? t.one(vesselLabel(first)) : t.many(selected.length)}
        {unsaved && <span>{t.unsaved}</span>}
      </p>
      {(selected.length > 0 || copied) && (
        <div aria-label={t.title} className={styles.actions} role="group">
          {selected.length > 0 && (
            <>
              <Button onClick={() => onResize(false)} size="small">
                {t.smaller}
              </Button>
              <Button onClick={() => onResize(true)} size="small">
                {t.larger}
              </Button>
            </>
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
        </div>
      )}
      {error && <FormError>{error}</FormError>}
    </div>
  )
}
