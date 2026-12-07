import { useId, useState, type ReactNode } from 'react'
import { downloadJson } from '../../lib/download'
import { isBatchNumberFormat, nextBatchNumber, winerySettings } from '../../domain/domain'
import type {
  AnalysisDefinition,
  Batch,
  CategoryDefinition,
  Cellar,
  LengthUnit,
  QualityGradeDefinition,
  TreatmentProduct,
  VarietyDefinition,
  WinerySettings,
} from '../../domain/types'
import { strings } from '../../strings'
import {
  saveCategory,
  saveCellar,
  saveCurrency,
  saveGrade,
  saveLengthUnit,
  canDeleteAnalysis,
  deleteAnalysisDefinition,
  saveAnalysisDefinition,
  saveNumbering,
  saveVariety,
  toggleActive,
  toggleAnalysisHidden,
} from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { ActiveToggle, Button } from '../../ui/Button'
import { EditableList } from '../../ui/EditableList'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, Select } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Note } from '../../ui/Note'
import { Panel } from '../../ui/Panel'
import { TabPanel, Tabs } from '../../ui/Tabs'
import { useDraft } from '../../ui/useDraft'
import { PlanTemplateList } from '../fermentation/FermentationPlans'
import { DeleteWineryDialog } from './DeleteWineryDialog'
import { ProductDialog } from './ProductDialog'
import styles from './SettingsView.module.css'

const s = strings.settings
const c = strings.common

/** An item's form: empty to add one, filled in to edit it. */
type FormProps<T> = { item?: T; onDone: () => void }

export type SettingsTab = 'members' | 'general' | 'cellars' | 'wine' | 'grades' | 'analyses' | 'products' | 'plans' | 'data'

const tabOrder: SettingsTab[] = ['members', 'general', 'cellars', 'wine', 'grades', 'analyses', 'products', 'plans', 'data']

export function SettingsView({
  membersPanel,
  onDeleteWinery,
  onEditPlanTemplate,
  onReset,
  onTabChange,
  tab,
  wineryName,
}: {
  membersPanel?: ReactNode
  /** Shared wineries, owners only. */
  onDeleteWinery?: () => Promise<void>
  onEditPlanTemplate: (templateId?: string) => void
  onReset?: () => void
  onTabChange: (tab: SettingsTab) => void
  tab: SettingsTab
  wineryName: string
}) {
  const { can } = useWinery()
  const idPrefix = useId()
  const tabs = tabOrder.filter((id) => id !== 'members' || membersPanel)
  const current = tabs.includes(tab) ? tab : tabs[0]
  const administration = current !== 'members' && current !== 'data'
  return (
    <div className={styles.page}>
      <Tabs
        idPrefix={idPrefix}
        label={s.tabs.label}
        onChange={onTabChange}
        tabs={tabs.map((id) => ({ id, label: s.tabs[id] }))}
        value={current}
      />
      <TabPanel id={current} idPrefix={idPrefix}>
        {current === 'members' && membersPanel}
        {administration && !can.manage && <Note>{s.ownersOnly}</Note>}
        {administration && (
          <fieldset className={styles.fieldset} disabled={!can.manage}>
            {current === 'general' && (
              <>
                <NumberingSection />
                <PricesSection />
                <UnitsSection />
              </>
            )}
            {current === 'cellars' && <CellarsSection />}
            {current === 'wine' && <WineSection />}
            {current === 'grades' && <GradesSection />}
            {current === 'analyses' && <AnalysesSection />}
            {current === 'products' && <ProductsSection />}
            {current === 'plans' && (
              <Panel description={s.plans.description} eyebrow={s.eyebrow} title={s.plans.title}>
                <PlanTemplateList onEdit={onEditPlanTemplate} />
                <div className={styles.actions}>
                  <Button icon="plus" onClick={() => onEditPlanTemplate()} variant="primary">
                    {s.plans.add}
                  </Button>
                </div>
              </Panel>
            )}
          </fieldset>
        )}
        {current === 'data' && (
          <DataSection onDeleteWinery={onDeleteWinery} onReset={onReset} wineryName={wineryName} />
        )}
      </TabPanel>
    </div>
  )
}

function NumberingSection() {
  const { data } = useWinery()
  const settings = winerySettings(data.state.settings)
  return (
    <Panel description={s.numbering.description} eyebrow={s.eyebrow} title={s.numbering.title}>
      <NumberingForm
        batches={data.state.batches}
        key={`${settings.batchNumberFormat}|${settings.autoBatchNumbers}`}
        settings={settings}
      />
    </Panel>
  )
}

function NumberingForm({ batches, settings }: { batches: Batch[]; settings: WinerySettings }) {
  const save = useCommand(saveNumbering)
  const [format, setFormat] = useState(settings.batchNumberFormat)
  const [auto, setAuto] = useState(settings.autoBatchNumbers)
  const trimmed = format.trim()
  const valid = isBatchNumberFormat(trimmed)
  const changed = trimmed !== settings.batchNumberFormat || auto !== settings.autoBatchNumbers
  return (
    <form
      className={styles.numbering}
      onSubmit={(event) => {
        event.preventDefault()
        save.run({ batchNumberFormat: format, autoBatchNumbers: auto })
      }}
    >
      <Field hint={s.numbering.formatHint} label={s.numbering.format}>
        <Input onChange={(event) => setFormat(event.target.value)} value={format} />
      </Field>
      <CheckboxField checked={auto} label={s.numbering.automatic} onChange={(event) => setAuto(event.target.checked)} />
      {valid ? (
        <p className={styles.preview}>
          {s.numbering.next} <strong>{nextBatchNumber(batches, trimmed)}</strong>
        </p>
      ) : (
        <FormError>{s.numbering.needsRunningNumber}</FormError>
      )}
      <Button disabled={!changed || !valid} type="submit" variant="primary">
        {s.numbering.save}
      </Button>
    </form>
  )
}

function PricesSection() {
  const { currency } = winerySettings(useWinery().data.state.settings)
  return (
    <Panel description={s.prices.description} eyebrow={s.eyebrow} padded title={s.prices.title}>
      <CurrencyForm currency={currency} key={currency} />
    </Panel>
  )
}

function CurrencyForm({ currency }: { currency: string }) {
  const save = useCommand(saveCurrency)
  const [value, setValue] = useState(currency)
  return (
    <InlineForm
      error={save.error}
      onSubmit={() => save.run(value)}
      submitDisabled={value.trim().toUpperCase() === currency}
      submitLabel={s.prices.save}
    >
      <Field label={s.prices.currency}>
        <Input maxLength={3} onChange={(event) => setValue(event.target.value)} value={value} />
      </Field>
    </InlineForm>
  )
}

function UnitsSection() {
  const { lengthUnit } = winerySettings(useWinery().data.state.settings)
  return (
    <Panel description={s.units.description} eyebrow={s.eyebrow} padded title={s.units.title}>
      <UnitsForm key={lengthUnit} unit={lengthUnit} />
    </Panel>
  )
}

function UnitsForm({ unit }: { unit: LengthUnit }) {
  const save = useCommand(saveLengthUnit)
  const [value, setValue] = useState(unit)
  return (
    <InlineForm
      error={save.error}
      onSubmit={() => save.run(value)}
      submitDisabled={value === unit}
      submitLabel={s.units.save}
    >
      <Field label={s.units.lengths}>
        <Select onChange={(event) => setValue(event.target.value as LengthUnit)} value={value}>
          {(['m', 'ft'] as const).map((id) => (
            <option key={id} value={id}>
              {strings.units[id].name}
            </option>
          ))}
        </Select>
      </Field>
    </InlineForm>
  )
}

function CellarsSection() {
  const { cellars } = useWinery().data.state
  return (
    <Panel description={s.cellars.description} eyebrow={s.eyebrow} title={s.cellars.title}>
      <EditableList
        form={(item, done) => <CellarForm item={item} onDone={done} />}
        items={cellars}
        label={s.cellars.title}
        meta={(cellar) => cellar.description || s.cellars.locationMissing}
      />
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
  const { categories, varieties } = useWinery().data.state
  const toggle = useCommand(toggleActive)
  const categoryName = (id: string) => categories.find((item) => item.id === id)?.name ?? s.wine.noCategory
  return (
    <Panel description={s.wine.description} eyebrow={s.eyebrow} title={s.wine.title}>
      <div className={styles.columns}>
        <section>
          <h3 className={styles.columnTitle}>{s.wine.categories}</h3>
          <EditableList
            actions={(item) => (
              <ActiveToggle
                active={item.active}
                name={item.name}
                onToggle={() => toggle.run({ collection: 'categories', id: item.id })}
              />
            )}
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
              <ActiveToggle
                active={item.active}
                name={item.name}
                onToggle={() => toggle.run({ collection: 'varieties', id: item.id })}
              />
            )}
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

function GradesSection() {
  const { qualityGrades } = useWinery().data.state
  const toggle = useCommand(toggleActive)
  return (
    <Panel description={s.grades.description} eyebrow={s.eyebrow} title={s.grades.title}>
      <EditableList
        actions={(item) => (
          <ActiveToggle
            active={item.active}
            name={item.name}
            onToggle={() => toggle.run({ collection: 'qualityGrades', id: item.id })}
          />
        )}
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
  const { state } = useWinery().data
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
        form={(item, done) => <AnalysisForm item={item} onDone={done} />}
        items={state.analysisDefinitions}
        label={s.analyses.title}
        meta={(item) => {
          const range = strings.readings.range(item.min, item.max, item.unit)
          return s.analyses.summary(
            item.abbreviation,
            s.analyses.groups[item.group],
            item.unit || s.analyses.unitless,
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
  const [draft, bind] = useDraft({
    name: item?.name ?? '',
    abbreviation: item?.abbreviation ?? '',
    unit: item?.unit ?? '',
    group: item?.group ?? ('analysis' as AnalysisDefinition['group']),
    decimals: String(item?.decimals ?? 2),
    defaultValue: item?.defaultValue === null || item === undefined ? '' : String(item.defaultValue),
    min: item?.min === null || item?.min === undefined ? '' : String(item.min),
    max: item?.max === null || item?.max === undefined ? '' : String(item.max),
  })
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ ...draft, id: item?.id }) && onDone()}
      submitLabel={item ? c.save : s.analyses.add}
    >
      <Field label={s.name}>
        <Input {...bind('name')} />
      </Field>
      <Field label={s.abbreviation}>
        <Input {...bind('abbreviation')} />
      </Field>
      <Field label={s.analyses.unit}>
        <Input {...bind('unit')} />
      </Field>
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

function ProductsSection() {
  const { treatmentProducts } = useWinery().data.state
  const toggle = useCommand(toggleActive)
  const [dialog, setDialog] = useState<{ product?: TreatmentProduct } | null>(null)
  return (
    <Panel description={s.products.description} eyebrow={s.eyebrow} title={s.products.title}>
      <List label={s.products.title}>
        {treatmentProducts.map((product) => (
          <ListItem
            actions={
              <>
                <Button aria-label={c.editItem(product.name)} onClick={() => setDialog({ product })} size="small">
                  {c.edit}
                </Button>
                <ActiveToggle
                  active={product.active}
                  name={product.name}
                  onToggle={() => toggle.run({ collection: 'treatmentProducts', id: product.id })}
                />
              </>
            }
            key={product.id}
            detail={
              s.products.details(
                product.packSize ? `${product.packSize} ${product.packUnit ?? product.inventoryUnit}` : '',
                product.procedureName ?? '',
                product.documents?.length ?? 0,
              ) || undefined
            }
            meta={s.products.summary(product.type, product.producer, product.standardDosage, product.dosageUnit)}
            title={product.name}
          />
        ))}
      </List>
      <div className={styles.actions}>
        <Button icon="plus" onClick={() => setDialog({})} variant="primary">
          {s.products.add}
        </Button>
      </div>
      {dialog && <ProductDialog onClose={() => setDialog(null)} product={dialog.product} />}
    </Panel>
  )
}

function DataSection({
  onDeleteWinery,
  onReset,
  wineryName,
}: {
  onDeleteWinery?: () => Promise<void>
  onReset?: () => void
  wineryName: string
}) {
  const { data, mode } = useWinery()
  const [deleting, setDeleting] = useState(false)
  const demo = mode === 'demo'
  return (
    <Panel
      description={demo ? s.data.demoDescription : s.data.sharedDescription}
      eyebrow={s.eyebrow}
      title={demo ? s.data.demoTitle : s.data.sharedTitle}
    >
      <div className={styles.actions}>
        <Button
          icon="download"
          onClick={() =>
            downloadJson('winerywatcher-backup.json', { exportedAt: new Date().toISOString(), ...data.state })
          }
        >
          {s.data.backup}
        </Button>
        {onReset && (
          <Button onClick={onReset} variant="danger">
            {s.data.reset}
          </Button>
        )}
        {onDeleteWinery && (
          <Button onClick={() => setDeleting(true)} variant="danger">
            {s.data.deleteWinery}
          </Button>
        )}
      </div>
      {deleting && onDeleteWinery && (
        <DeleteWineryDialog name={wineryName} onClose={() => setDeleting(false)} onDelete={onDeleteWinery} />
      )}
    </Panel>
  )
}
