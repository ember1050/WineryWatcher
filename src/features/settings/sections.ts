/** Cellar setup: what the cellar works with. Owners change it; everyone else sees what's in use. */
export type SetupSection = 'cellars' | 'wine' | 'grades' | 'analyses' | 'forms' | 'products' | 'plans' | 'orders'

export type SettingsSection = 'account' | 'team' | 'activity' | 'preferences' | 'data' | SetupSection

export type SettingsGroup = { id: 'you' | 'winery' | 'setup'; sections: SettingsSection[] }

export const setupSections: SetupSection[] = ['cellars', 'wine', 'grades', 'analyses', 'forms', 'products', 'plans', 'orders']

/**
 * Settings in its groups: you, this winery, and its cellar setup. Only shared
 * wineries have a team, and only their owners see its activity.
 */
export const settingsGroups = (shared: boolean, activity = false): SettingsGroup[] => [
  { id: 'you', sections: ['account'] },
  {
    id: 'winery',
    sections: shared ? ['team', ...(activity ? (['activity'] as const) : []), 'preferences', 'data'] : ['preferences', 'data'],
  },
  { id: 'setup', sections: setupSections },
]

export const isSetupSection = (section: string | undefined): section is SetupSection =>
  setupSections.includes(section as SetupSection)
