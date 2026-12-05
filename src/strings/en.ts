/**
 * Every English string the app shows, grouped by feature. Strings that need
 * values are functions. Another language would be a file of the same shape
 * (see `Strings` in ./index.ts).
 */
export const en = {
  common: {
    add: 'Add',
    cancel: 'Cancel',
    close: 'Close',
    disable: 'Disable',
    edit: 'Edit',
    enable: 'Enable',
    hide: 'Hide',
    save: 'Save',
    show: 'Show',
    saved: (name: string) => `${name} saved.`,
    editItem: (name: string) => `Edit ${name}`,
    disableItem: (name: string) => `Disable ${name}`,
    enableItem: (name: string) => `Enable ${name}`,
    hideItem: (name: string) => `Hide ${name}`,
    showItem: (name: string) => `Show ${name}`,
  },
}
