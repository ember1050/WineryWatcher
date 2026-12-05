import { useState, type ReactNode } from 'react'
import { batchNumberFormatError, nextBatchNumber, winerySettings } from '../../domain/domain'
import { PlanTemplateList } from '../fermentation/FermentationPlans'
import type {
  AnalysisDefinition,
  Batch,
  CategoryDefinition,
  Cellar,
  QualityGradeDefinition,
  TreatmentProduct,
  VarietyDefinition,
  WinerySettings,
} from '../../domain/types'
import { Icon } from '../../ui/ui'
import type { Permissions } from '../../app/Workspace'
import { downloadJson } from '../../app/export'
import type { WineryData } from '../../storage/wineryData'
import './SettingsView.css'

function replaceById<T extends { id: string }>(items: T[], item: T) {
  return items.map((existing) => (existing.id === item.id ? item : existing))
}

function toggleActive<T extends { id: string; active: boolean }>(items: T[], id: string) {
  return items.map((item) => (item.id === id ? { ...item, active: !item.active } : item))
}

function slugify(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function SettingsView({
  can,
  data,
  membersPanel,
  mode,
  onEditPlanTemplate,
  onNotice,
  onReset,
}: {
  can: Permissions
  data: WineryData
  membersPanel?: ReactNode
  mode: 'demo' | 'cloud'
  onEditPlanTemplate: (templateId?: string) => void
  onNotice: (message: string) => void
  onReset?: () => void
}) {
  const { set } = data
  const {
    analysisDefinitions,
    categories,
    cellars,
    planTemplates,
    qualityGrades,
    treatmentProducts: products,
    varieties,
  } = data.state
  const settings = winerySettings(data.state.settings)
  const saveSettings = (next: WinerySettings) => {
    set.settings(() => [next])
    onNotice('Batch number settings saved.')
  }
  const addCellar = (cellar: Cellar) => set.cellars((current) => [...current, cellar])
  const updateCellar = (cellar: Cellar) => {
    set.cellars((current) => replaceById(current, cellar))
    onNotice(`${cellar.name} saved.`)
  }
  const addCategory = (category: CategoryDefinition) => set.categories((current) => [...current, category])
  const updateCategory = (category: CategoryDefinition) => {
    set.categories((current) => replaceById(current, category))
    onNotice(`${category.name} saved.`)
  }
  const toggleCategory = (id: string) => set.categories((current) => toggleActive(current, id))
  const addVariety = (variety: VarietyDefinition) => set.varieties((current) => [...current, variety])
  const updateVariety = (variety: VarietyDefinition) => {
    set.varieties((current) => replaceById(current, variety))
    onNotice(`${variety.name} saved.`)
  }
  const toggleVariety = (id: string) => set.varieties((current) => toggleActive(current, id))
  const addGrade = (grade: QualityGradeDefinition) => set.qualityGrades((current) => [...current, grade])
  const updateGrade = (grade: QualityGradeDefinition) => {
    set.qualityGrades((current) => replaceById(current, grade))
    onNotice(`${grade.name} saved.`)
  }
  const toggleGrade = (id: string) => set.qualityGrades((current) => toggleActive(current, id))
  const addAnalysisDefinition = (definition: AnalysisDefinition) => {
    set.analysisDefinitions((current) => [...current, definition])
    set.batches((current) =>
      current.map((batch) => ({
        ...batch,
        analyses: [
          ...batch.analyses,
          {
            id: definition.id,
            label: definition.name,
            abbreviation: definition.abbreviation,
            unit: definition.unit,
            value: null,
            observedAt: null,
          },
        ],
      })),
    )
  }
  const toggleAnalysisDefinition = (id: string) =>
    set.analysisDefinitions((current) =>
      current.map((item) => (item.id === id ? { ...item, hidden: !item.hidden } : item)),
    )
  const addProduct = (product: TreatmentProduct) => set.treatmentProducts((current) => [...current, product])
  const toggleProduct = (id: string) => set.treatmentProducts((current) => toggleActive(current, id))
  const togglePlanTemplate = (id: string) => set.planTemplates((current) => toggleActive(current, id))
  const downloadBackup = () =>
    downloadJson('winerywatcher-backup.json', { exportedAt: new Date().toISOString(), ...data.state })
  const [cellarName, setCellarName] = useState('')
  const [cellarLocation, setCellarLocation] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [categoryAbbreviation, setCategoryAbbreviation] = useState('')
  const [varietyName, setVarietyName] = useState('')
  const [varietyCategoryId, setVarietyCategoryId] = useState(
    () => categories.find((item) => item.active)?.id ?? categories[0]?.id ?? '',
  )
  const [editingCellarId, setEditingCellarId] = useState<string | null>(null)
  const [cellarDraft, setCellarDraft] = useState({ name: '', description: '' })
  const [varietyAbbreviation, setVarietyAbbreviation] = useState('')
  const [gradeName, setGradeName] = useState('')
  const [analysisName, setAnalysisName] = useState('')
  const [analysisAbbreviation, setAnalysisAbbreviation] = useState('')
  const [analysisUnit, setAnalysisUnit] = useState('')
  const [analysisGroup, setAnalysisGroup] =
    useState<AnalysisDefinition['group']>('analysis')
  const [analysisDecimals, setAnalysisDecimals] = useState('2')
  const [analysisDefault, setAnalysisDefault] = useState('')
  const [productName, setProductName] = useState('')
  const [productProducer, setProductProducer] = useState('')
  const [productDosage, setProductDosage] = useState('10')
  const [productDosageUnit, setProductDosageUnit] =
    useState<TreatmentProduct['dosageUnit']>('g/hL')
  const [productInventoryUnit, setProductInventoryUnit] =
    useState<TreatmentProduct['inventoryUnit']>('kg')
  const [error, setError] = useState<string | null>(null)

  const ensureUnique = (
    value: string,
    existing: string[],
    label: string,
  ) => {
    const normalized = value.trim().toLocaleLowerCase()
    if (!normalized) {
      setError(`Enter a ${label}.`)
      return false
    }
    if (existing.some((item) => item.toLocaleLowerCase() === normalized)) {
      setError(`That ${label} already exists.`)
      return false
    }
    setError(null)
    return true
  }

  return (
    <div className="admin-stack">
      {membersPanel}
      {!can.manage && (
        <p className="admin-readonly-note" role="note">
          Only owners can change these settings.
        </p>
      )}
      {error && <p className="form-error admin-error">{error}</p>}
      <fieldset className="admin-fieldset" disabled={!can.manage}>

      <AdminSection
        copy="How new batches are numbered when they start, split, or blend."
        title="Batch numbers"
      >
        <NumberingSettings
          batches={data.state.batches}
          key={`${settings.batchNumberFormat}|${settings.autoBatchNumbers}`}
          onSave={saveSettings}
          settings={settings}
        />
      </AdminSection>

      <AdminSection
        copy="Create the physical cellar destinations used by tanks and maps."
        title="Cellars"
      >
        <div className="definition-list">
          {cellars.map((cellar) =>
            editingCellarId === cellar.id ? (
              <form
                className="inline-admin-form definition-edit"
                key={cellar.id}
                onSubmit={(event) => {
                  event.preventDefault()
                  const name = cellarDraft.name.trim()
                  if (
                    !ensureUnique(
                      name,
                      cellars.filter((item) => item.id !== cellar.id).map((item) => item.name),
                      'cellar name',
                    )
                  ) {
                    return
                  }
                  updateCellar({
                    ...cellar,
                    name,
                    description: cellarDraft.description.trim() || 'Location not specified',
                  })
                  setEditingCellarId(null)
                }}
              >
                <input
                  aria-label="Cellar name"
                  onChange={(event) => setCellarDraft((current) => ({ ...current, name: event.target.value }))}
                  value={cellarDraft.name}
                />
                <input
                  aria-label="Location"
                  onChange={(event) =>
                    setCellarDraft((current) => ({ ...current, description: event.target.value }))
                  }
                  value={cellarDraft.description}
                />
                <div className="definition-edit-actions">
                  <button className="definition-toggle" onClick={() => setEditingCellarId(null)} type="button">
                    Cancel
                  </button>
                  <button className="primary-button" type="submit">
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <article key={cellar.id}>
                <div>
                  <strong>{cellar.name}</strong>
                  <span>{cellar.description}</span>
                </div>
                <button
                  className="definition-toggle"
                  onClick={() => {
                    setEditingCellarId(cellar.id)
                    setCellarDraft({ name: cellar.name, description: cellar.description })
                  }}
                  type="button"
                >
                  Edit
                </button>
              </article>
            ),
          )}
        </div>
        <form
          className="inline-admin-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              !ensureUnique(
                cellarName,
                cellars.map((item) => item.name),
                'cellar name',
              )
            ) {
              return
            }
            addCellar({
              id: `${slugify(cellarName)}-${Date.now()}`,
              name: cellarName.trim(),
              description:
                cellarLocation.trim() || 'Location not specified',
            })
            setCellarName('')
            setCellarLocation('')
          }}
        >
          <input
            onChange={(event) => setCellarName(event.target.value)}
            placeholder="Cellar name"
            value={cellarName}
          />
          <input
            onChange={(event) => setCellarLocation(event.target.value)}
            placeholder="Location"
            value={cellarLocation}
          />
          <button className="primary-button" type="submit">
            Add cellar
          </button>
        </form>
      </AdminSection>

      <AdminSection
        copy="Maintain the category and variety choices used when starting batches."
        title="Wine definitions"
      >
        <div className="admin-columns">
          <DefinitionEditor
            abbreviation={categoryAbbreviation}
            items={categories}
            name={categoryName}
            onAbbreviationChange={setCategoryAbbreviation}
            onNameChange={setCategoryName}
            onSubmit={() => {
              if (
                !ensureUnique(
                  categoryName,
                  categories.map((item) => item.name),
                  'category',
                )
              ) {
                return
              }
              addCategory({
                id: `${slugify(categoryName)}-${Date.now()}`,
                name: categoryName.trim(),
                abbreviation:
                  categoryAbbreviation.trim().toUpperCase() ||
                  categoryName.trim().slice(0, 3).toUpperCase(),
                active: true,
              })
              setCategoryName('')
              setCategoryAbbreviation('')
            }}
            onToggle={toggleCategory}
            onUpdate={(item) => {
              if (
                !ensureUnique(
                  item.name,
                  categories.filter((other) => other.id !== item.id).map((other) => other.name),
                  'category',
                )
              ) {
                return false
              }
              updateCategory(item as CategoryDefinition)
              return true
            }}
            itemLabel="category"
            title="Categories"
          />
          <DefinitionEditor
            abbreviation={varietyAbbreviation}
            items={varieties}
            name={varietyName}
            onAbbreviationChange={setVarietyAbbreviation}
            onNameChange={setVarietyName}
            onSubmit={() => {
              if (
                !ensureUnique(
                  varietyName,
                  varieties.map((item) => item.name),
                  'variety',
                )
              ) {
                return
              }
              addVariety({
                id: `${slugify(varietyName)}-${Date.now()}`,
                name: varietyName.trim(),
                categoryId: varietyCategoryId || categories[0]?.id || 'category-other',
                abbreviation:
                  varietyAbbreviation.trim().toUpperCase() ||
                  varietyName.trim().slice(0, 3).toUpperCase(),
                active: true,
              })
              setVarietyName('')
              setVarietyAbbreviation('')
            }}
            categories={categories}
            categoryId={varietyCategoryId}
            onCategoryChange={setVarietyCategoryId}
            onToggle={toggleVariety}
            onUpdate={(item) => {
              if (
                !ensureUnique(
                  item.name,
                  varieties.filter((other) => other.id !== item.id).map((other) => other.name),
                  'variety',
                )
              ) {
                return false
              }
              updateVariety(item as VarietyDefinition)
              return true
            }}
            itemLabel="variety"
            title="Varieties"
          />
        </div>
      </AdminSection>

      <AdminSection
        copy="The grades offered when a batch starts, when its details are edited, and for new blends."
        title="Quality grades"
      >
        <DefinitionEditor
          itemLabel="grade"
          items={qualityGrades}
          name={gradeName}
          onNameChange={setGradeName}
          onSubmit={() => {
            if (!ensureUnique(gradeName, qualityGrades.map((item) => item.name), 'grade')) return
            addGrade({ id: `${slugify(gradeName)}-${Date.now()}`, name: gradeName.trim(), active: true })
            setGradeName('')
          }}
          onToggle={toggleGrade}
          onUpdate={(item) => {
            const others = qualityGrades.filter((other) => other.id !== item.id).map((other) => other.name)
            if (!ensureUnique(item.name, others, 'grade')) return false
            updateGrade(item as QualityGradeDefinition)
            return true
          }}
        />
      </AdminSection>

      <AdminSection
        copy="Define every measurement shown in the batch analysis panel."
        title="Analysis definitions"
      >
        <div className="definition-list compact">
          {analysisDefinitions.map((definition) => (
            <article key={definition.id}>
              <div>
                <strong>
                  {definition.abbreviation} · {definition.name}
                </strong>
                <span>
                  {definition.group} · {definition.unit || 'unitless'} ·{' '}
                  {definition.decimals} decimals
                </span>
              </div>
              <button
                className="definition-toggle"
                onClick={() => toggleAnalysisDefinition(definition.id)}
                type="button"
              >
                {definition.hidden ? 'Show' : 'Hide'}
              </button>
            </article>
          ))}
        </div>
        <form
          className="analysis-definition-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              !ensureUnique(
                analysisName,
                analysisDefinitions.map((item) => item.name),
                'analysis definition',
              )
            ) {
              return
            }
            addAnalysisDefinition({
              id: `${slugify(analysisName)}-${Date.now()}`,
              name: analysisName.trim(),
              abbreviation:
                analysisAbbreviation.trim() ||
                analysisName.trim().slice(0, 4),
              unit: analysisUnit.trim(),
              group: analysisGroup,
              decimals: Math.max(0, Number(analysisDecimals) || 0),
              defaultValue:
                analysisDefault.trim() === ''
                  ? null
                  : Number(analysisDefault),
              hidden: false,
            })
            setAnalysisName('')
            setAnalysisAbbreviation('')
            setAnalysisUnit('')
            setAnalysisDefault('')
          }}
        >
          <input
            onChange={(event) => setAnalysisName(event.target.value)}
            placeholder="Name"
            value={analysisName}
          />
          <input
            onChange={(event) => setAnalysisAbbreviation(event.target.value)}
            placeholder="Abbreviation"
            value={analysisAbbreviation}
          />
          <input
            onChange={(event) => setAnalysisUnit(event.target.value)}
            placeholder="Unit"
            value={analysisUnit}
          />
          <select
            onChange={(event) =>
              setAnalysisGroup(
                event.target.value as AnalysisDefinition['group'],
              )
            }
            value={analysisGroup}
          >
            <option value="measurement">Measurement</option>
            <option value="analysis">Analysis</option>
          </select>
          <input
            min="0"
            onChange={(event) => setAnalysisDecimals(event.target.value)}
            placeholder="Decimals"
            type="number"
            value={analysisDecimals}
          />
          <input
            onChange={(event) => setAnalysisDefault(event.target.value)}
            placeholder="Default value"
            step="any"
            type="number"
            value={analysisDefault}
          />
          <button className="primary-button" type="submit">
            Add analysis
          </button>
        </form>
      </AdminSection>

      <AdminSection
        copy="Treatment products define dosage units independently from supplier lots."
        title="Treatment products"
      >
        <div className="definition-list compact">
          {products.map((product) => (
            <article key={product.id}>
              <div>
                <strong>{product.name}</strong>
                <span>
                  {product.producer} · {product.standardDosage}{' '}
                  {product.dosageUnit}
                </span>
              </div>
              <button
                className="definition-toggle"
                onClick={() => toggleProduct(product.id)}
                type="button"
              >
                {product.active ? 'Disable' : 'Enable'}
              </button>
            </article>
          ))}
        </div>
        <form
          className="analysis-definition-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              !ensureUnique(
                productName,
                products.map((item) => item.name),
                'treatment product',
              )
            ) {
              return
            }
            addProduct({
              id: `${slugify(productName)}-${Date.now()}`,
              name: productName.trim(),
              type: 'Winemaking treatment',
              producer: productProducer.trim() || 'Unspecified producer',
              standardDosage: Number(productDosage),
              dosageUnit: productDosageUnit,
              inventoryUnit: productInventoryUnit,
              active: true,
            })
            setProductName('')
            setProductProducer('')
            setProductDosage('10')
          }}
        >
          <input
            onChange={(event) => setProductName(event.target.value)}
            placeholder="Product name"
            value={productName}
          />
          <input
            onChange={(event) => setProductProducer(event.target.value)}
            placeholder="Producer"
            value={productProducer}
          />
          <input
            min="0.01"
            onChange={(event) => setProductDosage(event.target.value)}
            step="any"
            type="number"
            value={productDosage}
          />
          <select
            onChange={(event) =>
              setProductDosageUnit(
                event.target.value as TreatmentProduct['dosageUnit'],
              )
            }
            value={productDosageUnit}
          >
            <option>g/hL</option>
            <option>mL/hL</option>
          </select>
          <select
            onChange={(event) =>
              setProductInventoryUnit(
                event.target.value as TreatmentProduct['inventoryUnit'],
              )
            }
            value={productInventoryUnit}
          >
            <option>kg</option>
            <option>g</option>
            <option>L</option>
          </select>
          <button className="primary-button" type="submit">
            Add product
          </button>
        </form>
      </AdminSection>

      <AdminSection
        copy="Stages by density with a target temperature, planned additions, and instructions. Applying a plan to a batch copies the template."
        title="Fermentation plans"
      >
        <PlanTemplateList
          onEdit={(templateId) => onEditPlanTemplate(templateId)}
          onToggle={togglePlanTemplate}
          products={products}
          templates={planTemplates}
        />
        <div className="data-actions">
          <button
            className="primary-button"
            onClick={() => onEditPlanTemplate()}
            type="button"
          >
            <Icon name="plus" size={16} />
            New plan template
          </button>
        </div>
      </AdminSection>

      </fieldset>

      <AdminSection
        copy={
          mode === 'demo'
            ? 'All records in the demo are saved in this browser only.'
            : 'Records are stored in the shared winery. Download a copy any time.'
        }
        title={mode === 'demo' ? 'Local data' : 'Your data'}
      >
        <div className="data-actions">
          <button className="secondary-button" onClick={downloadBackup} type="button">
            <Icon name="download" size={16} />
            Download JSON backup
          </button>
          {onReset && (
            <button className="danger-button" onClick={onReset} type="button">
              Reset demo data
            </button>
          )}
        </div>
      </AdminSection>
    </div>
  )
}

function NumberingSettings({
  batches,
  onSave,
  settings,
}: {
  batches: Batch[]
  onSave: (next: WinerySettings) => void
  settings: WinerySettings
}) {
  const [format, setFormat] = useState(settings.batchNumberFormat)
  const [auto, setAuto] = useState(settings.autoBatchNumbers)
  const trimmed = format.trim()
  const formatError = batchNumberFormatError(trimmed)
  const dirty = trimmed !== settings.batchNumberFormat || auto !== settings.autoBatchNumbers

  return (
    <form
      className="numbering-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (!formatError) onSave({ ...settings, batchNumberFormat: trimmed, autoBatchNumbers: auto })
      }}
    >
      <label>
        <span>Number format</span>
        <input onChange={(event) => setFormat(event.target.value)} type="text" value={format} />
        <small>{'{YYYY}'} or {'{YY}'} is the year, and {'{NNN}'} the running number, one N per digit.</small>
      </label>
      <label className="check-row">
        <input checked={auto} onChange={(event) => setAuto(event.target.checked)} type="checkbox" />
        Fill in the next number automatically
      </label>
      {formatError ? (
        <p className="form-error">{formatError}</p>
      ) : (
        <p className="numbering-preview">
          Next number: <strong>{nextBatchNumber(batches, trimmed)}</strong>
        </p>
      )}
      <button className="primary-button" disabled={!dirty || Boolean(formatError)} type="submit">
        Save numbering
      </button>
    </form>
  )
}

function AdminSection({
  children,
  copy,
  title,
}: {
  children: ReactNode
  copy: string
  title: string
}) {
  return (
    <section className="panel admin-section">
      <div className="panel-heading">
        <div>
          <p>ADMINISTRATION</p>
          <h2>{title}</h2>
          <span>{copy}</span>
        </div>
      </div>
      {children}
    </section>
  )
}

interface DefinitionItem {
  id: string
  name: string
  active: boolean
  abbreviation?: string
  categoryId?: string
}

function DefinitionEditor({
  abbreviation,
  categories,
  categoryId,
  items,
  name,
  onAbbreviationChange,
  onCategoryChange,
  onNameChange,
  onSubmit,
  onToggle,
  onUpdate,
  itemLabel,
  title,
}: {
  /** Leave out, with onAbbreviationChange, for items that only have a name. */
  abbreviation?: string
  /** Varieties belong to a category; categories don't. */
  categories?: CategoryDefinition[]
  categoryId?: string
  items: DefinitionItem[]
  name: string
  onAbbreviationChange?: (value: string) => void
  onCategoryChange?: (value: string) => void
  onNameChange: (value: string) => void
  onSubmit: () => void
  onToggle: (id: string) => void
  /** Returns false when the change was refused. */
  onUpdate: (item: DefinitionItem) => boolean
  /** Singular, lower-case name of one item, such as "variety". */
  itemLabel: string
  title?: string
}) {
  const withAbbreviation = onAbbreviationChange !== undefined
  const layout = `${categories ? ' with-category' : ''}${withAbbreviation ? '' : ' name-only'}`
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState({ name: '', abbreviation: '', categoryId: '' })
  const categoryName = (id: string) => categories?.find((item) => item.id === id)?.name ?? 'No category'
  const categorySelect = (value: string, onChange: (next: string) => void) => (
    <select aria-label="Category" onChange={(event) => onChange(event.target.value)} value={value}>
      {categories?.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </select>
  )

  return (
    <div className="definition-editor">
      {title && <h3>{title}</h3>}
      <div className="definition-list compact">
        {items.map((item) =>
          editingId === item.id ? (
            <form
              className={`inline-admin-form compact definition-edit${layout}`}
              key={item.id}
              onSubmit={(event) => {
                event.preventDefault()
                const next = {
                  ...item,
                  name: draft.name.trim(),
                  ...(withAbbreviation
                    ? { abbreviation: draft.abbreviation.trim().toUpperCase() || draft.name.trim().slice(0, 3).toUpperCase() }
                    : {}),
                  ...(categories ? { categoryId: draft.categoryId } : {}),
                }
                if (onUpdate(next)) setEditingId(null)
              }}
            >
              <input
                aria-label="Name"
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                value={draft.name}
              />
              {withAbbreviation && (
                <input
                  aria-label="Abbreviation"
                  maxLength={8}
                  onChange={(event) => setDraft((current) => ({ ...current, abbreviation: event.target.value }))}
                  value={draft.abbreviation}
                />
              )}
              {categories &&
                categorySelect(draft.categoryId, (next) => setDraft((current) => ({ ...current, categoryId: next })))}
              <div className="definition-edit-actions">
                <button className="definition-toggle" onClick={() => setEditingId(null)} type="button">
                  Cancel
                </button>
                <button className="primary-button" type="submit">
                  Save
                </button>
              </div>
            </form>
          ) : (
            <article key={item.id}>
              <div>
                <strong>{item.name}</strong>
                {withAbbreviation && (
                  <span>
                    {item.abbreviation}
                    {item.categoryId && categories ? ` · ${categoryName(item.categoryId)}` : ''}
                  </span>
                )}
              </div>
              <div className="definition-row-actions">
                <button
                  className="definition-toggle"
                  onClick={() => {
                    setEditingId(item.id)
                    setDraft({
                      name: item.name,
                      abbreviation: item.abbreviation ?? '',
                      categoryId: item.categoryId ?? '',
                    })
                  }}
                  type="button"
                >
                  Edit
                </button>
                <button className="definition-toggle" onClick={() => onToggle(item.id)} type="button">
                  {item.active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </article>
          ),
        )}
      </div>
      <form
        className={`inline-admin-form compact${layout}`}
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <input
          onChange={(event) => onNameChange(event.target.value)}
          placeholder={`New ${itemLabel}`}
          value={name}
        />
        {withAbbreviation && (
          <input
            maxLength={8}
            onChange={(event) => onAbbreviationChange(event.target.value)}
            placeholder="Abbrev."
            value={abbreviation}
          />
        )}
        {categories && onCategoryChange && categorySelect(categoryId ?? '', onCategoryChange)}
        <button className="primary-button" type="submit">
          Add
        </button>
      </form>
    </div>
  )
}
