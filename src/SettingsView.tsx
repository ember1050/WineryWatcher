import { useState, type ReactNode } from 'react'
import { PlanTemplateList } from './FermentationPlans'
import type {
  AnalysisDefinition,
  CategoryDefinition,
  Cellar,
  FermentationPlanTemplate,
  TreatmentProduct,
  VarietyDefinition,
} from './types'
import { Icon } from './ui'
import type { Permissions } from './Workspace'

function slugify(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function SettingsView({
  analysisDefinitions,
  can,
  categories,
  cellars,
  membersPanel,
  mode,
  onAddAnalysisDefinition,
  onAddCategory,
  onAddCellar,
  onUpdateCategory,
  onUpdateCellar,
  onUpdateVariety,
  onAddProduct,
  onAddVariety,
  onBackup,
  onEditPlanTemplate,
  onReset,
  onToggleAnalysisDefinition,
  onToggleCategory,
  onTogglePlanTemplate,
  onToggleProduct,
  onToggleVariety,
  planTemplates,
  products,
  varieties,
}: {
  analysisDefinitions: AnalysisDefinition[]
  can: Permissions
  categories: CategoryDefinition[]
  cellars: Cellar[]
  membersPanel?: ReactNode
  mode: 'demo' | 'cloud'
  onAddAnalysisDefinition: (definition: AnalysisDefinition) => void
  onAddCategory: (category: CategoryDefinition) => void
  onAddCellar: (cellar: Cellar) => void
  onUpdateCellar: (cellar: Cellar) => void
  onUpdateCategory: (category: CategoryDefinition) => void
  onUpdateVariety: (variety: VarietyDefinition) => void
  onAddProduct: (product: TreatmentProduct) => void
  onAddVariety: (variety: VarietyDefinition) => void
  onBackup: () => void
  onEditPlanTemplate: (templateId?: string) => void
  onReset?: () => void
  onToggleAnalysisDefinition: (id: string) => void
  onToggleCategory: (id: string) => void
  onTogglePlanTemplate: (id: string) => void
  onToggleProduct: (id: string) => void
  onToggleVariety: (id: string) => void
  planTemplates: FermentationPlanTemplate[]
  products: TreatmentProduct[]
  varieties: VarietyDefinition[]
}) {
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
                  onUpdateCellar({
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
            onAddCellar({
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
              onAddCategory({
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
            onToggle={onToggleCategory}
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
              onUpdateCategory(item as CategoryDefinition)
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
              onAddVariety({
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
            onToggle={onToggleVariety}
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
              onUpdateVariety(item as VarietyDefinition)
              return true
            }}
            itemLabel="variety"
            title="Varieties"
          />
        </div>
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
                onClick={() => onToggleAnalysisDefinition(definition.id)}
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
            onAddAnalysisDefinition({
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
                onClick={() => onToggleProduct(product.id)}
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
            onAddProduct({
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
          onToggle={onTogglePlanTemplate}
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
          <button className="secondary-button" onClick={onBackup} type="button">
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
  abbreviation: string
  /** Varieties belong to a category; categories don't. */
  categories?: CategoryDefinition[]
  categoryId?: string
  items: Array<CategoryDefinition | VarietyDefinition>
  name: string
  onAbbreviationChange: (value: string) => void
  onCategoryChange?: (value: string) => void
  onNameChange: (value: string) => void
  onSubmit: () => void
  onToggle: (id: string) => void
  /** Returns false when the change was refused. */
  onUpdate: (item: CategoryDefinition | VarietyDefinition) => boolean
  /** Singular, lower-case name of one item, such as "variety". */
  itemLabel: string
  title: string
}) {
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
      <h3>{title}</h3>
      <div className="definition-list compact">
        {items.map((item) =>
          editingId === item.id ? (
            <form
              className={`inline-admin-form compact definition-edit${categories ? ' with-category' : ''}`}
              key={item.id}
              onSubmit={(event) => {
                event.preventDefault()
                const next = {
                  ...item,
                  name: draft.name.trim(),
                  abbreviation: draft.abbreviation.trim().toUpperCase() || draft.name.trim().slice(0, 3).toUpperCase(),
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
              <input
                aria-label="Abbreviation"
                maxLength={8}
                onChange={(event) => setDraft((current) => ({ ...current, abbreviation: event.target.value }))}
                value={draft.abbreviation}
              />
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
                <span>
                  {item.abbreviation}
                  {'categoryId' in item && categories ? ` · ${categoryName(item.categoryId)}` : ''}
                </span>
              </div>
              <div className="definition-row-actions">
                <button
                  className="definition-toggle"
                  onClick={() => {
                    setEditingId(item.id)
                    setDraft({
                      name: item.name,
                      abbreviation: item.abbreviation,
                      categoryId: 'categoryId' in item ? item.categoryId : '',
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
        className={`inline-admin-form compact${categories ? ' with-category' : ''}`}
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
        <input
          maxLength={8}
          onChange={(event) => onAbbreviationChange(event.target.value)}
          placeholder="Abbrev."
          value={abbreviation}
        />
        {categories && onCategoryChange && categorySelect(categoryId ?? '', onCategoryChange)}
        <button className="primary-button" type="submit">
          Add
        </button>
      </form>
    </div>
  )
}
