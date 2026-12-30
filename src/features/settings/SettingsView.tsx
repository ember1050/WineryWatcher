import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { downloadJson } from '../../lib/download'
import { phoneLayout, useMediaQuery } from '../../lib/useMediaQuery'
import { isBatchNumberFormat, nextBatchNumber, winerySettings } from '../../domain/domain'
import { dateStyleExample } from '../../domain/format'
import type { Batch, DateStyle, LengthUnit, WinerySettings, WorkerAddable } from '../../domain/types'
import { strings } from '../../strings'
import { saveBarrelCare, saveCurrency, saveDateStyle, saveFermentationChecks, saveLengthUnit, saveNumbering, saveWorkerAdds } from '../../systems/definitions'
import { useCommand, useDensityScale, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, Select } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { Icon } from '../../ui/ui'
import { CellarSetupSection } from './CellarSetup'
import { DeleteWineryDialog, type WineryDeletion } from './DeleteWineryDialog'
import { isSetupSection, settingsGroups, type SettingsSection } from './sections'
import styles from './SettingsView.module.css'

const s = strings.settings
const p = s.page

/**
 * Settings, from the cog or the account menu, in three groups: you, this
 * winery (its team, preferences, and data), and its cellar setup. A computer
 * shows the sections beside the chosen one; a phone lists them and opens one
 * at a time. Shared wineries supply the account and team panels; the demo has
 * neither.
 */
export function SettingsView({
  accountPanel,
  activityPanel,
  copySetupPanel,
  lastSection,
  members = 1,
  onDeleteWinery,
  onEditPlanTemplate,
  onReset,
  onSectionChange,
  onSetupSeen,
  onSignIn,
  owners,
  section,
  setupPanel,
  teamPanel,
  wineryName,
  wineryNamePanel,
}: {
  accountPanel?: ReactNode
  /** Every save to a shared winery; owners only. */
  activityPanel?: ReactNode
  /** Copies another of the owner's wineries' setup into this one; shared wineries, owners only. */
  copySetupPanel?: ReactNode
  /** The section a computer shows when the address names none. */
  lastSection: SettingsSection
  /** How many are in a shared winery, the owner included. */
  members?: number
  /** Shared wineries, owners only. */
  onDeleteWinery?: (deletion: WineryDeletion) => Promise<void>
  onEditPlanTemplate: (templateId?: string) => void
  onReset?: () => void
  /** `replace` is true on computers, where choosing a section doesn't add a Back step. */
  onSectionChange: (section: SettingsSection, options: { replace: boolean }) => void
  /** Called with true while a Cellar setup section shows, which ticks off that setup step. */
  onSetupSeen: (seen: true) => void
  /** Leaves the demo for a shared winery. */
  onSignIn?: () => void
  /** The owners' names, for members who need to ask one of them. */
  owners: string[]
  /** The section the address names, if any. */
  section?: string
  /** Brings back a dismissed setup checklist; owners only, while steps are left. */
  setupPanel?: ReactNode
  teamPanel?: ReactNode
  wineryName: string
  /** Renames a shared winery; owners only. */
  wineryNamePanel?: ReactNode
}) {
  const { can } = useWinery()
  const idPrefix = useId()
  const phone = useMediaQuery(phoneLayout)
  const groups = settingsGroups(Boolean(teamPanel), Boolean(activityPanel))
  const sections = groups.flatMap((group) => group.sections)
  const named = sections.find((id) => id === section)
  // A phone lists the sections until one is chosen; a computer always shows one.
  const current = named ?? (phone ? undefined : sections.includes(lastSection) ? lastSection : sections[0])

  const content = useRef<HTMLElement>(null)
  const links = useRef(new Map<SettingsSection, HTMLButtonElement>())
  const opened = useRef<SettingsSection | undefined>(undefined)
  // On a phone the list and a section take turns, so focus follows: into the
  // section when it opens, and back to its place in the list after Back.
  useEffect(() => {
    if (phone && named) content.current?.focus()
    else if (phone && opened.current) links.current.get(opened.current)?.focus()
    opened.current = named
  }, [phone, named])

  useEffect(() => {
    if (isSetupSection(current)) onSetupSeen(true)
  }, [current, onSetupSeen])

  return (
    <div className={styles.settings}>
      {(!phone || !current) && (
        <nav aria-label={p.nav} className={styles.nav}>
          {groups.map((group) => (
            <section aria-labelledby={`${idPrefix}-${group.id}`} className={styles.group} key={group.id}>
              <h2 className={styles.groupTitle} id={`${idPrefix}-${group.id}`}>
                {p.groups[group.id]}
              </h2>
              <ul className={styles.links}>
                {group.sections.map((id) => (
                  <li key={id}>
                    <button
                      aria-current={id === current ? 'page' : undefined}
                      className={styles.link}
                      onClick={() => onSectionChange(id, { replace: !phone })}
                      ref={(node) => {
                        if (node) links.current.set(id, node)
                        else links.current.delete(id)
                      }}
                      type="button"
                    >
                      {p.sections[id]}
                      <Icon name="chevron-right" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      )}
      {current && (
        <section aria-label={p.sections[current]} className={styles.content} ref={content} tabIndex={-1}>
          {current === 'account' && (accountPanel ?? <DemoAccount onSignIn={onSignIn} />)}
          {current === 'team' && (
            <>
              {teamPanel}
              {can.manage && <WorkerAddsSection />}
            </>
          )}
          {current === 'activity' && activityPanel}
          {current === 'preferences' && (
            <>
              {setupPanel}
              {wineryNamePanel}
              {can.manage ? (
                <>
                  <NumberingSection />
                  <PricesSection />
                  <UnitsSection />
                  <DatesSection />
                  <BarrelCareSection />
                  <FermentationChecksSection />
                </>
              ) : (
                <WineryPreferences owners={owners} />
              )}
            </>
          )}
          {current === 'data' && (
            <>
              <DataSection members={members} onDeleteWinery={onDeleteWinery} onReset={onReset} wineryName={wineryName} />
              {copySetupPanel}
            </>
          )}
          {isSetupSection(current) && (
            <CellarSetupSection onEditPlanTemplate={onEditPlanTemplate} owners={owners} section={current} />
          )}
        </section>
      )}
    </div>
  )
}

/** The demo has no account; it can lead to a shared winery instead. */
function DemoAccount({ onSignIn }: { onSignIn?: () => void }) {
  const a = strings.account.panel
  return (
    <Panel description={a.demoDescription} eyebrow={p.sections.account} title={a.demoTitle}>
      {onSignIn && (
        <div className={styles.actions}>
          <Button icon="team" onClick={onSignIn} variant="primary">
            {strings.welcome.team.title}
          </Button>
        </div>
      )}
    </Panel>
  )
}

const addableLists: WorkerAddable[] = ['treatmentProducts', 'varieties', 'analysisDefinitions', 'listItems']

/** Owners choose which setup lists cellar workers may add to. */
function WorkerAddsSection() {
  const { workerAdds } = winerySettings(useWinery().data.state.settings)
  return (
    <Panel description={s.workerAdds.description} eyebrow={p.sections.team} padded title={s.workerAdds.title}>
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
      <Button disabled={!changed} icon="check" type="submit" variant="primary">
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
    [s.dates.title, s.dates.styles[settings.dateStyle](dateStyleExample(settings.dateStyle))],
  ]
  return (
    <Panel description={s.ownersManage(owners)} eyebrow={p.sections.preferences} title={s.preferences.title}>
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
    <Panel description={s.numbering.description} eyebrow={p.sections.preferences} title={s.numbering.title}>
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
      <Button disabled={!changed || !valid} icon="check" type="submit" variant="primary">
        {s.numbering.save}
      </Button>
    </form>
  )
}

function PricesSection() {
  const { currency } = winerySettings(useWinery().data.state.settings)
  return (
    <Panel description={s.prices.description} eyebrow={p.sections.preferences} padded title={s.prices.title}>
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
    <Panel description={s.units.description} eyebrow={p.sections.preferences} padded title={s.units.title}>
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

const dateStyles: DateStyle[] = ['month-first', 'day-first']

function DatesSection() {
  const { dateStyle } = winerySettings(useWinery().data.state.settings)
  return (
    <Panel description={s.dates.description} eyebrow={p.sections.preferences} padded title={s.dates.title}>
      <DatesForm key={dateStyle} saved={dateStyle} />
    </Panel>
  )
}

function DatesForm({ saved }: { saved: DateStyle }) {
  const save = useCommand(saveDateStyle)
  const [value, setValue] = useState(saved)
  return (
    <InlineForm error={save.error} onSubmit={() => save.run(value)} submitDisabled={value === saved} submitLabel={s.dates.save}>
      <Field label={s.dates.label}>
        <Select onChange={(event) => setValue(event.target.value as DateStyle)} value={value}>
          {dateStyles.map((style) => (
            <option key={style} value={style}>
              {s.dates.styles[style](dateStyleExample(style))}
            </option>
          ))}
        </Select>
      </Field>
    </InlineForm>
  )
}

function BarrelCareSection() {
  const { sulfurEveryWeeks, topUpEveryWeeks } = winerySettings(useWinery().data.state.settings)
  const c = strings.barrels.settings
  return (
    <Panel description={c.hint} eyebrow={p.sections.preferences} padded title={c.title}>
      <BarrelCareForm key={`${sulfurEveryWeeks}-${topUpEveryWeeks}`} sulfur={sulfurEveryWeeks} topUp={topUpEveryWeeks} />
    </Panel>
  )
}

function BarrelCareForm({ sulfur, topUp }: { sulfur: number; topUp: number }) {
  const save = useCommand(saveBarrelCare)
  const c = strings.barrels.settings
  const [draft, bind] = useDraft({ sulfurEveryWeeks: String(sulfur), topUpEveryWeeks: String(topUp) })
  const changed = draft.sulfurEveryWeeks !== String(sulfur) || draft.topUpEveryWeeks !== String(topUp)
  return (
    <InlineForm error={save.error} onSubmit={() => save.run(draft)} submitDisabled={!changed} submitLabel={c.save}>
      <Field label={c.sulfurWeeks}>
        <Input max="26" min="1" required step="1" type="number" {...bind('sulfurEveryWeeks')} />
      </Field>
      <Field label={c.topUpWeeks}>
        <Input max="26" min="1" required step="1" type="number" {...bind('topUpEveryWeeks')} />
      </Field>
    </InlineForm>
  )
}

function FermentationChecksSection() {
  const { checkEveryHours, dryAtSg } = winerySettings(useWinery().data.state.settings)
  const c = strings.checks.settings
  return (
    <Panel description={c.hint} eyebrow={p.sections.preferences} padded title={c.title}>
      <FermentationChecksForm dry={dryAtSg} every={checkEveryHours} key={`${checkEveryHours}-${dryAtSg}`} />
    </Panel>
  )
}

function FermentationChecksForm({ dry, every }: { dry: number; every: number }) {
  const save = useCommand(saveFermentationChecks)
  const scale = useDensityScale()
  const c = strings.checks.settings
  const [draft, bind] = useDraft({ checkEveryHours: String(every), dryAt: scale.text(dry) })
  const changed = draft.checkEveryHours !== String(every) || draft.dryAt !== scale.text(dry)
  return (
    <InlineForm
      error={save.error}
      onSubmit={() => save.run({ checkEveryHours: draft.checkEveryHours, dryAtSg: scale.read(draft.dryAt, dry) })}
      submitDisabled={!changed}
      submitLabel={c.save}
    >
      <Field label={c.everyHours}>
        <Input max="168" min="1" required step="1" type="number" {...bind('checkEveryHours')} />
      </Field>
      <Field label={c.dryAt(scale.label)}>
        <Input required step={scale.step} type="number" {...bind('dryAt')} />
      </Field>
    </InlineForm>
  )
}

function DataSection({
  members,
  onDeleteWinery,
  onReset,
  wineryName,
}: {
  members: number
  onDeleteWinery?: (deletion: WineryDeletion) => Promise<void>
  onReset?: () => void
  wineryName: string
}) {
  const { data, mode } = useWinery()
  const [deleting, setDeleting] = useState(false)
  const demo = mode === 'demo'
  return (
    <Panel
      description={demo ? s.data.demoDescription : s.data.sharedDescription}
      eyebrow={p.sections.data}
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
        <DeleteWineryDialog members={members} name={wineryName} onClose={() => setDeleting(false)} onDelete={onDeleteWinery} />
      )}
    </Panel>
  )
}
