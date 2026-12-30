import { useState } from 'react'
import { currentActor, initialsFor, isWorkable, needsPlan, nextWorkOrderCode, vesselLabel, winerySettings, workOrderEyebrow } from '../../domain/domain'
import { setMeasurements, wineryForms } from '../../domain/forms'
import { forSeveralTanks } from '../../domain/rounds'
import type { WorkOrder, WorkOrderTemplate } from '../../domain/types'
import { templateSteps } from '../../domain/workOrderSteps'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Icon } from '../../ui/ui'
import { additionLines, templateTreatments } from './additionsDraft'
import styles from './TemplatePreview.module.css'
import { WorkOrderWindow } from './WorkOrderDialogs'

const t = strings.settings.orders.preview

/** How many of the winery's tanks a template for several tanks is shown with. */
const sampleTanks = 3

/** In a preview nothing is carried out. */
const nothing = () => null

/**
 * A work-order template as the window an order made from it opens in (#15). It's drawn by that
 * window itself, so the preview is what the person doing the work sees; nothing in it can be used.
 */
export function TemplatePreview({
  template,
}: {
  template: Pick<WorkOrderTemplate, 'name' | 'type' | 'estimatedMinutes' | 'description' | 'items' | 'readingSetId' | 'stepTemplateIds' | 'severalTanks' | 'products'>
}) {
  const { state } = useWinery().data
  // As if made now by whoever is looking; what it's for comes with each order.
  const [now] = useState(() => Date.now())
  const actor = currentActor()
  const made = {
    target: t.target,
    assignee: actor,
    assigneeInitials: initialsFor(actor),
    scheduledAt: new Date(now).toISOString(),
    status: 'open',
    createdBy: actor,
  } as const
  const byName = [...state.vessels].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
  // Over several tanks, a row each: shown with the first of the winery's tanks.
  const tanks = template.severalTanks && forSeveralTanks(template.type) ? byName.slice(0, sampleTanks) : []
  // An analysis or a treatment is for wines (Emma 2026-12-30, 1A): shown with the wine in the first tank that has one.
  const sampleTank = byName.find((vessel) => state.batches.some((batch) => batch.id === vessel.batchId && isWorkable(batch)))
  const sample = sampleTank && state.batches.find((batch) => batch.id === sampleTank.batchId)
  // What an analysis measures: its template's reading set, or the first, as a new order has.
  const readingSets = wineryForms(winerySettings(state.settings), 'reading').filter((set) => setMeasurements(set, state.analysisDefinitions).length > 0)
  const set = template.type === 'Analysis' ? (readingSets.find((item) => item.id === template.readingSetId) ?? readingSets[0]) : undefined
  const measured = sample && set ? { batchIds: [sample.id], metricIds: setMeasurements(set, state.analysisDefinitions).map((item) => item.id) } : undefined
  // A treatment's products, at their doses for that wine.
  const catalog = { products: state.treatmentProducts, lots: state.inventoryLots }
  const treated = template.type === 'Treatment' && sample ? additionLines(templateTreatments(template.products ?? [], [sample], catalog), catalog) : undefined
  // Numbered rather than random, so the window isn't drawn afresh each time.
  const additions = treated && 'lines' in treated ? treated.lines.map((line, index) => ({ ...line, id: `template-preview-addition-${index}` })) : undefined
  const forSample = sampleTank && sample && (measured || additions) ? strings.workOrders.perTank.target(vesselLabel(sampleTank), sample.number) : undefined
  const order: WorkOrder = {
    ...made,
    id: 'template-preview',
    code: nextWorkOrderCode(state.workOrders),
    type: template.type,
    name: template.name.trim() || t.untitled,
    target: forSample ?? made.target,
    batchId: additions ? sample?.id : undefined,
    estimatedMinutes: template.estimatedMinutes,
    comment: template.description.trim() || undefined,
    items: template.items?.length ? template.items : undefined,
    readingSetId: set?.id ?? template.readingSetId,
    round:
      tanks.length > 0
        ? { kind: 'tanks', vesselIds: tanks.map((tank) => tank.id), batchIds: tanks.flatMap((tank) => (tank.batchId ? [tank.batchId] : [])) }
        : measured
          ? { kind: 'analysis', ...measured }
          : undefined,
    additions,
  }
  // Each step as an order made from its template.
  const steps = templateSteps(template, state.workOrderTemplates).reduce<WorkOrder[]>((before, choice) => {
    const source = state.workOrderTemplates.find((item) => item.id === choice.templateId)
    const step: WorkOrder = {
      ...made,
      id: `template-preview-${before.length}`,
      code: nextWorkOrderCode([...state.workOrders, order, ...before]),
      parentId: order.id,
      type: choice.type,
      name: choice.name,
      estimatedMinutes: source?.estimatedMinutes,
      comment: source?.description || undefined,
      items: source?.items?.length ? source.items : undefined,
      readingSetId: source?.readingSetId,
    }
    return [...before, step]
  }, [])
  // Made for a wine, as such work is, it's finalized rather than simply marked done.
  const finalizes = needsPlan(order.type) || order.type === 'Analysis' || Boolean(order.readingSetId)
  return (
    <section aria-label={t.title} className={styles.preview}>
      <h4 className={styles.title}>{t.title}</h4>
      <p className={styles.hint}>{t.hint}</p>
      {needsPlan(template.type) && <p className={styles.hint}>{t.planned}</p>}
      {tanks.length > 0 && <p className={styles.hint}>{t.tanks(tanks.length)}</p>}
      {forSample && <p className={styles.hint}>{t.wine}</p>}
      {/* The window as it opens, inert: nothing in it can be clicked or typed in. */}
      <div className={`modal modal-compact ${styles.window}`} data-surface="dark" inert>
        <div className="modal-header">
          <div>
            <p>{workOrderEyebrow(order)}</p>
            <h2>{order.name}</h2>
          </div>
          <span className="icon-button">
            <Icon name="close" />
          </span>
        </div>
        <WorkOrderWindow
          canEdit
          // Drawn afresh as the template changes, since the window keeps what's typed into it.
          key={JSON.stringify([order, steps])}
          now={now}
          onAction={nothing}
          onAdditionsChange={nothing}
          onAddStep={nothing}
          onBookAddition={additions ? nothing : undefined}
          onBookRound={order.round ? nothing : undefined}
          onFieldsChange={nothing}
          onFinalize={finalizes ? nothing : undefined}
          onOpenOrder={nothing}
          onPrint={nothing}
          onRoundChange={nothing}
          onSave={nothing}
          order={order}
          orders={[order, ...steps]}
        />
      </div>
    </section>
  )
}
