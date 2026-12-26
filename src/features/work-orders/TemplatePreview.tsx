import { needsPlan, nextWorkOrderCode } from '../../domain/domain'
import { forSeveralTanks } from '../../domain/rounds'
import type { WorkOrder, WorkOrderTemplate } from '../../domain/types'
import { templateSteps } from '../../domain/workOrderSteps'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { OrderSheet } from './PrintOrdersDialog'
import styles from './TemplatePreview.module.css'

const t = strings.settings.orders.preview

/** How many of the winery's tanks a template for several tanks is shown with. */
const sampleTanks = 3

/** Known only once an order is made: what it's for, who does it, and when. Left as lines to write on. */
const unknown = { target: '', assignee: '', assigneeInitials: '', scheduledAt: '', status: 'open' } as const

/**
 * A work-order template as an order made from it prints (#15), with its steps on the same sheet.
 * It's drawn by the printout itself, so the preview is what prints.
 */
export function TemplatePreview({
  template,
}: {
  template: Pick<WorkOrderTemplate, 'name' | 'type' | 'estimatedMinutes' | 'description' | 'items' | 'stepTemplateIds' | 'severalTanks'>
}) {
  const { state } = useWinery().data
  // Over several tanks, a row each: shown with the first of the winery's tanks.
  const tanks =
    template.severalTanks && forSeveralTanks(template.type)
      ? [...state.vessels].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true })).slice(0, sampleTanks)
      : []
  const order: WorkOrder = {
    ...unknown,
    id: 'template-preview',
    code: nextWorkOrderCode(state.workOrders),
    type: template.type,
    name: template.name.trim() || t.untitled,
    estimatedMinutes: template.estimatedMinutes,
    comment: template.description.trim() || undefined,
    items: template.items?.length ? template.items : undefined,
    round:
      tanks.length > 0
        ? { kind: 'tanks', vesselIds: tanks.map((tank) => tank.id), batchIds: tanks.flatMap((tank) => (tank.batchId ? [tank.batchId] : [])) }
        : undefined,
  }
  // Each step as an order made from its template.
  const steps = templateSteps(template, state.workOrderTemplates).reduce<WorkOrder[]>((made, choice) => {
    const source = state.workOrderTemplates.find((item) => item.id === choice.templateId)
    const step: WorkOrder = {
      ...unknown,
      id: `template-preview-${made.length}`,
      code: nextWorkOrderCode([...state.workOrders, order, ...made]),
      parentId: order.id,
      type: choice.type,
      name: choice.name,
      estimatedMinutes: source?.estimatedMinutes,
      comment: source?.description || undefined,
      items: source?.items?.length ? source.items : undefined,
    }
    return [...made, step]
  }, [])
  return (
    <section aria-label={t.title} className={styles.preview}>
      <h4 className={styles.title}>{t.title}</h4>
      <p className={styles.hint}>{t.hint}</p>
      {needsPlan(template.type) && <p className={styles.hint}>{t.planned}</p>}
      {tanks.length > 0 && <p className={styles.hint}>{t.tanks(tanks.length)}</p>}
      <div className={styles.paper}>
        <OrderSheet now={0} order={order} state={{ ...state, workOrders: steps }} />
      </div>
    </section>
  )
}
