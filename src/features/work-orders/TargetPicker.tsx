import { useId, useState, type FormEvent } from 'react'
import { formatVolume, isWorkable, vesselLabel } from '../../domain/domain'
import type { Batch, Cellar, Vessel } from '../../domain/types'
import { search } from '../../lib/search'
import { strings } from '../../strings'
import { useTankSections } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Icon, ModalFrame } from '../../ui/ui'
import { emptyTankState } from '../tanks/fillCheck'
import styles from './TargetPicker.module.css'
import { tankKey, targetText, wineKey, type Target, type TargetKey } from '../../domain/targets'
import { chooseText, type Choosing } from './targets'

/** The order's target as chosen: each tank or wine with ✕, and a button to choose them. */
export function TargetField({
  hint,
  label,
  locked = false,
  one,
  onChange,
  onChoose,
  onText,
  targets,
  text,
  winesOnly,
}: Choosing & {
  hint?: string
  label: string
  /** Fixed by a plan made elsewhere: shown, not changed. */
  locked?: boolean
  onChange: (keys: TargetKey[]) => void
  onChoose: () => void
  /** Clears a target typed before targets were chosen. */
  onText?: (text: string) => void
  targets: Target[]
  /** A target typed before targets were chosen, shown while none is. */
  text?: string
}) {
  const t = strings.workOrders.targets
  const labelId = useId()
  const chips = targets.length > 0 ? targets.map((target) => ({ key: target.key, text: targetText(target) })) : text ? [{ key: null, text }] : []
  return (
    <div aria-labelledby={labelId} className={styles.field} role="group">
      <span className={styles.label} id={labelId}>
        {label}
      </span>
      <div className={styles.row}>
        {chips.length > 0 && (
          <ul className={styles.chips}>
            {chips.map((chip) => (
              <li key={chip.key ?? 'text'}>
                <span>{chip.text}</span>
                {!locked && (
                  <button
                    aria-label={t.remove(chip.text)}
                    onClick={() => (chip.key ? onChange(targets.map((item) => item.key).filter((key) => key !== chip.key)) : onText?.(''))}
                    title={t.remove(chip.text)}
                    type="button"
                  >
                    <Icon name="close" size={12} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!locked && (
          <Button icon={chips.length > 0 ? 'pencil' : 'plus'} onClick={onChoose} size="small">
            {chips.length > 0 ? t.change : chooseText({ one, winesOnly })}
          </Button>
        )}
      </div>
      {hint && <small className={styles.hint}>{hint}</small>}
    </div>
  )
}

interface Row {
  key: TargetKey
  title: string
  detail: string
  /** The cellar it's in; none for a wine in no tank. */
  cellarId?: string
  words: string
}

/**
 * Chooses what an order is for: tanks, by cellar, with the wine in each, then wines in no tank. Typing narrows the
 * list. With `one`, a click chooses and closes; with `winesOnly`, empty tanks aren't offered.
 */
export function ChooseTargetDialog({
  batches,
  cellars,
  chosen,
  one = false,
  onChoose,
  onClose,
  vessels,
  winesOnly = false,
}: Choosing & {
  batches: Batch[]
  cellars: Cellar[]
  chosen: TargetKey[]
  onChoose: (keys: TargetKey[]) => void
  onClose: () => void
  vessels: Vessel[]
}) {
  const t = strings.workOrders.targets
  const sections = useTankSections()
  const [query, setQuery] = useState('')
  const [ticked, setTicked] = useState<TargetKey[]>(chosen)
  const wineIn = (vessel: Vessel) => batches.find((item) => item.id === vessel.batchId)
  const byName = (left: Vessel, right: Vessel) => left.name.localeCompare(right.name, undefined, { numeric: true })
  const tankRows = vessels
    .filter((vessel) => !vessel.archivedAt && (!winesOnly || Boolean(wineIn(vessel) && isWorkable(wineIn(vessel)!))))
    .sort(byName)
    .map((vessel): Row => {
      const wine = wineIn(vessel)
      const section = sections.get(vessel.id)?.name
      const empty = vessel.cleanliness === 'clean' ? t.empty : `${t.empty} · ${emptyTankState(vessel, '')}`
      const detail = wine ? [wine.number, wine.variety, formatVolume(wine.currentVolumeL)] : [section, empty]
      return {
        key: tankKey(vessel),
        title: vesselLabel(vessel),
        detail: detail.filter(Boolean).join(' · '),
        cellarId: vessel.cellarId,
        words: [vesselLabel(vessel), section, wine?.number, wine?.variety, wine?.designation].filter(Boolean).join(' '),
      }
    })
  const wineRows = batches
    .filter((wine) => isWorkable(wine) && !wine.vesselId)
    .sort((left, right) => left.number.localeCompare(right.number, undefined, { numeric: true }))
    .map(
      (wine): Row => ({
        key: wineKey(wine),
        title: wine.number,
        detail: [wine.variety, formatVolume(wine.currentVolumeL)].filter(Boolean).join(' · '),
        words: [wine.number, wine.variety, wine.designation].filter(Boolean).join(' '),
      }),
    )
  const { found, close } = search([...tankRows, ...wineRows], (row) => row.words, query)
  const groups = [
    ...cellars.map((cellar) => ({ key: cellar.id, title: cellar.name, rows: found.filter((row) => row.cellarId === cellar.id) })),
    { key: 'not-in-tank', title: t.notInTank, rows: found.filter((row) => !row.cellarId) },
  ].filter((group) => group.rows.length > 0)
  const toggle = (key: TargetKey) => setTicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))

  return (
    <ModalFrame eyebrow={t.eyebrow} onClose={onClose} title={chooseText({ one, winesOnly })}>
      <form
        className={styles.chooser}
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          onChoose(ticked)
        }}
      >
        <label className="search-input">
          <Icon name="search" size={16} />
          <input
            aria-label={t.search}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Enter takes the first match: chosen, when choosing one; ticked, when several.
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              const first = groups[0]?.rows[0]
              if (!first) return
              if (one) return onChoose([first.key])
              toggle(first.key)
              setQuery('')
            }}
            placeholder={t.search}
            value={query}
          />
        </label>
        <div className={styles.list}>
          {groups.length === 0 && <p className="search-empty">{t.none}</p>}
          {close && <p className="search-empty">{strings.common.closeMatches}</p>}
          {groups.map((group) => (
            <section className="search-group" key={group.key}>
              <h3>{group.title}</h3>
              <ul>
                {group.rows.map((row) => (
                  <li key={row.key}>
                    {one ? (
                      <button className={styles.pick} onClick={() => onChoose([row.key])} type="button">
                        <span>
                          <strong>{row.title}</strong>
                          <small>{row.detail}</small>
                        </span>
                      </button>
                    ) : (
                      <label className={styles.pick}>
                        <input checked={ticked.includes(row.key)} onChange={() => toggle(row.key)} type="checkbox" />
                        <span>
                          <strong>{row.title}</strong>
                          <small>{row.detail}</small>
                        </span>
                      </label>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {!one && (
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              {strings.common.cancel}
            </button>
            <button className="primary-button" type="submit">
              <Icon name="check" size={16} />
              {t.done}
            </button>
          </div>
        )}
      </form>
    </ModalFrame>
  )
}
