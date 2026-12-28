import { useState } from 'react'
import type { ChoiceOption, FieldDraft } from '../../domain/fields'
import type { FieldDefinition } from '../../domain/types'
import { sameAs } from '../../lib/search'
import { strings } from '../../strings'
import { numberEntry } from '../../systems/fields'
import { Note } from '../../ui/Note'
import styles from './FieldInput.module.css'

const t = strings.batches.start

/**
 * One of the winery's fields on a batch's form, drawn like the form's other
 * fields. A choice from one of the winery's lists takes a new option from
 * those who may add them.
 */
export function FieldInput({
  addError,
  draft,
  field,
  onAddOption,
  onChange,
  options,
  required,
}: {
  /** Why the last option typed couldn't be added. */
  addError?: string | null
  draft: FieldDraft
  field: FieldDefinition
  /** Adds an option to the field's list and returns its id, or null when it couldn't. Without it, none can be added. */
  onAddOption?: (name: string) => string | null
  onChange: (draft: FieldDraft) => void
  /** What a choice field offers. */
  options: ChoiceOption[]
  required: boolean
}) {
  const [adding, setAdding] = useState<string | null>(null)
  // An option the name typed seems to repeat, asked about before adding it (Emma 2026-12-28).
  const [doubt, setDoubt] = useState<ChoiceOption | null>(null)
  const chosen = Array.isArray(draft) ? draft : draft ? [draft] : []
  // Options taken out of use stay shown while chosen.
  const offered = options.filter((option) => option.active || chosen.includes(option.id))
  const text = Array.isArray(draft) ? '' : draft
  const change = (event: { target: { value: string } }) => onChange(event.target.value)

  const choose = (id: string) => {
    onChange(field.multiple ? [...chosen.filter((other) => other !== id), id] : id)
    setAdding(null)
    setDoubt(null)
  }
  const add = (anyway = false) => {
    const name = adding?.trim()
    if (!name) return
    const like = anyway ? undefined : sameAs(name, options)
    if (like) {
      setDoubt(like)
      return
    }
    const id = onAddOption?.(name)
    if (id) choose(id)
  }
  // The list refuses a name that's only another's in other capitals, so that one can't be added anyway.
  const repeats = doubt !== null && doubt.name.toLocaleLowerCase() === adding?.trim().toLocaleLowerCase()
  const addOption = field.type === 'choice' && onAddOption && (
    <div className={styles.add}>
      {adding === null ? (
        <button className="secondary-button" onClick={() => setAdding('')} type="button">
          {t.addOption}
        </button>
      ) : (
        <>
          <input
            aria-label={t.newOption(field.label)}
            className={styles.name}
            onChange={(event) => {
              setAdding(event.target.value)
              setDoubt(null)
            }}
            onKeyDown={(event) => {
              // Enter adds the option rather than sending the whole form.
              if (event.key !== 'Enter') return
              event.preventDefault()
              add()
            }}
            value={adding}
          />
          <button className="secondary-button" onClick={() => add()} type="button">
            {strings.common.add}
          </button>
          <button
            className="secondary-button"
            onClick={() => {
              setAdding(null)
              setDoubt(null)
            }}
            type="button"
          >
            {strings.common.cancel}
          </button>
          {doubt && (
            <div className={styles.doubt}>
              <Note>{t.sameAs(doubt.name, !doubt.active)}</Note>
              <button className="secondary-button" onClick={() => choose(doubt.id)} type="button">
                {t.useOption(doubt.name)}
              </button>
              {!repeats && (
                <button className="secondary-button" onClick={() => add(true)} type="button">
                  {t.addAnyway(adding.trim())}
                </button>
              )}
            </div>
          )}
          {addError && <p className={`form-error ${styles.error}`}>{addError}</p>}
        </>
      )}
    </div>
  )

  if (field.type === 'choice' && field.multiple) {
    return (
      <fieldset className={styles.choices}>
        <legend>{field.label}</legend>
        <div className={styles.options}>
          {offered.map((option) => (
            <label className={styles.option} key={option.id}>
              <input
                checked={chosen.includes(option.id)}
                onChange={(event) =>
                  onChange(event.target.checked ? [...chosen, option.id] : chosen.filter((id) => id !== option.id))
                }
                type="checkbox"
              />
              {option.name}
            </label>
          ))}
        </div>
        {addOption}
      </fieldset>
    )
  }

  const label = (
    <label className={field.type === 'text' && field.long ? styles.wide : undefined}>
      <span>{field.label}</span>
      {(field.type === 'choice' || field.type === 'yes-no') && (
        <select onChange={change} required={required} value={text}>
          <option value="">{t.noChoice}</option>
          {field.type === 'yes-no' ? (
            <>
              <option value="yes">{strings.common.yes}</option>
              <option value="no">{strings.common.no}</option>
            </>
          ) : (
            offered.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))
          )}
        </select>
      )}
      {field.type === 'number' && (
        <div className="input-suffix">
          <input {...numberEntry(field)} onChange={change} required={required} type="number" value={text} />
          {field.unit && <b>{field.unit}</b>}
        </div>
      )}
      {field.type === 'date' && <input onChange={change} required={required} type="date" value={text} />}
      {field.type === 'text' &&
        (field.long ? (
          <textarea onChange={change} required={required} rows={3} value={text} />
        ) : (
          <input onChange={change} required={required} value={text} />
        ))}
    </label>
  )
  return addOption ? (
    <div className={styles.cell}>
      {label}
      {addOption}
    </div>
  ) : (
    label
  )
}
