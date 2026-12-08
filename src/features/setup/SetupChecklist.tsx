import type { SetupStep, SetupStepId } from '../../domain/setup'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { StepMark } from '../../ui/StepMark'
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
 * A new winery's first steps for owners, each with a button to take it.
 * Collapsed, only its heading shows, naming the next step. Dismissed, it's
 * gone until Settings brings it back.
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
        <>
          <Button
            aria-expanded={!collapsed}
            aria-label={collapsed ? g.expandLabel : g.collapseLabel}
            onClick={() => onCollapsedChange(!collapsed)}
            size="small"
          >
            {collapsed ? g.expand : g.collapse}
          </Button>
          <Button aria-label={g.dismissLabel} onClick={onDismiss} size="small" variant="ghost">
            {g.dismiss}
          </Button>
        </>
      }
      className={styles.checklist}
      description={collapsed && next ? g.next(progress, g.steps[next.id].title) : progress}
      eyebrow={g.eyebrow}
      title={g.title(wineryName)}
    >
      {!collapsed && (
        <List label={g.label} scroll={false}>
          {steps.map((step, index) => (
            <ListItem
              actions={
                step.done ? (
                  g.done
                ) : (
                  <Button
                    onClick={run[step.id]}
                    size="small"
                    unavailable={step.id === 'batch' && vessels.length === 0 ? g.needsTank : undefined}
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
