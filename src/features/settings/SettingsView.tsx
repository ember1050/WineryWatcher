import { useId, useState, type ReactNode } from 'react'
import { downloadJson } from '../../lib/download'
import { isBatchNumberFormat, nextBatchNumber, winerySettings } from '../../domain/domain'
import type { Batch, LengthUnit, WinerySettings, WorkerAddable } from '../../domain/types'
import { strings } from '../../strings'
import { saveCurrency, saveLengthUnit, saveNumbering, saveWorkerAdds } from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, Select } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { TabPanel, Tabs } from '../../ui/Tabs'
import { DeleteWineryDialog } from './DeleteWineryDialog'
import styles from './SettingsView.module.css'

const s = strings.settings
const p = s.page

export type SettingsTab = 'account' | 'team' | 'winery'

/**
 * Settings, opened from the account menu: the signed-in account, the team,
 * and the winery's preferences and data. Shared wineries supply the account
 * and team panels; the demo has neither.
 */
export function SettingsView({
  accountPanel,
  onDeleteWinery,
  onReset,
  onSignIn,
  onTabChange,
  owners,
  setupPanel,
  tab,
  teamPanel,
  wineryName,
  wineryNamePanel,
}: {
  accountPanel?: ReactNode
  /** Shared wineries, owners only. */
  onDeleteWinery?: () => Promise<void>
  onReset?: () => void
  /** Leaves the demo for a shared winery. */
  onSignIn?: () => void
  onTabChange: (tab: SettingsTab) => void
  /** The owners' names, for members who need to ask one of them. */
  owners: string[]
  /** Brings back a dismissed setup checklist; owners only, while steps are left. */
  setupPanel?: ReactNode
  tab: SettingsTab
  teamPanel?: ReactNode
  wineryName: string
  /** Renames a shared winery; owners only. */
  wineryNamePanel?: ReactNode
}) {
  const { can } = useWinery()
  const idPrefix = useId()
  const tabs: SettingsTab[] = teamPanel ? ['account', 'team', 'winery'] : ['account', 'winery']
  const current = tabs.includes(tab) ? tab : tabs[0]
  return (
    <div className={styles.page}>
      <Tabs
        idPrefix={idPrefix}
        label={p.tabs.label}
        onChange={onTabChange}
        tabs={tabs.map((id) => ({ id, label: p.tabs[id] }))}
        value={current}
      />
      <TabPanel id={current} idPrefix={idPrefix}>
        {current === 'account' && (accountPanel ?? <DemoAccount onSignIn={onSignIn} />)}
        {current === 'team' && (
          <>
            {teamPanel}
            {can.manage && <WorkerAddsSection />}
          </>
        )}
        {current === 'winery' && (
          <>
            {setupPanel}
            {wineryNamePanel}
            {can.manage ? (
              <>
                <NumberingSection />
                <PricesSection />
                <UnitsSection />
              </>
            ) : (
              <WineryPreferences owners={owners} />
            )}
            <DataSection onDeleteWinery={onDeleteWinery} onReset={onReset} wineryName={wineryName} />
          </>
        )}
      </TabPanel>
    </div>
  )
}

/** The demo has no account; it can lead to a shared winery instead. */
function DemoAccount({ onSignIn }: { onSignIn?: () => void }) {
  const a = strings.account.panel
  return (
    <Panel description={a.demoDescription} eyebrow={p.tabs.account} title={a.demoTitle}>
      {onSignIn && (
        <div className={styles.actions}>
          <Button icon="cellar" onClick={onSignIn} variant="primary">
            {strings.welcome.team.title}
          </Button>
        </div>
      )}
    </Panel>
  )
}

const addableLists: WorkerAddable[] = ['treatmentProducts', 'varieties', 'analysisDefinitions']

/** Owners choose which setup lists cellar workers may add to. */
function WorkerAddsSection() {
  const { workerAdds } = winerySettings(useWinery().data.state.settings)
  return (
    <Panel description={s.workerAdds.description} eyebrow={p.tabs.team} padded title={s.workerAdds.title}>
      <WorkerAddsForm key={workerAdds.join('|')} saved={workerAdds} />
    </Panel>
  )
}

function WorkerAddsForm({ saved }: { saved: WorkerAddable[] }) {
  const save = useCommand(saveWorkerAdds)
  const [chosen, setChosen] = useState(saved)
  const changed = addableLists.some((list) => chosen.includes(list) !== saved.includes(list))
  return (
    <form
      aria-label={s.workerAdds.title}
      className={styles.choices}
      onSubmit={(event) => {
        event.preventDefault()
        save.run(addableLists.filter((list) => chosen.includes(list)))
      }}
    >
      {addableLists.map((list) => (
        <CheckboxField
          checked={chosen.includes(list)}
          key={list}
          label={s.workerAdds.lists[list]}
          onChange={(event) =>
            setChosen((current) => (event.target.checked ? [...current, list] : current.filter((item) => item !== list)))
          }
        />
      ))}
      <Button disabled={!changed} type="submit" variant="primary">
        {strings.common.save}
      </Button>
    </form>
  )
}

/** The winery's preferences as plain values, for members who can't change them. */
function WineryPreferences({ owners }: { owners: string[] }) {
  const { data } = useWinery()
  const settings = winerySettings(data.state.settings)
  const prefs: Array<[string, string]> = [
    [
      s.numbering.title,
      s.preferences.numbering(
        settings.batchNumberFormat,
        settings.autoBatchNumbers,
        nextBatchNumber(data.state.batches, settings.batchNumberFormat),
      ),
    ],
    [s.prices.currency, settings.currency],
    [s.units.lengths, strings.units[settings.lengthUnit].name],
  ]
  return (
    <Panel description={s.ownersManage(owners)} eyebrow={p.tabs.winery} title={s.preferences.title}>
      <List label={s.preferences.title} scroll={false}>
        {prefs.map(([label, value]) => (
          <ListItem key={label} meta={value} title={label} />
        ))}
      </List>
    </Panel>
  )
}

function NumberingSection() {
  const { data } = useWinery()
  const settings = winerySettings(data.state.settings)
  return (
    <Panel description={s.numbering.description} eyebrow={p.tabs.winery} title={s.numbering.title}>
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
    <Panel description={s.prices.description} eyebrow={p.tabs.winery} padded title={s.prices.title}>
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
    <Panel description={s.units.description} eyebrow={p.tabs.winery} padded title={s.units.title}>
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
      eyebrow={p.tabs.winery}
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
