import { useState } from 'react'
import { winerySettings } from '../../domain/domain'
import { builtInSources, fieldInUse, fieldsUsingList, fieldTypesFor, listSource, sourceList, wineryFields } from '../../domain/fields'
import {
  alwaysOnBatchForm,
  batchBuiltIns,
  batchFormItems,
  batchFormRows,
  batchItemKey,
  blankableBuiltIns,
  readingSetRows,
  removedProvidedForms,
  wineryForms,
} from '../../domain/forms'
import type {
  BatchBuiltIn,
  BatchForm,
  BatchFormItem,
  FieldDefinition,
  FieldTarget,
  FieldType,
  FormItem,
  ListItem,
  OptionList,
  ReadingSet,
  WorkOrderBuiltIn,
} from '../../domain/types'
import { workOrderBuiltIns } from '../../domain/workOrderFields'
import { strings } from '../../strings'
import {
  deleteBatchForm,
  deleteField,
  deleteList,
  deleteReadingSet,
  restoreBatchForms,
  restoreReadingSets,
  saveBatchForm,
  saveBatchLabel,
  saveField,
  saveWorkOrderLabel,
  saveList,
  saveListItem,
  saveReadingSet,
  toggleActive,
  toggleField,
  type FieldInput,
} from '../../systems/definitions'
import { batchLabel, fieldSummary, workOrderLabel } from '../../systems/fields'
import { useCommand, useWinery } from '../../systems/winery'
import { ActiveToggle, Button, EditButton } from '../../ui/Button'
import { EditableList } from '../../ui/EditableList'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, Select, TextArea } from '../../ui/Input'
import { Panel } from '../../ui/Panel'
import { SortableList } from '../../ui/SortableList'
import { useDraft } from '../../ui/useDraft'
import styles from './CellarSetup.module.css'
import { useListMoves } from './useListMoves'
import { DeleteItem } from './DeleteItem'

const s = strings.settings
const c = strings.common

/** An item's form: empty to add one, filled in to edit it. */
type FormProps<T> = { item?: T; onDone: () => void }

/** Settings › Forms: what New batch asks for, reading sets, and the fields and lists forms are made of. */
export function FormsSection() {
  return (
    <>
      <BatchFormsSection />
      <FieldsSection target="batch" />
      <ReadingSetsSection />
      <FieldsSection target="reading" />
      <FieldsSection target="filtration" />
      <FieldsSection target="work-order" />
      <ListsSection />
    </>
  )
}

/** Batch forms (#9): what New batch asks for. The provided one can be changed, copied, deleted, and restored. */
function BatchFormsSection() {
  const { can, data } = useWinery()
  const settings = winerySettings(data.state.settings)
  const fields = settings.fields ?? []
  const copy = useCommand(saveBatchForm)
  const remove = useCommand(deleteBatchForm)
  const restore = useCommand(restoreBatchForms)
  const forms = wineryForms(settings, 'batch')
  const deleted = removedProvidedForms(settings, 'batch')
  const error = copy.error ?? remove.error ?? restore.error
  return (
    <Panel description={s.batchForms.description} eyebrow={s.eyebrow} title={s.batchForms.title}>
      <EditableList
        actions={(form) => (
          <>
            <Button
              aria-label={s.forms.copyItem(form.name)}
              onClick={() => copy.run({ name: s.forms.copyName(form.name), items: form.items })}
              size="small"
            >
              {s.forms.copy}
            </Button>
            <Button
              aria-label={c.deleteItem(form.name)}
              onClick={() => window.confirm(s.batchForms.confirmDelete(form.name)) && remove.run(form.id)}
              size="small"
              unavailable={forms.length === 1 ? s.batchForms.lastOne : undefined}
              variant="danger"
            >
              {c.delete}
            </Button>
          </>
        )}
        // Another form starts as a copy.
        addable={false}
        editable={can.manage}
        form={(form, done) => form && <BatchFormForm item={form} onDone={done} />}
        items={forms}
        label={s.batchForms.title}
        meta={(form) =>
          batchFormRows(form, fields)
            .map((row) => ('builtIn' in row ? batchLabel(settings, row.builtIn) : row.field.label))
            .join(', ')
        }
        scroll={false}
      />
      {error && <FormError>{error}</FormError>}
      {can.manage && deleted.length > 0 && (
        <div className={styles.actions}>
          <Button icon="undo" onClick={() => restore.run(undefined)}>
            {s.batchForms.restore(deleted.length)}
          </Button>
        </div>
      )}
    </Panel>
  )
}

function BatchFormForm({ item, onDone }: { item: BatchForm; onDone: () => void }) {
  const settings = winerySettings(useWinery().data.state.settings)
  const fields = wineryFields(settings, 'batch')
  const save = useCommand(saveBatchForm)
  const [name, setName] = useState(item.name)
  const [items, setItems] = useState(() => batchFormItems(item, fields))
  const fieldOf = (entry: BatchFormItem) => ('fieldId' in entry ? fields.find((field) => field.id === entry.fieldId) : undefined)
  const nameOf = (entry: BatchFormItem) => ('builtIn' in entry ? batchLabel(settings, entry.builtIn) : (fieldOf(entry)?.label ?? ''))
  const rows = items.map((entry) => ({ id: batchItemKey(entry), entry, name: nameOf(entry) }))
  const offered: BatchFormItem[] = [
    ...batchBuiltIns.filter((key) => !items.some((entry) => 'builtIn' in entry && entry.builtIn === key)).map((builtIn) => ({ builtIn })),
    ...fields
      .filter((field) => field.active && !items.some((entry) => 'fieldId' in entry && entry.fieldId === field.id))
      .map((field) => ({ fieldId: field.id })),
  ]
  const change = (id: string, next: (entry: BatchFormItem) => BatchFormItem[]) =>
    setItems((current) => current.flatMap((entry) => (batchItemKey(entry) === id ? next(entry) : [entry])))
  return (
    <InlineForm
      error={save.error}
      onCancel={onDone}
      onSubmit={() => save.run({ id: item.id, name, items }) && onDone()}
      submitLabel={c.save}
    >
      <Field label={s.name}>
        <Input onChange={(event) => setName(event.target.value)} value={name} />
      </Field>
      <fieldset className={styles.measurements} data-wide>
        <legend className={styles.legend}>{s.batchForms.fields}</legend>
        <SortableList
          actions={(row) =>
            'builtIn' in row.entry && alwaysOnBatchForm.includes(row.entry.builtIn) ? null : (
              <Button
                aria-label={s.forms.remove(row.name)}
                icon="close"
                onClick={() => change(row.id, () => [])}
                size="small"
                title={s.forms.remove(row.name)}
                variant="ghost"
              />
            )
          }
          handleLabel={(row) => s.forms.drag(row.name)}
          items={rows}
          label={s.batchForms.fields}
          moved={(row, position, count) => s.forms.moved(row.name, position, count)}
          onMove={(ids) => setItems((current) => ids.flatMap((id) => current.filter((entry) => batchItemKey(entry) === id)))}
          render={(row) => {
            const { entry } = row
            const alwaysOn = 'builtIn' in entry && alwaysOnBatchForm.includes(entry.builtIn)
            const requirable = 'builtIn' in entry ? blankableBuiltIns.includes(entry.builtIn) : true
            return (
              <span className={styles.formRow}>
                <span className={styles.formRowName}>{row.name}</span>
                {alwaysOn && <small className={styles.formRowNote}>{s.batchForms.alwaysAsked}</small>}
                {fieldOf(entry)?.active === false && <small className={styles.formRowNote}>{s.forms.off}</small>}
                {requirable && (
                  <CheckboxField
                    aria-label={s.forms.requiredItem(row.name)}
                    checked={entry.required === true}
                    label={s.forms.required}
                    onChange={(event) => change(row.id, (current) => [{ ...current, required: event.target.checked }])}
                  />
                )}
              </span>
            )
          }}
        />
        {offered.length > 0 && (
          <Field label={s.forms.addField}>
            <Select
              onChange={(event) => {
                const entry = offered.find((option) => batchItemKey(option) === event.target.value)
                if (entry) setItems((current) => [...current, entry])
              }}
              value=""
            >
              <option value="">{s.forms.chooseField}</option>
              {offered.map((entry) => (
                <option key={batchItemKey(entry)} value={batchItemKey(entry)}>
                  {nameOf(entry)}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </fieldset>
    </InlineForm>
  )
}

/** One of the app's fields a winery can rename: a batch's (#9) or a work order's (#15). */
type BuiltIn = { kind: 'batch'; key: BatchBuiltIn } | { kind: 'work-order'; key: WorkOrderBuiltIn }

/** What the app calls a field of its own, before any renaming. */
const appName = (builtIn: BuiltIn) => (builtIn.kind === 'batch' ? strings.batches.builtIns[builtIn.key] : strings.workOrders.builtIns[builtIn.key])

/** A row of a fields panel: one of the app's fields, which can be renamed, or one of the winery's. */
type FieldRow = { id: string; name: string; active?: boolean; builtIn?: BuiltIn; field?: FieldDefinition }

/** Batch fields (#9), the app's renamed for the winery and its own, or reading fields (#8), its own only. */
function FieldsSection({ target }: { target: FieldTarget }) {
  const { can, data } = useWinery()
  const { state } = data
  const settings = winerySettings(state.settings)
  const lists = settings.lists ?? []
  const toggle = useCommand(toggleField)
  const remove = useCommand(deleteField)
  const text =
    target === 'batch' ? s.fields : target === 'reading' ? s.readingFields : target === 'filtration' ? s.filtrationFields : s.workOrderFields
  const rows: FieldRow[] = [
    ...(target === 'batch'
      ? batchBuiltIns.map((key) => ({ id: `builtIn:${key}`, name: batchLabel(settings, key), builtIn: { kind: 'batch' as const, key } }))
      : []),
    ...(target === 'work-order'
      ? workOrderBuiltIns.map((key) => ({ id: `builtIn:${key}`, name: workOrderLabel(settings, key), builtIn: { kind: 'work-order' as const, key } }))
      : []),
    ...wineryFields(settings, target).map((field) => ({ id: field.id, name: field.label, active: field.active, field })),
  ]
  return (
    <Panel description={text.description} eyebrow={s.eyebrow} title={text.title}>
      <EditableList
        actions={({ field }) =>
          field && (
            <>
              <ActiveToggle active={field.active} name={field.label} onToggle={() => toggle.run(field.id)} />
              {!fieldInUse(field.id, state.batches, state.workOrders) && (
                <Button
                  aria-label={c.deleteItem(field.label)}
                  onClick={() => window.confirm(s.fields.confirmDelete(field.label)) && remove.run(field.id)}
                  size="small"
                  variant="danger"
                >
                  {c.delete}
                </Button>
              )}
            </>
          )
        }
        editable={can.manage}
        form={(row, done) =>
          row?.builtIn ? <LabelForm builtIn={row.builtIn} onDone={done} /> : <FieldForm item={row?.field} onDone={done} target={target} />
        }
        items={rows}
        label={text.title}
        meta={({ builtIn, field }) =>
          builtIn
            ? (builtIn.kind === 'batch' ? settings.batchLabels?.[builtIn.key] : settings.workOrderLabels?.[builtIn.key])
              ? s.fields.renamed(appName(builtIn))
              : s.fields.builtIn
            : field && <FieldSummary field={field} lists={lists} />
        }
        scroll={false}
      />
      {remove.error && <FormError>{remove.error}</FormError>}
    </Panel>
  )
}

/** Renames one of the app's fields for the winery: a batch's or a work order's. */
function LabelForm({ builtIn, onDone }: { builtIn: BuiltIn; onDone: () => void }) {
  const settings = winerySettings(useWinery().data.state.settings)
  const saveBatch = useCommand(saveBatchLabel)
  const saveOrder = useCommand(saveWorkOrderLabel)
  const [label, setLabel] = useState(builtIn.kind === 'batch' ? batchLabel(settings, builtIn.key) : workOrderLabel(settings, builtIn.key))
  return (
    <InlineForm
      error={builtIn.kind === 'batch' ? saveBatch.error : saveOrder.error}
      onCancel={onDone}
      onSubmit={() =>
        (builtIn.kind === 'batch' ? saveBatch.run({ key: builtIn.key, label }) : saveOrder.run({ key: builtIn.key, label })) && onDone()
      }
      submitLabel={c.save}
    >
      <Field hint={s.fields.resetHint(appName(builtIn))} label={s.name}>
        <Input onChange={(event) => setLabel(event.target.value)} value={label} />
      </Field>
    </InlineForm>
  )
}

function FieldForm({ item, onDone, target }: FormProps<FieldDefinition> & { target: FieldTarget }) {
  const { state } = useWinery().data
  const lists = winerySettings(state.settings).lists ?? []
  const save = useCommand(saveField)
  // Records with values keep a field's type and options.
  const locked = item !== undefined && fieldInUse(item.id, state.batches, state.workOrders)
  const [draft, bind] = useDraft({
    label: item?.label ?? '',
    type: item?.type ?? fieldTypesFor(target)[0],
    unit: item?.unit ?? '',
    decimals: String(item?.decimals ?? 0),
    source: item?.source ?? 'new',
    options: '',
  })
  const [long, setLong] = useState(item?.long === true)
  const [multiple, setMultiple] = useState(item?.multiple === true)
  const input: FieldInput = {
    ...draft,
    id: item?.id,
    target,
    type: draft.type as FieldType,
    source: draft.source as FieldInput['source'],
    long,
    multiple,
  }
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run(input) && onDone()}
      submitLabel={item ? c.save : target === 'reading' ? s.readingFields.add : s.fields.add}
    >
      <Field label={s.name}>
        <Input {...bind('label')} />
      </Field>
      <Field hint={locked ? s.fields.lockedHint : undefined} label={s.fields.type}>
        <Select disabled={locked} {...bind('type')}>
          {fieldTypesFor(target).map((type) => (
            <option key={type} value={type}>
              {s.fields.types[type]}
            </option>
          ))}
        </Select>
      </Field>
      {input.type === 'text' && (
        <CheckboxField checked={long} label={s.fields.long} onChange={(event) => setLong(event.target.checked)} />
      )}
      {input.type === 'number' && (
        <>
          <Field label={s.fields.unit}>
            <Input {...bind('unit')} />
          </Field>
          <Field label={s.fields.decimals}>
            <Input inputMode="numeric" max="6" min="0" step="1" type="number" {...bind('decimals')} />
          </Field>
        </>
      )}
      {input.type === 'choice' && (
        <>
          <Field label={s.fields.source}>
            <Select disabled={locked} {...bind('source')}>
              <option value="new">{s.fields.newList}</option>
              {lists.map((list) => (
                <option key={list.id} value={listSource(list.id)}>
                  {list.name}
                </option>
              ))}
              {builtInSources.map((source) => (
                <option key={source} value={source}>
                  {s.fields.sources[source]}
                </option>
              ))}
            </Select>
          </Field>
          {input.source === 'new' && (
            <Field label={s.fields.options} wide>
              <TextArea rows={3} {...bind('options')} />
            </Field>
          )}
          <CheckboxField
            checked={multiple}
            disabled={locked}
            label={s.fields.multiple}
            onChange={(event) => setMultiple(event.target.checked)}
          />
        </>
      )}
    </InlineForm>
  )
}

/** Where an owner's list is on the page, for a field drawing on it to link to. */
const listAnchor = (listId: string) => `list-${listId}`

/** A field's line in Settings; one drawing on an owner's list links to it, below in Lists. */
function FieldSummary({ field, lists }: { field: FieldDefinition; lists: OptionList[] }) {
  const listId = field.type === 'choice' ? sourceList(field.source) : undefined
  const list = lists.find((item) => item.id === listId)
  if (!list) return fieldSummary(field, lists)
  const show = () => {
    const section = document.getElementById(listAnchor(list.id))
    section?.scrollIntoView({ block: 'start' })
    section?.focus({ preventScroll: true })
  }
  return (
    <>
      {s.fields.summary.choiceFrom(field.multiple === true)}
      <button aria-label={s.fields.summary.showList(list.name)} className="text-link" onClick={show} type="button">
        {list.name}
      </button>
    </>
  )
}

/** Owners' own lists of options, each with its options; cellar workers add options when an owner allows. */
function ListsSection() {
  const { can, data } = useWinery()
  const { state } = data
  const settings = winerySettings(state.settings)
  const lists = settings.lists ?? []
  const toggle = useCommand(toggleActive)
  const remove = useCommand(deleteList)
  // Each list moves only its own options.
  const move = useListMoves('listItems')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [added, setAdded] = useState(0)
  return (
    <Panel description={s.lists.description} eyebrow={s.eyebrow} title={s.lists.title}>
      {lists.map((list) => {
        const options = state.listItems.filter((item) => item.listId === list.id)
        const using = fieldsUsingList(settings, list.id).map((field) => field.label)
        return (
          <section aria-label={list.name} className={styles.optionList} id={listAnchor(list.id)} key={list.id} tabIndex={-1}>
            {renaming === list.id ? (
              <div className={styles.optionListRename}>
                <ListForm item={list} onDone={() => setRenaming(null)} />
              </div>
            ) : (
              <div className={styles.optionListHeading}>
                <h3 className={styles.optionListTitle}>{list.name}</h3>
                <small className={styles.formRowNote}>
                  {[using.length > 0 ? s.lists.usedBy(using) : s.lists.unused, s.lists.options(options.length)].join(' · ')}
                </small>
                {can.manage && (
                  <span className={styles.optionListActions}>
                    <EditButton name={list.name} onClick={() => setRenaming(list.id)} />
                    <Button
                      aria-label={c.deleteItem(list.name)}
                      onClick={() => window.confirm(s.lists.confirmDelete(list.name, options.length)) && remove.run(list.id)}
                      size="small"
                      unavailable={using.length > 0 ? s.lists.inUse(list.name, using) : undefined}
                      variant="danger"
                    >
                      {c.delete}
                    </Button>
                  </span>
                )}
              </div>
            )}
            <EditableList
              actions={(option) => (
                <>
                  <ActiveToggle
                    active={option.active}
                    name={option.name}
                    onToggle={() => toggle.run({ collection: 'listItems', id: option.id })}
                  />
                  <DeleteItem collection="listItems" item={option} />
                </>
              )}
              addable={can.add('listItems')}
              editable={can.manage}
              form={(option, done) => <OptionForm item={option} listId={list.id} onDone={done} />}
              items={options}
              label={list.name}
              move={move}
              scroll={false}
            />
          </section>
        )
      })}
      {(remove.error ?? toggle.error) && <FormError>{remove.error ?? toggle.error}</FormError>}
      {can.manage && (
        <div className={styles.optionListAdd}>
          <ListForm key={added} onDone={() => setAdded((count) => count + 1)} />
        </div>
      )}
    </Panel>
  )
}

function ListForm({ item, onDone }: FormProps<OptionList>) {
  const save = useCommand(saveList)
  const [name, setName] = useState(item?.name ?? '')
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ id: item?.id, name }) && onDone()}
      submitLabel={item ? c.save : s.lists.add}
    >
      <Field label={s.lists.name}>
        <Input onChange={(event) => setName(event.target.value)} value={name} />
      </Field>
    </InlineForm>
  )
}

function OptionForm({ item, listId, onDone }: FormProps<ListItem> & { listId: string }) {
  const save = useCommand(saveListItem)
  const [name, setName] = useState(item?.name ?? '')
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ id: item?.id, listId, name }) && onDone()}
      submitLabel={item ? c.save : s.lists.addOption}
    >
      <Field label={s.name}>
        <Input onChange={(event) => setName(event.target.value)} value={name} />
      </Field>
    </InlineForm>
  )
}

/** Reading sets (#8): measurements and fields recorded together. Provided ones can be changed, copied, deleted, and restored. */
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
              onClick={() => copy.run({ name: s.forms.copyName(set.name), items: set.items })}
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
          readingSetRows(set, state.analysisDefinitions, settings.fields ?? [])
            .map((row) => ('definition' in row ? row.definition.name : row.field.label))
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

/** Identifies a reading set row, whichever it holds. */
const readingItemKey = (item: FormItem) => ('metricId' in item ? `metric:${item.metricId}` : `field:${item.fieldId}`)

function ReadingSetForm({ item, onDone }: FormProps<ReadingSet>) {
  const { data } = useWinery()
  const definitions = data.state.analysisDefinitions
  const fields = wineryFields(winerySettings(data.state.settings), 'reading')
  const save = useCommand(saveReadingSet)
  const [name, setName] = useState(item?.name ?? '')
  // The measurements and fields the winery still has, in the set's order.
  const [items, setItems] = useState<FormItem[]>(() =>
    (item?.items ?? []).filter((entry) =>
      'metricId' in entry
        ? definitions.some((definition) => definition.id === entry.metricId)
        : fields.some((field) => field.id === entry.fieldId),
    ),
  )
  const fieldOf = (entry: FormItem) => ('fieldId' in entry ? fields.find((field) => field.id === entry.fieldId) : undefined)
  const nameOf = (entry: FormItem) =>
    ('metricId' in entry ? definitions.find((definition) => definition.id === entry.metricId)?.name : fieldOf(entry)?.label) ?? ''
  const rows = items.map((entry) => ({ id: readingItemKey(entry), entry, name: nameOf(entry) }))
  const measurements = definitions.filter(
    (definition) => !definition.hidden && !items.some((entry) => 'metricId' in entry && entry.metricId === definition.id),
  )
  const offeredFields = fields.filter((field) => field.active && !items.some((entry) => 'fieldId' in entry && entry.fieldId === field.id))
  const change = (id: string, next: (entry: FormItem) => FormItem[]) =>
    setItems((current) => current.flatMap((entry) => (readingItemKey(entry) === id ? next(entry) : [entry])))
  return (
    <InlineForm
      error={save.error}
      onCancel={item ? onDone : undefined}
      onSubmit={() => save.run({ id: item?.id, name, items }) && onDone()}
      submitLabel={item ? c.save : s.forms.add}
    >
      <Field label={s.name}>
        <Input onChange={(event) => setName(event.target.value)} value={name} />
      </Field>
      <fieldset className={styles.measurements} data-wide>
        <legend className={styles.legend}>{s.forms.measurements}</legend>
        {rows.length > 0 && (
          <SortableList
            actions={(row) => (
              <Button
                aria-label={s.forms.remove(row.name)}
                icon="close"
                onClick={() => change(row.id, () => [])}
                size="small"
                title={s.forms.remove(row.name)}
                variant="ghost"
              />
            )}
            handleLabel={(row) => s.forms.drag(row.name)}
            items={rows}
            label={s.forms.measurements}
            moved={(row, position, count) => s.forms.moved(row.name, position, count)}
            onMove={(ids) => setItems((current) => ids.flatMap((id) => current.filter((entry) => readingItemKey(entry) === id)))}
            render={(row) => {
              const { entry } = row
              if ('metricId' in entry) return row.name
              return (
                <span className={styles.formRow}>
                  <span className={styles.formRowName}>{row.name}</span>
                  {fieldOf(entry)?.active === false && <small className={styles.formRowNote}>{s.forms.off}</small>}
                  <CheckboxField
                    aria-label={s.forms.requiredItem(row.name)}
                    checked={entry.required === true}
                    label={s.forms.required}
                    onChange={(event) =>
                      change(row.id, (current) => ('fieldId' in current ? [{ ...current, required: event.target.checked }] : [current]))
                    }
                  />
                </span>
              )
            }}
          />
        )}
        {measurements.length > 0 && (
          <Field label={s.forms.addMeasurement}>
            <Select
              onChange={(event) => event.target.value && setItems((current) => [...current, { metricId: event.target.value }])}
              value=""
            >
              <option value="">{s.forms.choose}</option>
              {measurements.map((definition) => (
                <option key={definition.id} value={definition.id}>
                  {definition.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {offeredFields.length > 0 && (
          <Field label={s.forms.addNote}>
            <Select
              onChange={(event) => event.target.value && setItems((current) => [...current, { fieldId: event.target.value }])}
              value=""
            >
              <option value="">{s.forms.chooseNote}</option>
              {offeredFields.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </fieldset>
    </InlineForm>
  )
}
