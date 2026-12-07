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
  openAdministration: () => void
  /** Shared wineries only. */
  inviteTeam?: () => void
  startBatch: () => void
  newWorkOrder: () => void
  receiveStock: () => void
}

/** A new winery's first steps for owners, each with a button to take it. */
export function SetupChecklist({
  actions,
  onHide,
  steps,
  wineryName,
}: {
  actions: SetupActions
  onHide: () => void
  steps: SetupStep[]
  wineryName: string
}) {
  const { vessels } = useWinery().data.state
  const run: Record<SetupStepId, (() => void) | undefined> = {
    tanks: actions.addTanks,
    settings: actions.openAdministration,
    team: actions.inviteTeam,
    batch: actions.startBatch,
    work: actions.newWorkOrder,
    stock: actions.receiveStock,
  }
  const done = steps.filter((step) => step.done).length
  return (
    <Panel
      actions={
        <Button aria-label={g.hideLabel} onClick={onHide} size="small">
          {g.hide}
        </Button>
      }
      className={styles.checklist}
      description={g.progress(done, steps.length)}
      eyebrow={g.eyebrow}
      title={g.title(wineryName)}
    >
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
                  variant={steps.findIndex((item) => !item.done) === index ? 'primary' : 'secondary'}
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
    </Panel>
  )
}
