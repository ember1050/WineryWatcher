import { useState } from 'react'
import type {
  AnalysisDefinition,
  CategoryDefinition,
  Cellar,
  DosageUnit,
  QualityGradeDefinition,
  TreatmentProduct,
  VarietyDefinition,
  WorkerAddable,
  WorkOrderTemplate,
  WorkOrderType,
} from '../../domain/types'
import { densityDecimals, densityLabels, densityUnitOf, densityUnits, fixed, fromSg, readingUnit, toSg, type DensityUnit } from '../../domain/density'
import { winerySettings, workOrderTypes } from '../../domain/domain'
import { wineryForms } from '../../domain/forms'
import { stepTemplateChoices } from '../../domain/workOrderSteps'
import { forSeveralTanks } from '../../domain/rounds'
import { dosageUnitsFor, standardDoseText } from '../../domain/dosage'
import { cellarRemoval } from '../../domain/removal'
import { strings } from '../../strings'
import { workOrderLabel } from '../../systems/fields'
import {
  canDeleteAnalysis,
  cellarProblem,
  deleteAnalysisDefinition,
  deleteCellar,
  saveAnalysisDefinition,
  saveCategory,
  saveCellar,
  saveGrade,
  saveVariety,
  saveWorkOrderTemplate,
  toggleActive,
  toggleAnalysisHidden,
  type TemplateItem,
} from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { ActiveToggle, Button, EditButton } from '../../ui/Button'
import { EditableList } from '../../ui/EditableList'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { TemplatePreview } from '../work-orders/TemplatePreview'
import { Input, Select, TextArea } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Note } from '../../ui/Note'
import { Panel } from '../../ui/Panel'
import { WorkOrderFieldsEditor } from './WorkOrderFieldsEditor'
import { useRowMoves } from '../../ui/rowMoves'
import { MoveAnnouncement, RowHandle } from '../../ui/SortableList'
import { useDraft } from '../../ui/useDraft'
import { PlanTemplateList } from '../fermentation/FermentationPlans'
import styles from './CellarSetup.module.css'
import { DeleteItem } from './DeleteItem'
import { FormsSection } from './FormsSetup'
import { ProductDetails, ProductDialog } from './ProductDialog'
import type { SetupSection } from './sections'
import { useListMoves } from './useListMoves'

const s = strings.settings
const c = strings.common

/** An item's form: empty to add one, filled in to edit it. */
type FormProps<T> = { item?: T; onDone: () => void }

/** The list in each section that an owner can let cellar workers add to. */
const addableOn: Partial<Record<SetupSection, WorkerAddable>> = {
  wine: 'varieties',
  analyses: 'analysisDefinitions',
  forms: 'listItems',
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
      {section === 'forms' && <FormsSection />}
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
  const moveCategories = useListMoves('categories')
  const moveVarieties = useListMoves('varieties')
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
            move={moveCategories}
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
            move={moveVarieties}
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
  const move = useListMoves('workOrderTemplates')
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
        editBelow
        editable={can.manage}
        form={(item, done) => <OrderTemplateForm item={item} onDone={done} />}
        items={data.state.workOrderTemplates}
        move={move}
        label={s.orders.title}
        meta={(item) => s.orders.summary(item.type, item.estimatedMinutes, item.items?.length, item.stepTemplateIds?.length, item.severalTanks, item.type === 'Treatment' ? item.products?.length : 0)}
      />
    </Panel>
  )
}

function OrderTemplateForm({ item, onDone }: FormProps<WorkOrderTemplate>) {
  const save = useCommand(saveWorkOrderTemplate)
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  const sets = wineryForms(settings, 'reading')
  const [draft, bind] = useDraft({
    name: item?.name ?? '',
    type: item?.type ?? 'General',
    estimate: item?.estimatedMinutes === undefined ? '' : String(item.estimatedMinutes),
    description: item?.description ?? '',
    readingSetId: item?.readingSetId ?? '',
  })
  const [items, setItems] = useState<TemplateItem[]>(item?.items ?? [])
  // The templates whose orders become its orders' steps (#15), as many as its type may have.
  const [stepIds, setStepIds] = useState<string[]>(item?.stepTemplateIds ?? [])
  // One order for several tanks, a row each (#15), for general work or a cleaning.
  const [severalTanks, setSeveralTanks] = useState(item?.severalTanks === true)
  // A Treatment's products at their doses (Emma 2026-12-30, 1A), doses as typed.
  const activeProducts = state.treatmentProducts.filter((product) => product.active)
  const [products, setProducts] = useState(() =>
    (item?.products ?? []).map((row) => ({ key: crypto.randomUUID(), productId: row.productId, dosage: String(row.dosage), dosageUnit: row.dosageUnit })),
  )
  const addProduct = () => {
    const first = activeProducts.find((product) => !products.some((row) => row.productId === product.id)) ?? activeProducts[0]
    if (first) setProducts((current) => [...current, { key: crypto.randomUUID(), productId: first.id, dosage: String(first.standardDosage), dosageUnit: first.dosageUnit }])
  }
  const changeProduct = (key: string, changes: Partial<(typeof products)[number]>) =>
    setProducts((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)))
  const treating = draft.type === 'Treatment'
  // What's saved and shown: steps typed in become fields once saved, so the preview has the fields there already.
  const savedItems = items.flatMap((row) => ('newStep' in row ? [] : [row]))
  const productDoses = products.flatMap((row) => (Number(row.dosage) > 0 ? [{ productId: row.productId, dosage: Number(row.dosage), dosageUnit: row.dosageUnit }] : []))
  const stepChoices = stepTemplateChoices({ id: item?.id ?? '', type: draft.type as WorkOrderType }, state.workOrderTemplates)
  const stepTemplateIds = stepIds.filter((id) => stepChoices.some((choice) => choice.id === id))
  const minutes = Number(draft.estimate)
  return (
    <div className={styles.templateEditor}>
      <h3 className={styles.editorTitle}>{item ? s.orders.editing(item.name) : s.orders.newTemplate}</h3>
      <div className={styles.editorColumns}>
        <InlineForm
          error={save.error}
          onCancel={item ? onDone : undefined}
          onSubmit={() =>
            save.run({
              ...draft,
              type: draft.type as WorkOrderType,
              id: item?.id,
              items,
              stepTemplateIds,
              severalTanks,
              products: treating ? products.map(({ productId, dosage, dosageUnit }) => ({ productId, dosage, dosageUnit })) : undefined,
            }) && onDone()
          }
          submitLabel={item ? c.save : s.orders.add}
        >
          <Field label={s.name}>
            <Input {...bind('name')} />
          </Field>
          <Field label={workOrderLabel(settings, 'type', s.orders.type)}>
            <Select {...bind('type')}>
              {workOrderTypes.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </Select>
          </Field>
          <Field label={workOrderLabel(settings, 'estimate', s.orders.estimate)}>
            <Input inputMode="numeric" min="0" step="1" type="number" {...bind('estimate')} />
          </Field>
          <Field label={workOrderLabel(settings, 'description', s.orders.details)} wide>
            <TextArea rows={2} {...bind('description')} />
          </Field>
          <WorkOrderFieldsEditor items={items} onChange={setItems} />
          {treating && (
            <fieldset className={styles.measurements} data-wide>
              <legend className={styles.legend}>{s.orders.products}</legend>
              {products.map((row) => {
                const product = state.treatmentProducts.find((candidate) => candidate.id === row.productId)
                const name = product?.name ?? ''
                return (
                  <div className={styles.productRow} key={row.key}>
                    <Field label={s.orders.product}>
                      <Select
                        aria-label={`${s.orders.product}: ${name}`}
                        onChange={(event) => {
                          const next = state.treatmentProducts.find((candidate) => candidate.id === event.target.value)
                          if (next) changeProduct(row.key, { productId: next.id, dosage: String(next.standardDosage), dosageUnit: next.dosageUnit })
                        }}
                        value={row.productId}
                      >
                        {[...activeProducts, ...(product && !product.active ? [product] : [])].map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={s.orders.dose}>
                      <Input
                        aria-label={`${s.orders.dose}: ${name}`}
                        inputMode="decimal"
                        min="0"
                        onChange={(event) => changeProduct(row.key, { dosage: event.target.value })}
                        step="any"
                        type="number"
                        value={row.dosage}
                      />
                    </Field>
                    <Field label={s.orders.doseUnit}>
                      <Select aria-label={`${s.orders.doseUnit}: ${name}`} onChange={(event) => changeProduct(row.key, { dosageUnit: event.target.value as DosageUnit })} value={row.dosageUnit}>
                        {(product ? dosageUnitsFor(product) : [row.dosageUnit]).map((unit) => (
                          <option key={unit}>{unit}</option>
                        ))}
                      </Select>
                    </Field>
                    <Button
                      aria-label={s.orders.removeProduct(name)}
                      icon="close"
                      onClick={() => setProducts((current) => current.filter((other) => other.key !== row.key))}
                      size="small"
                      title={s.orders.removeProduct(name)}
                      variant="ghost"
                    />
                  </div>
                )
              })}
              {activeProducts.length > 0 && (
                <div>
                  <Button icon="plus" onClick={addProduct} size="small">
                    {s.orders.addProduct}
                  </Button>
                </div>
              )}
              <small className={styles.formRowNote}>{activeProducts.length > 0 || products.length > 0 ? s.orders.productsHint : s.orders.noProducts}</small>
            </fieldset>
          )}
          {forSeveralTanks(draft.type as WorkOrderType) && (
            <CheckboxField checked={severalTanks} label={s.orders.severalTanks} onChange={(event) => setSeveralTanks(event.target.checked)} wide />
          )}
          <Field hint={s.orders.readingSetHint} label={s.orders.readingSet}>
            <Select {...bind('readingSetId')}>
              <option value="">{s.orders.noReadingSet}</option>
              {sets.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.name}
                </option>
              ))}
            </Select>
          </Field>
          {stepChoices.length > 0 && (
            <fieldset className={styles.measurements} data-wide>
              <legend className={styles.legend}>{s.orders.steps}</legend>
              {stepChoices.map((choice) => (
                <CheckboxField
                  checked={stepIds.includes(choice.id)}
                  key={choice.id}
                  label={choice.name}
                  onChange={(event) =>
                    setStepIds((current) => (event.target.checked ? [...current, choice.id] : current.filter((id) => id !== choice.id)))
                  }
                />
              ))}
              <small className={styles.formRowNote}>{s.orders.stepsHint}</small>
            </fieldset>
          )}
        </InlineForm>
        <div className={styles.previewColumn}>
          <TemplatePreview
            template={{
              name: draft.name,
              type: draft.type as WorkOrderType,
              estimatedMinutes: draft.estimate.trim() && Number.isInteger(minutes) && minutes >= 0 ? minutes : undefined,
              description: draft.description,
              items: savedItems,
              readingSetId: draft.readingSetId || undefined,
              stepTemplateIds,
              severalTanks,
              products: treating ? productDoses : undefined,
            }}
          />
        </div>
      </div>
    </div>
  )
}

function GradesSection() {
  const { can, data } = useWinery()
  const { qualityGrades } = data.state
  const toggle = useCommand(toggleActive)
  const move = useListMoves('qualityGrades')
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
        move={move}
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
  // Where each is used, shown with it (Emma 2026-12-29): the reading sets that ask for it, and its readings.
  const sets = wineryForms(winerySettings(state.settings), 'reading')
  const readings = new Map<string, number>()
  for (const batch of state.batches) {
    for (const reading of batch.observations) readings.set(reading.metricId, (readings.get(reading.metricId) ?? 0) + 1)
  }
  const usage = (id: string) =>
    s.analyses.usage(sets.filter((set) => set.items.some((item) => 'metricId' in item && item.metricId === id)).length, readings.get(id) ?? 0)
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
            usage(item.id),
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
      <Field hint={s.analyses.groupHint} label={s.analyses.group}>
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
      <Field hint={s.analyses.defaultHint} label={s.analyses.defaultValue}>
        <Input step="any" type="number" {...bind('defaultValue')} />
      </Field>
      <Field hint={s.analyses.minHint} label={s.analyses.min}>
        <Input step="any" type="number" {...bind('min')} />
      </Field>
      <Field hint={s.analyses.maxHint} label={s.analyses.max}>
        <Input step="any" type="number" {...bind('max')} />
      </Field>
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
  const move = useListMoves('treatmentProducts')
  const movable = can.manage && products.length > 1
  const { announcement, dragging, listRef, moveWithKeys, startDrag } = useRowMoves<TreatmentProduct>({
    count: products.length,
    moved: move.moved,
    onMove: move.onMove,
  })
  return (
    <Panel description={s.products.description} eyebrow={s.eyebrow} title={s.products.title}>
      <List label={s.products.title} listRef={movable ? listRef : undefined}>
        {products.map((product) => (
          <ListItem
            leading={
              movable && (
                <RowHandle
                  label={move.handle(product)}
                  onKeyDown={(event) => moveWithKeys(event, product)}
                  onPointerDown={(event) => startDrag(event, product.id)}
                />
              )
            }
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
            dragging={dragging === product.id}
            id={product.id}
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
      {movable && <MoveAnnouncement>{announcement}</MoveAnnouncement>}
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
