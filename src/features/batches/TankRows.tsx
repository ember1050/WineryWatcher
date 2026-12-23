import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/ui'
import { ChooseOnMap, ChooseSeveralOnMap } from '../cellar/TankPicker'
import { fillCheck } from '../tanks/fillCheck'
import styles from './TankRows.module.css'
import { tankRow, type TankRow } from './tankRowVolumes'

/**
 * The tanks an operation puts wine in, a row each with how much goes in,
 * and ways to add more: one at a time, or several chosen on the map. Rows
 * changed here come back to be proposed afresh.
 */
export function TankRows({
  addable,
  adding = true,
  label,
  offered,
  onChange,
  onChooseSeveral,
  option,
  rows,
  title = strings.map.pickDestination,
  vessels,
  volumes = true,
}: {
  /** The tanks rows can be added for, when not every tank offered can be; at first, all of them. */
  addable?: Vessel[]
  /** Whether more tanks can be added. */
  adding?: boolean
  /** What each row's tank field is called, such as Destination tank. */
  label: string
  /** The tanks rows can choose. */
  offered: Vessel[]
  onChange: (rows: TankRow[]) => void
  onChooseSeveral: (vesselIds: string[]) => void
  /** How a tank reads in a row's list. */
  option: (vessel: Vessel) => string
  rows: TankRow[]
  /** The map's title when choosing a row's tank on it. */
  title?: string
  vessels: Vessel[]
  /** Without volumes, one row takes all of it. */
  volumes?: boolean
}) {
  const r = strings.rack
  const unused = offered.filter((vessel) => !rows.some((row) => row.vesselId === vessel.id))
  const more = (addable ?? offered).filter((vessel) => !rows.some((row) => row.vesselId === vessel.id))
  const change = (key: string, patch: Partial<TankRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const choose = (key: string, vesselId: string) => {
    const vessel = vessels.find((item) => item.id === vesselId)
    change(key, { vesselId, typed: false, confirmClean: vessel?.cleanliness === 'clean' })
  }
  return (
    <>
      <div className={styles.rows}>
        {rows.map((row) => {
          const vessel = vessels.find((item) => item.id === row.vesselId)
          const choices = offered.filter((item) => item.id === row.vesselId || unused.includes(item))
          return (
            <div className={styles.row} key={row.key}>
              <ChooseOnMap
                allowed={choices}
                onPick={(id) => choose(row.key, id)}
                selectedId={row.vesselId}
                title={title}
              >
                <label>
                  <span>{label}</span>
                  <select onChange={(event) => choose(row.key, event.target.value)} value={row.vesselId}>
                    {choices.map((item) => (
                      <option key={item.id} value={item.id}>
                        {option(item)}
                      </option>
                    ))}
                  </select>
                </label>
              </ChooseOnMap>
              {volumes && (
                <label>
                  <span>{r.volume}</span>
                  <div className="input-suffix">
                    <input
                      max={vessel?.capacityL}
                      min="0.01"
                      onChange={(event) => change(row.key, { volumeL: event.target.value, typed: true })}
                      required
                      step="any"
                      type="number"
                      value={row.volumeL}
                    />
                    <b>L</b>
                  </div>
                </label>
              )}
              {rows.length > 1 && (
                <button
                  aria-label={r.removeTank}
                  className="row-button"
                  onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
                  title={r.removeTank}
                  type="button"
                >
                  <Icon name="close" size={16} />
                </button>
              )}
              {vessel && vessel.cleanliness !== 'clean' && !vessel.batchId && (
                <label className={`confirmation-row ${styles.check}`}>
                  <input
                    checked={row.confirmClean}
                    onChange={(event) => change(row.key, { confirmClean: event.target.checked })}
                    type="checkbox"
                  />
                  {fillCheck(vessel, r.cleaned(vessel.name))}
                </label>
              )}
            </div>
          )
        })}
      </div>
      {adding && (
        <div className={styles.actions}>
          {more.length > 0 && (
            <Button icon="plus" onClick={() => onChange([...rows, tankRow(more[0])])} size="small">
              {r.addTank}
            </Button>
          )}
          <ChooseSeveralOnMap allowed={addable ?? offered} onPick={onChooseSeveral} title={strings.map.pickSeveralTitle} />
        </div>
      )}
    </>
  )
}
