import { sectionChoice } from '../../domain/layout'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Field } from '../../ui/Field'
import { Select } from '../../ui/Input'
import { Note } from '../../ui/Note'

const t = strings.tanks

/**
 * Where in its cellar a new tank goes: one of the sections drawn on the map,
 * or, when none are drawn, where to draw one.
 */
export function SectionField({
  cellarId,
  hint,
  onChange,
  value,
}: {
  cellarId: string
  hint?: string
  onChange: (sectionId: string) => void
  value: string
}) {
  const { options, sectionId } = sectionChoice(useWinery().data.state.cellarSections, cellarId, value)
  if (!sectionId) {
    return (
      <div data-wide>
        <Note>{t.noSections}</Note>
      </div>
    )
  }
  return (
    <Field hint={hint} label={t.section}>
      <Select onChange={(event) => onChange(event.target.value)} value={sectionId}>
        {options.map((section) => (
          <option key={section.id} value={section.id}>
            {section.name}
          </option>
        ))}
      </Select>
    </Field>
  )
}
