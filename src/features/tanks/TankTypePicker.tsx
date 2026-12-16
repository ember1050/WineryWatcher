import { useId, type ChangeEvent, type CSSProperties } from 'react'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Icon } from '../../ui/ui'
import { TankShape } from '../cellar/TankShape'
import styles from './TankTypePicker.module.css'

const t = strings.tanks

/** Chooses a tank's type from pictures of each, drawn as the cellar map draws them. */
export function TankTypePicker({
  onChange,
  types,
  value,
}: {
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  types: Vessel['tankType'][]
  value: string
}) {
  const name = useId()
  return (
    <fieldset className={styles.picker} data-wide>
      <legend className={styles.legend}>{t.type}</legend>
      <div className={styles.cards}>
        {types.map((type) => (
          <label className={styles.card} key={type}>
            <input checked={value === type} name={name} onChange={onChange} type="radio" value={type} />
            <span aria-hidden="true" className={`${styles.picture} type-${type}`}>
              {type === 'barrel-group' ? <BarrelRack /> : <TankShape type={type} />}
            </span>
            <span className={styles.name}>{t.types[type]}</span>
            <span aria-hidden="true" className={styles.chosen}>
              <Icon name="check" size={14} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A rack of barrels, for the older barrel groups that can still be edited. */
function BarrelRack() {
  return (
    <span className="map-barrel-rack">
      <span className="map-barrels" style={{ '--barrel-columns': 3 } as CSSProperties}>
        {Array.from({ length: 6 }, (_, index) => (
          <i className={index < 4 ? 'filled' : undefined} key={index} />
        ))}
      </span>
    </span>
  )
}
