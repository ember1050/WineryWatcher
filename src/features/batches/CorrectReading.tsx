import { useState } from 'react'
import { fixed, keptReading, readingUnit, shownReading } from '../../domain/density'
import { formatDateTime, isOutsideRange } from '../../domain/domain'
import type { AnalysisDefinition, Batch, Observation } from '../../domain/types'
import { strings } from '../../strings'
import { correctReading } from '../../systems/readings'
import { useCommand } from '../../systems/winery'
import { Field } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input } from '../../ui/Input'
import { Note } from '../../ui/Note'
import { useDraft } from '../../ui/useDraft'
import styles from './CorrectReading.module.css'

const r = strings.readings

/** Corrects one recorded value, with the reason kept beside it. */
export function CorrectReading({
  batch,
  definition,
  onDone,
  reading,
}: {
  batch: Batch
  definition: AnalysisDefinition
  onDone: () => void
  reading: Observation
}) {
  const correct = useCommand(correctReading)
  // Typed in the unit the analysis had when the correction began; a density is kept as SG (#6).
  const [entry] = useState({ id: definition.id, unit: definition.unit })
  const [draft, bind] = useDraft({ value: String(shownReading(entry, reading.value)), reason: '' })
  const typed = draft.value.trim() !== '' && Number.isFinite(Number(draft.value))
  const outside = typed && definition.unit === entry.unit && isOutsideRange(Number(draft.value), definition)
  return (
    <div className={styles.correction}>
      <Note>{r.correcting(formatDateTime(reading.observedAt), fixed(shownReading(definition, reading.value), definition.decimals))}</Note>
      <InlineForm
        error={correct.error}
        focusFirst
        onCancel={onDone}
        onSubmit={() =>
          correct.run({
            ...draft,
            value: typed ? String(keptReading(entry, Number(draft.value))) : draft.value,
            batchId: batch.id,
            observationId: reading.id,
          }) && onDone()
        }
        submitLabel={r.saveCorrection}
      >
        <Field label={r.correctedValue(readingUnit(entry))}>
          <Input step="any" type="number" {...bind('value')} />
        </Field>
        <Field label={strings.common.reason}>
          <Input {...bind('reason')} />
        </Field>
      </InlineForm>
      {outside && <Note>{r.outsideRange(definition.name, r.range(definition.min, definition.max, readingUnit(definition)))}</Note>}
    </div>
  )
}
