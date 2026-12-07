import { strings } from '../../strings'
import { ChoiceList } from '../../ui/ChoiceList'
import { ScreenCard } from '../../ui/ScreenCard'
import { Icon } from '../../ui/ui'

const w = strings.welcome

export type StartMode = 'demo' | 'cloud'

/** The first screen in a new browser: try the demo, or use WineryWatcher with a team. */
export function WelcomeScreen({ onChoose }: { onChoose: (mode: StartMode) => void }) {
  return (
    <ScreenCard eyebrow={w.eyebrow} subtitle={w.subtitle} title={w.title}>
      <ChoiceList
        choices={[
          { id: 'demo', title: w.demo.title, description: w.demo.description, mark: <Icon name="spark" size={18} /> },
          { id: 'cloud', title: w.team.title, description: w.team.description, mark: <Icon name="cellar" size={18} /> },
        ]}
        label={w.choicesLabel}
        onChoose={(id) => onChoose(id as StartMode)}
      />
      <p>{w.hint}</p>
    </ScreenCard>
  )
}
