import { useState } from 'react'
import type {
  AnalysisDefinition,
  CategoryDefinition,
  Cellar,
  FormTemplate,
  QualityGradeDefinition,
  TreatmentProduct,
  VarietyDefinition,
  WorkerAddable,
  WorkOrderTemplate,
  WorkOrderType,
} from '../../domain/types'
import { densityDecimals, densityLabels, densityUnitOf, densityUnits, fixed, fromSg, readingUnit, toSg, type DensityUnit } from '../../domain/density'
import { winerySettings, workOrderTypes } from '../../domain/domain'
import { standardDoseText } from '../../domain/dosage'
import { removedProvidedForms, setMeasurements, wineryForms } from '../../domain/forms'
import { cellarRemoval } from '../../domain/removal'
import { strings } from '../../strings'
import {
  canDeleteAnalysis,
  cellarProblem,
  deleteAnalysisDefinition,
  deleteCellar,
  deleteReadingSet,
  restoreReadingSets,
  saveAnalysisDefinition,
  saveCategory,
  saveCellar,
  saveGrade,
  saveReadingSet,
  saveVariety,
  saveWorkOrderTemplate,
  toggleActive,
  toggleAnalysisHidden,
} from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { ActiveToggle, Button, EditButton } from '../../ui/Button'
import { EditableList } from '../../ui/EditableList'
import { Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, Select, TextArea } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Note } from '../../ui/Note'
import { Panel } from '../../ui/Panel'
import { useDraft } from '../../ui/useDraft'
import { PlanTemplateList } from '../fermentation/FermentationPlans'
import styles from './CellarSetup.module.css'
import { DeleteItem } from './DeleteItem'
import { ProductDetails, ProductDialog } from './ProductDialog'
import type { SetupSection } from './sections'

const s = strings.settings
const c = strings.common

/** An item's form: empty to add one, filled in to edit it. */
type FormProps<T> = { item?: T; onDone: () => void }

/** The list in each section that an owner can let cellar workers add to. */
const addableOn: Partial<Record<SetupSection, WorkerAddable>> = {
  wine: 'varieties',
  analyses: 'analysisDefinitions',
  products: 'treatmentProducts',
}

/**
 * One section of the winery's cellar setup: cellars, wine definitions, grades,
 * analyses, products, plans, or work-order templates. Owners change it;
 * everyone else sees what's in use.
 */
export function CellarSetupSection({
  onEditPlanTemplate,
  owners,
  section,
}: {
  onEditPlanTemplate: (templateId?: string) => void
  /** The owners' names, for members who need to ask one of them. */
  owners: string[]
  section: SetupSection
}) {
  const { can } = useWinery()
  const addable = addableOn[section]
  return (
    <>
      {!can.manage && (
        <Note>
          {addable && can.add(addable) ? s.youCanAdd(s.workerAdds.things[addable], owners) : s.ownersManage(owners)}
        </Note>
      )}
      {section === 'cellars' && <CellarsSection />}
      {section === 'wine' && <WineSection />}
      {section === 'grades' && <GradesSection />}
      {section === 'analyses' && <AnalysesSection />}
      {section === 'forms' && <ReadingSetsSection />}
      {section === 'products' && <ProductsSection />}
      {section === 'orders' && <OrderTemplatesSection />}
      {section === 'plans' && (
        <Panel description={s.plans.description} eyebrow={s.eyebrow} title={s.plans.title}>
          <PlanTemplateList editable={can.manage} onEdit={onEditPlanTemplate} />
          {can.manage && (
            <div className={styles.actions}>
              <Button icon="plus" onClick={() => onEditPlanTemplate()} variant="primary">
                {s.plans.add}
              </Button>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}

function CellarsSection() {
  const { can, data } = useWinery()
  const { state } = data
  const remove = useCommand(deleteCellar)
  return (
    <Panel description={s.cellars.description} eyebrow={s.eyebrow} title={s.cellars.title}>
      <EditableList
        actions={(cellar) => {
          // Deleting needs its tanks gone first, so the button says why it can't yet.
          const removal = cellarRemoval(cellar.id, state)
          return (
            <Button
              aria-label={c.deleteItem(cellar.name)}
              onClick={() => window.confirm(s.cellars.confirmDelete(cellar.name, removal.sections)) && remove.run(cellar.id)}
              size="small"
              unavailable={cellarProblem(removal) ?? undefined}
              variant="danger"
            >
              {c.delete}
            </Button>
          )
        }}
        editable={can.manage}
        form={(item, done) => <CellarForm item={item} onDone={done} />}
        items={state.cellars}
        label={s.cellars.title}
        meta={(cellar) => cellar.description || s.cellars.locationMissing}
        scroll={false}
      />
      {remove.error && <FormError>{remove.error}</FormError>}
    </Panel>
  )
}

function CellarForm({ item, onDone }: FormProps<Cellar>) {
  const save = useCommand(saveCellar)
  const [draft, bind] = useDraft({ name: item?.name ?? '', description: item?.description ?? '' })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ ...draft, id: item?.id }) && onDone()}
      submitLabel={item ? c.save : s.cellars.add}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
      <Field label={s.cellars.location}>
        <Input {...bind('description')} />
      </Field>
    </InlineForm>
  )
}

function WineSection() {
  const { can, data } = useWinery()
  const { categories, varieties } = data.state
  const toggle = useCommand(toggleActive)
  const categoryName = (id: string) => categories.find((item) => item.id === id)?.name ?? s.wine.noCategory
  return (
    <Panel description={s.wine.description} eyebrow={s.eyebrow} title={s.wine.title}>
      <div className={styles.columns}>
        <section>
          <h3 className={styles.columnTitle}>{s.wine.categories}</h3>
          <EditableList
            actions={(item) => (
              <>
                <ActiveToggle
                  active={item.active}
                  name={item.name}
                  onToggle={() => toggle.run({ collection: 'categories', id: item.id })}
                />
                <DeleteItem collection="categories" item={item} />
              </>
            )}
            editable={can.manage}
            form={(item, done) => <CategoryForm item={item} onDone={done} />}
            items={categories}
            label={s.wine.categories}
            meta={(item) => item.abbreviation}
          />
        </section>
        <section>
          <h3 className={styles.columnTitle}>{s.wine.varieties}</h3>
          <EditableList
            actions={(item) => (
              <>
                <ActiveToggle
                  active={item.active}
                  name={item.name}
                  onToggle={() => toggle.run({ collection: 'varieties', id: item.id })}
                />
                <DeleteItem collection="varieties" item={item} />
              </>
            )}
            addable={can.add('varieties')}
            editable={can.manage}
            form={(item, done) => <VarietyForm item={item} onDone={done} />}
            items={varieties}
            label={s.wine.varieties}
            meta={(item) => s.wine.varietyMeta(item.abbreviation, categoryName(item.categoryId))}
          />
        </section>
      </div>
    </Panel>
  )
}

function CategoryForm({ item, onDone }: FormProps<CategoryDefinition>) {
  const save = useCommand(saveCategory)
  const [draft, bind] = useDraft({ name: item?.name ?? '', abbreviation: item?.abbreviation ?? '' })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ ...draft, id: item?.id }) && onDone()}
      submitLabel={item ? c.save : s.wine.addCategory}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
      <Field label={s.abbreviation}>
        <Input maxLength={8} {...bind('abbreviation')} />
      </Field>
    </InlineForm>
  )
}

function VarietyForm({ item, onDone }: FormProps<VarietyDefinition>) {
  const { categories } = useWinery().data.state
  const save = useCommand(saveVariety)
  const [draft, bind] = useDraft({
    name: item?.name ?? '',
    abbreviation: item?.abbreviation ?? '',
    categoryId: item?.categoryId ?? (categories.find((category) => category.active) ?? categories[0])?.id ?? '',
  })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ ...draft, id: item?.id }) && onDone()}
      submitLabel={item ? c.save : s.wine.addVariety}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
      <Field label={s.abbreviation}>
        <Input maxLength={8} {...bind('abbreviation')} />
      </Field>
      <Field label={s.wine.categoryLabel}>
        <Select {...bind('categoryId')}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </Field>
    </InlineForm>
  )
}

function OrderTemplatesSection() {
  const { can, data } = useWinery()
  const toggle = useCommand(toggleActive)
  return (
    <Panel description={s.orders.description} eyebrow={s.eyebrow} title={s.orders.title}>
      <EditableList
        actions={(item) => (
          <>
            <ActiveToggle
              active={item.active}
              name={item.name}
              onToggle={() => toggle.run({ collection: 'workOrderTemplates', id: item.id })}
            />
            <DeleteItem collection="workOrderTemplates" item={item} />
          </>
        )}
        editable={can.manage}
        form={(item, done) => <OrderTemplateForm item={item} onDone={done} />}
        items={data.state.workOrderTemplates}
        label={s.orders.title}
        meta={(item) => s.orders.summary(item.type, item.estimatedMinutes)}
      />
    </Panel>
  )
}

function OrderTemplateForm({ item, onDone }: FormProps<WorkOrderTemplate>) {
  const save = useCommand(saveWorkOrderTemplate)
  const [draft, bind] = useDraft({
    name: item?.name ?? '',
    type: item?.type ?? 'General',
    estimate: item?.estimatedMinutes === undefined ? '' : String(item.estimatedMinutes),
    description: item?.description ?? '',
  })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ ...draft, type: draft.type as WorkOrderType, id: item?.id }) && onDone()}
      submitLabel={item ? c.save : s.orders.add}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
      <Field label={s.orders.type}>
        <Select {...bind('type')}>
          {workOrderTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </Select>
      </Field>
      <Field label={s.orders.estimate}>
        <Input inputMode="numeric" min="0" step="1" type="number" {...bind('estimate')} />
      </Field>
      <Field label={s.orders.details} wide>
        <TextArea rows={2} {...bind('description')} />
      </Field>
    </InlineForm>
  )
}

function GradesSection() {
  const { can, data } = useWinery()
  const { qualityGrades } = data.state
  const toggle = useCommand(toggleActive)
  return (
    <Panel description={s.grades.description} eyebrow={s.eyebrow} title={s.grades.title}>
      <EditableList
        actions={(item) => (
          <>
            <ActiveToggle
              active={item.active}
              name={item.name}
              onToggle={() => toggle.run({ collection: 'qualityGrades', id: item.id })}
            />
            <DeleteItem collection="qualityGrades" item={item} />
          </>
        )}
        editable={can.manage}
        form={(item, done) => <GradeForm item={item} onDone={done} />}
        items={qualityGrades}
        label={s.grades.title}
      />
    </Panel>
  )
}

function GradeForm({ item, onDone }: FormProps<QualityGradeDefinition>) {
  const save = useCommand(saveGrade)
  const [draft, bind] = useDraft({ name: item?.name ?? '' })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ ...draft, id: item?.id }) && onDone()}
      submitLabel={item ? c.save : s.grades.add}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
    </InlineForm>
  )
}

function AnalysesSection() {
  const { can, data } = useWinery()
  const { state } = data
  const toggleHidden = useCommand(toggleAnalysisHidden)
  const remove = useCommand(deleteAnalysisDefinition)
  return (
    <Panel description={s.analyses.description} eyebrow={s.eyebrow} title={s.analyses.title}>
      <EditableList
        actions={(item) => (
          <>
            <Button
              aria-label={item.hidden ? c.showItem(item.name) : c.hideItem(item.name)}
              onClick={() => toggleHidden.run(item.id)}
              size="small"
            >
              {item.hidden ? c.show : c.hide}
            </Button>
            {canDeleteAnalysis(state, item.id) && (
              <Button
                aria-label={c.deleteItem(item.name)}
                onClick={() => window.confirm(s.analyses.confirmDelete(item.name)) && remove.run(item.id)}
                size="small"
                variant="danger"
              >
                {c.delete}
              </Button>
            )}
          </>
        )}
        addable={can.add('analysisDefinitions')}
        editable={can.manage}
        form={(item, done) => <AnalysisForm item={item} onDone={done} />}
        items={can.manage ? state.analysisDefinitions : state.analysisDefinitions.filter((item) => !item.hidden)}
        label={s.analyses.title}
        meta={(item) => {
          const unit = readingUnit(item)
          const range = strings.readings.range(item.min, item.max, unit)
          return s.analyses.summary(
            item.abbreviation,
            s.analyses.groups[item.group],
            unit || s.analyses.unitless,
            item.decimals,
            range && strings.readings.allowed(range),
          )
        }}
      />
    </Panel>
  )
}

function AnalysisForm({ item, onDone }: FormProps<AnalysisDefinition>) {
  const save = useCommand(saveAnalysisDefinition)
  const isDensity = item?.id === 'density'
  const [draft, bind, setDraft] = useDraft({
    name: item?.name ?? '',
    abbreviation: item?.abbreviation ?? '',
    unit: item?.unit ?? '',
    group: item?.group ?? ('analysis' as AnalysisDefinition['group']),
    decimals: String(item?.decimals ?? 2),
    defaultValue: item?.defaultValue === null || item === undefined ? '' : String(item.defaultValue),
    min: item?.min === null || item?.min === undefined ? '' : String(item.min),
    max: item?.max === null || item?.max === undefined ? '' : String(item.max),
  })
  // Density's default and range move with its unit, kept to that unit's usual decimals.
  const changeDensityUnit = (next: DensityUnit) =>
    setDraft((current) => {
      const from = densityUnitOf(current.unit)
      const convert = (text: string) =>
        text.trim() === '' || !Number.isFinite(Number(text)) ? text : fixed(fromSg(toSg(Number(text), from), next), densityDecimals[next])
      return {
        ...current,
        unit: densityLabels[next],
        decimals: String(densityDecimals[next]),
        defaultValue: convert(current.defaultValue),
        min: convert(current.min),
        max: convert(current.max),
      }
    })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() =>
        save.run({ ...draft, unit: isDensity ? densityLabels[densityUnitOf(draft.unit)] : draft.unit, id: item?.id }) && onDone()
      }
      submitLabel={item ? c.save : s.analyses.add}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
      <Field label={s.abbreviation}>
        <Input {...bind('abbreviation')} />
      </Field>
      {isDensity ? (
        <Field hint={s.analyses.densityUnitHint} label={s.analyses.unit}>
          <Select onChange={(event) => changeDensityUnit(event.target.value as DensityUnit)} value={densityUnitOf(draft.unit)}>
            {densityUnits.map((unit) => (
              <option key={unit} value={unit}>
                {s.analyses.densityUnits[unit]}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <Field label={s.analyses.unit}>
          <Input {...bind('unit')} />
        </Field>
      )}
      <Field label={s.analyses.group}>
        <Select {...bind('group')}>
          {(['measurement', 'analysis'] as const).map((group) => (
            <option key={group} value={group}>
              {s.analyses.groups[group]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={s.analyses.decimals}>
        <Input min="0" step="1" type="number" {...bind('decimals')} />
      </Field>
      <Field label={s.analyses.defaultValue}>
        <Input step="any" type="number" {...bind('defaultValue')} />
      </Field>
      <Field label={s.analyses.min}>
        <Input step="any" type="number" {...bind('min')} />
      </Field>
      <Field label={s.analyses.max}>
        <Input step="any" type="number" {...bind('max')} />
      </Field>
    </InlineForm>
  )
}

/** Reading sets (#8): measurements recorded together. Provided ones can be changed, copied, deleted, and restored. */
function ReadingSetsSection() {
  const { can, data } = useWinery()
  const { state } = data
  const settings = winerySettings(state.settings)
  const copy = useCommand(saveReadingSet)
  const remove = useCommand(deleteReadingSet)
  const restore = useCommand(restoreReadingSets)
  const deleted = removedProvidedForms(settings, 'reading')
  const error = copy.error ?? remove.error ?? restore.error
  return (
    <Panel description={s.forms.description} eyebrow={s.eyebrow} title={s.forms.title}>
      <EditableList
        actions={(set) => (
          <>
            <Button
              aria-label={s.forms.copyItem(set.name)}
              onClick={() => copy.run({ name: s.forms.copyName(set.name), metricIds: set.items.map((item) => item.metricId) })}
              size="small"
            >
              {s.forms.copy}
            </Button>
            <Button
              aria-label={c.deleteItem(set.name)}
              onClick={() => window.confirm(s.forms.confirmDelete(set.name)) && remove.run(set.id)}
              size="small"
              variant="danger"
            >
              {c.delete}
            </Button>
          </>
        )}
        editable={can.manage}
        form={(set, done) => <ReadingSetForm item={set} onDone={done} />}
        items={wineryForms(settings, 'reading')}
        label={s.forms.title}
        meta={(set) =>
          setMeasurements(set, state.analysisDefinitions)
            .map((definition) => definition.name)
            .join(', ') || s.forms.none
        }
        scroll={false}
      />
      {error && <FormError>{error}</FormError>}
      {can.manage && deleted.length > 0 && (
        <div className={styles.actions}>
          <Button icon="undo" onClick={() => restore.run(undefined)}>
            {s.forms.restore(deleted.length)}
          </Button>
        </div>
      )}
    </Panel>
  )
}

function ReadingSetForm({ item, onDone }: FormProps<FormTemplate>) {
  const { data } = useWinery()
  const definitions = data.state.analysisDefinitions
  const save = useCommand(saveReadingSet)
  const [name, setName] = useState(item?.name ?? '')
  const [metricIds, setMetricIds] = useState(
    (item?.items ?? []).map((entry) => entry.metricId).filter((id) => definitions.some((definition) => definition.id === id)),
  )
  const chosen = metricIds.flatMap((id) => definitions.filter((definition) => definition.id === id))
  const addable = definitions.filter((definition) => !definition.hidden && !metricIds.includes(definition.id))
  const move = (index: number, by: -1 | 1) =>
    setMetricIds((ids) => ids.map((id, at) => (at === index ? ids[index + by] : at === index + by ? ids[index] : id)))
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ id: item?.id, name, metricIds }) && onDone()}
      submitLabel={item ? c.save : s.forms.add}
    >
      <Field label={s.name}>
        <Input onChange={(event) => setName(event.target.value)} value={name} />
      </Field>
      <fieldset className={styles.measurements} data-wide>
        <legend className={styles.legend}>{s.forms.measurements}</legend>
        {chosen.length > 0 && (
          <ol className={styles.chosen}>
            {chosen.map((definition, index) => (
              <li key={definition.id}>
                <span>{definition.name}</span>
                <Button
                  aria-label={s.forms.moveUp(definition.name)}
                  onClick={() => move(index, -1)}
                  size="small"
                  title={s.forms.moveUp(definition.name)}
                  unavailable={index === 0 ? s.forms.alreadyFirst : undefined}
                  variant="ghost"
                >
                  {s.forms.up}
                </Button>
                <Button
                  aria-label={s.forms.moveDown(definition.name)}
                  onClick={() => move(index, 1)}
                  size="small"
                  title={s.forms.moveDown(definition.name)}
                  unavailable={index === chosen.length - 1 ? s.forms.alreadyLast : undefined}
                  variant="ghost"
                >
                  {s.forms.down}
                </Button>
                <Button
                  aria-label={s.forms.remove(definition.name)}
                  icon="close"
                  onClick={() => setMetricIds((ids) => ids.filter((id) => id !== definition.id))}
                  size="small"
                  title={s.forms.remove(definition.name)}
                  variant="ghost"
                />
              </li>
            ))}
          </ol>
        )}
        {addable.length > 0 && (
          <Field label={s.forms.addMeasurement}>
            <Select
              onChange={(event) => event.target.value && setMetricIds((ids) => [...ids, event.target.value])}
              value=""
            >
              <option value="">{s.forms.choose}</option>
              {addable.map((definition) => (
                <option key={definition.id} value={definition.id}>
                  {definition.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </fieldset>
    </InlineForm>
  )
}

function ProductsSection() {
  const { can, data } = useWinery()
  const toggle = useCommand(toggleActive)
  // Owners add and edit products; everyone else can view the ones in use.
  const [editing, setEditing] = useState<{ product?: TreatmentProduct } | null>(null)
  const [viewing, setViewing] = useState<TreatmentProduct | null>(null)
  const products = can.manage ? data.state.treatmentProducts : data.state.treatmentProducts.filter((item) => item.active)
  return (
    <Panel description={s.products.description} eyebrow={s.eyebrow} title={s.products.title}>
      <List label={s.products.title}>
        {products.map((product) => (
          <ListItem
            actions={
              can.manage ? (
                <>
                  <EditButton name={product.name} onClick={() => setEditing({ product })} />
                  <ActiveToggle
                    active={product.active}
                    name={product.name}
                    onToggle={() => toggle.run({ collection: 'treatmentProducts', id: product.id })}
                  />
                  <DeleteItem collection="treatmentProducts" item={product} />
                </>
              ) : (
                <Button aria-label={c.viewItem(product.name)} onClick={() => setViewing(product)} size="small">
                  {c.view}
                </Button>
              )
            }
            key={product.id}
            detail={
              s.products.details(
                product.packSize ? `${product.packSize} ${product.packUnit ?? product.inventoryUnit}` : '',
                product.procedureName ?? '',
                product.documents?.length ?? 0,
              ) || undefined
            }
            meta={s.products.summary(product.type, product.producer, standardDoseText(product))}
            title={product.name}
          />
        ))}
      </List>
      {can.add('treatmentProducts') && (
        <div className={styles.actions}>
          <Button icon="plus" onClick={() => setEditing({})} variant="primary">
            {s.products.add}
          </Button>
        </div>
      )}
      {editing && <ProductDialog onClose={() => setEditing(null)} product={editing.product} />}
      {viewing && <ProductDetails onClose={() => setViewing(null)} product={viewing} />}
    </Panel>
  )
}
