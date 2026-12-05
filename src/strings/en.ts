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

  settings: {
    eyebrow: 'Administration',
    ownersOnly: 'Only owners can change these settings.',
    nameRequired: (thing: string) => `Enter a ${thing}.`,
    nameTaken: (thing: string) => `That ${thing} already exists.`,
    name: 'Name',
    abbreviation: 'Abbreviation',

    numbering: {
      title: 'Batch numbers',
      description: 'How new batches are numbered when they start, split, or blend.',
      format: 'Number format',
      formatHint: '{YYYY} or {YY} is the year, and {NNN} the running number, one N per digit.',
      needsRunningNumber: 'Include one running number, such as {NNN}.',
      automatic: 'Fill in the next number automatically',
      next: 'Next number:',
      save: 'Save numbering',
      saved: 'Batch number settings saved.',
    },

    cellars: {
      title: 'Cellars',
      description: 'Create the physical cellar destinations used by tanks and maps.',
      thing: 'cellar name',
      location: 'Location',
      locationMissing: 'Location not specified',
      add: 'Add cellar',
    },

    wine: {
      title: 'Wine definitions',
      description: 'Maintain the category and variety choices used when starting batches.',
      categories: 'Categories',
      category: 'category',
      categoryLabel: 'Category',
      addCategory: 'Add category',
      varieties: 'Varieties',
      variety: 'variety',
      addVariety: 'Add variety',
      noCategory: 'No category',
      varietyMeta: (abbreviation: string, category: string) => `${abbreviation} · ${category}`,
    },

    grades: {
      title: 'Quality grades',
      description: 'The grades offered when a batch starts, when its details are edited, and for new blends.',
      grade: 'grade',
      add: 'Add grade',
    },

    analyses: {
      title: 'Analysis definitions',
      description: 'Define every measurement shown in the batch analysis panel.',
      thing: 'analysis definition',
      unit: 'Unit',
      unitless: 'unitless',
      group: 'Group',
      decimals: 'Decimals',
      defaultValue: 'Default value',
      groups: { measurement: 'Measurement', analysis: 'Analysis' },
      summary: (abbreviation: string, group: string, unit: string, decimals: number) =>
        `${abbreviation} · ${group} · ${unit} · ${decimals === 1 ? '1 decimal' : `${decimals} decimals`}`,
      add: 'Add analysis',
    },

    products: {
      title: 'Treatment products',
      description: 'Treatment products define dosage units independently from supplier lots.',
      thing: 'treatment product',
      producer: 'Producer',
      producerMissing: 'Unspecified producer',
      dosage: 'Standard dosage',
      dosageRequired: 'Enter a standard dosage above zero.',
      dosageUnit: 'Dosage unit',
      inventoryUnit: 'Stock unit',
      defaultType: 'Winemaking treatment',
      summary: (producer: string, dosage: number, unit: string) => `${producer} · ${dosage} ${unit}`,
      add: 'Add product',
    },

    plans: {
      title: 'Fermentation plans',
      description:
        'Stages by density with a target temperature, planned additions, and instructions. Applying a plan to a batch copies the template.',
      add: 'New plan template',
    },

    data: {
      demoTitle: 'Local data',
      demoDescription: 'All records in the demo are saved in this browser only.',
      sharedTitle: 'Your data',
      sharedDescription: 'Records are stored in the shared winery. Download a copy any time.',
      backup: 'Download JSON backup',
      reset: 'Reset demo data',
    },
  },

  plans: {
    templates: 'Plan templates',
    empty: 'No plan templates yet.',
    disabledName: (name: string) => `${name} · disabled`,
    summary: (stages: number, endsAt: string, tolerance: string) =>
      `${stages === 1 ? '1 stage' : `${stages} stages`} · ends at ${endsAt} SG · behind after ${tolerance} SG`,
    stage: (name: string, startsAt: string | null, temperatureC: number | null, additions: string) =>
      [startsAt === null ? name : `${name} ≤ ${startsAt}`, temperatureC === null ? '' : `${temperatureC} °C`, additions]
        .filter(Boolean)
        .join(' · '),
    stages: (stages: string[]) => stages.join('  →  '),
  },
}
