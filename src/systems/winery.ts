import { createContext, useContext, useMemo, useState } from 'react'
import { cleaningsBetween, type CurrentUser } from '../domain/domain'
import { densityScale, wineryDensityUnit } from '../domain/density'
import { tankSections } from '../domain/layout'
import type { WorkerAddable } from '../domain/types'
import type { WineryData, WineryKey, WineryState } from '../storage/wineryData'

export interface Permissions {
  /** Change settings, tanks, and the cellar map. */
  manage: boolean
  /** Record cellar work. */
  edit: boolean
  /** Add items to a setup list: owners always, cellar workers when an owner allows it. */
  add: (list: WorkerAddable) => boolean
}

/** The open winery: its data, who is working, and what they may do. */
export interface WinerySession {
  data: WineryData
  can: Permissions
  user: CurrentUser
  mode: 'demo' | 'cloud'
  /** Shows a short confirmation. */
  notify: (message: string) => void
}

export const WineryContext = createContext<WinerySession | null>(null)

export function useWinery(): WinerySession {
  const session = useContext(WineryContext)
  if (!session) throw new Error('useWinery must be used inside the workspace.')
  return session
}

/** Each tank's section, by tank id: the drawn section it stands in on the cellar map. */
export function useTankSections() {
  const { cellarLayout, cellarSections, vessels } = useWinery().data.state
  return useMemo(() => tankSections({ cellarLayout, cellarSections, vessels }), [cellarLayout, cellarSections, vessels])
}

/** Why a command refused to run, worded for the person using the app. */
export class CommandError extends Error {}

/** Who is making a change, and when. */
export interface CommandContext {
  actor: string
  /** ISO time the command runs. */
  at: string
}

/**
 * A change to the winery. Commands are pure: they read the current state and
 * return only the collections they change, with an optional confirmation.
 * They throw a CommandError when the input can't be saved.
 */
export type Command<Input> = (
  state: WineryState,
  input: Input,
  context: CommandContext,
) => { changes: Partial<WineryState>; notice?: string }

/** How densities read in the open winery: in the unit its Density analysis names (#6). */
export function useDensityScale() {
  const { data } = useWinery()
  return densityScale(wineryDensityUnit(data.state.analysisDefinitions))
}

/** Runs a command on the state given, as useCommand does on the open winery: what it would change, or why it refused. */
export function tryCommand<Input>(
  command: Command<Input>,
  state: WineryState,
  input: Input,
  actor: string,
): { outcome?: ReturnType<Command<Input>>; refused?: string } {
  try {
    return { outcome: command(state, input, { actor, at: new Date().toISOString() }) }
  } catch (caught) {
    if (!(caught instanceof CommandError)) throw caught
    return { refused: caught.message }
  }
}

/** Runs a command against the open winery and saves what it changes. `error` says why the last run was refused. */
export function useCommand<Input>(command: Command<Input>) {
  const { data, notify, user } = useWinery()
  const [error, setError] = useState<string | null>(null)
  const run = (input: Input) => {
    let outcome: ReturnType<Command<Input>>
    try {
      outcome = command(data.state, input, { actor: user.name, at: new Date().toISOString() })
    } catch (caught) {
      if (!(caught instanceof CommandError)) throw caught
      setError(caught.message)
      return false
    }
    const changes = { ...outcome.changes }
    // Cleanings the change makes go into each tank's history.
    const cleanings = changes.vessels ? cleaningsBetween(data.state.vessels, changes.vessels, user.name) : []
    if (cleanings.length > 0) changes.sanitationRecords = [...cleanings, ...(changes.sanitationRecords ?? data.state.sanitationRecords)]
    const set = data.set as unknown as Record<WineryKey, (value: unknown) => void>
    for (const key of Object.keys(changes) as WineryKey[]) set[key](changes[key])
    setError(null)
    if (outcome.notice) notify(outcome.notice)
    return true
  }
  return { error, run }
}
