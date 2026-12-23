import { choiceOptions } from '../../domain/fields'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Note } from '../../ui/Note'
import { FieldInput } from './FieldInput'
import type { useFiltration } from './useFiltration'
import { useOptionAdder } from './useOptionAdder'

/** The Filtered tick, and once ticked, the winery's filtration fields to fill in (#16). */
export function FiltrationFields({ filtration }: { filtration: ReturnType<typeof useFiltration> }) {
  const { can, data } = useWinery()
  const addOption = useOptionAdder()
  const f = strings.filtration
  return (
    <>
      <label className="confirmation-row">
        <input
          checked={filtration.filtered}
          onChange={(event) => filtration.setFiltered(event.target.checked)}
          type="checkbox"
        />
        {f.filtered}
      </label>
      {filtration.filtered &&
        (filtration.fields.length > 0 ? (
          <div className="form-grid">
            {filtration.fields.map((field) => (
              <FieldInput
                addError={addOption.error}
                draft={filtration.drafts[field.id]}
                field={field}
                key={field.id}
                onAddOption={addOption.adder(field)}
                onChange={(next) => filtration.setDrafts((current) => ({ ...current, [field.id]: next }))}
                options={choiceOptions(field.source, data.state)}
                required={false}
              />
            ))}
          </div>
        ) : (
          can.manage && <Note>{f.noFields}</Note>
        ))}
    </>
  )
}
