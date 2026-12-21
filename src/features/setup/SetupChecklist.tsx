import type { SetupStep, SetupStepId } from '../../domain/setup'
import { inUse } from '../../domain/removal'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { StepMark } from '../../ui/StepMark'
import { Icon } from '../../ui/ui'
import styles from './SetupChecklist.module.css'

const g = strings.setup

export interface SetupActions {
  addTanks: () => void
  /** Opens Settings at its Cellar setup. */
  openSetup: () => void
  /** Shared wineries only. */
  inviteTeam?: () => void
  startBatch: () => void
  newWorkOrder: () => void
  receiveStock: () => void
}

/**
 * A new winery's first steps for owners, each with a button to take it, or
 * a tick once taken. A bar of filled and empty steps shows progress. Its
 * arrow collapses it to its heading, which then names the next step, and
 * opens it again; its × dismisses it until Settings brings it back.
 */
export function SetupChecklist({
  actions,
  collapsed,
  onCollapsedChange,
  onDismiss,
  steps,
  wineryName,
}: {
  actions: SetupActions
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  onDismiss: () => void
  steps: SetupStep[]
  wineryName: string
}) {
  const { vessels } = useWinery().data.state
  const run: Record<SetupStepId, (() => void) | undefined> = {
    tanks: actions.addTanks,
    settings: actions.openSetup,
    team: actions.inviteTeam,
    batch: actions.startBatch,
    work: actions.newWorkOrder,
    stock: actions.receiveStock,
  }
  const done = steps.filter((step) => step.done).length
  const progress = g.progress(done, steps.length)
  const nextIndex = steps.findIndex((step) => !step.done)
  const next = nextIndex === -1 ? undefined : steps[nextIndex]
  return (
    <Panel
      actions={
        <span className={styles.controls}>
          <Button
            aria-expanded={!collapsed}
            aria-label={collapsed ? g.expandLabel : g.collapseLabel}
            className={styles.iconButton}
            icon={collapsed ? 'chevron-left' : 'chevron-down'}
            onClick={() => onCollapsedChange(!collapsed)}
            title={collapsed ? g.expandLabel : g.collapseLabel}
            variant="ghost"
          />
          <Button
            aria-label={g.dismissLabel}
            className={styles.iconButton}
            icon="close"
            onClick={onDismiss}
            title={g.dismissLabel}
            variant="ghost"
          />
        </span>
      }
      className={styles.checklist}
      description={
        <span className={styles.status}>
          <span aria-label={progress} className={styles.progress} role="img">
            {steps.map((step) => (
              <i className={step.done ? styles.filled : undefined} key={step.id} />
            ))}
          </span>
          {collapsed && next && <span>{g.next(g.steps[next.id].title)}</span>}
        </span>
      }
      eyebrow={g.eyebrow}
      title={g.title(wineryName)}
    >
      {!collapsed && (
        <List label={g.label} scroll={false}>
          {steps.map((step, index) => (
            <ListItem
              actions={
                step.done ? (
                  <span aria-label={g.done} className={styles.tick} role="img">
                    <Icon name="check" size={18} strokeWidth={2.6} />
                  </span>
                ) : (
                  <Button
                    onClick={run[step.id]}
                    size="small"
                    unavailable={step.id === 'batch' && !vessels.some(inUse) ? g.needsTank : undefined}
                    variant={index === nextIndex ? 'primary' : 'secondary'}
                  >
                    {g.steps[step.id].action}
                  </Button>
                )
              }
              key={step.id}
              leading={<StepMark done={step.done} number={index + 1} />}
              meta={g.steps[step.id].description}
              title={g.steps[step.id].title}
            />
          ))}
        </List>
      )}
    </Panel>
  )
}

/** In Settings once the checklist is dismissed with steps still to do, to bring it back. */
export function DismissedSetup({ left, onShow }: { left: number; onShow: () => void }) {
  return (
    <Panel
      actions={<Button onClick={onShow}>{g.restore.show}</Button>}
      description={g.restore.description(left)}
      eyebrow={g.eyebrow}
      title={g.restore.title}
    />
  )
}
