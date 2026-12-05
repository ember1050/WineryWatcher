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

    prices: {
      title: 'Prices',
      description: 'The currency for lot prices and stock values, as a three-letter code such as USD or EUR.',
      currency: 'Currency',
      currencyInvalid: 'Enter a currency code such as USD or EUR.',
      save: 'Save currency',
      saved: 'Currency saved.',
    },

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
      min: 'Lowest allowed',
      max: 'Highest allowed',
      rangeInvalid: 'The lowest allowed value must be below the highest.',
      numberInvalid: 'Enter numbers for the allowed range, or leave them empty.',
      groups: { measurement: 'Measurement', analysis: 'Analysis' },
      summary: (abbreviation: string, group: string, unit: string, decimals: number, range: string) =>
        [abbreviation, group, unit, decimals === 1 ? '1 decimal' : `${decimals} decimals`, range].filter(Boolean).join(' · '),
      add: 'Add analysis',
    },

    products: {
      title: 'Treatment products',
      description: 'Treatment products define dosage units independently from supplier lots.',
      thing: 'treatment product',
      type: 'Type',
      producer: 'Producer',
      producerMissing: 'Unspecified producer',
      dosage: 'Standard dosage',
      dosageRequired: 'Enter a standard dosage above zero.',
      unitLocked: 'The stock unit is fixed once lots of this product are received.',
      dialogEyebrow: 'Treatment product',
      newTitle: 'New treatment product',
      dosageUnit: 'Dosage unit',
      inventoryUnit: 'Stock unit',
      packSize: 'Pack size',
      packUnit: 'Pack unit',
      packSizeInvalid: 'Enter a pack size above zero, or leave it empty.',
      procedureName: 'Procedure name',
      procedure: 'Procedure',
      procedureHint: 'Shown to the crew when they apply the product.',
      documents: 'Documents',
      documentsHint: 'Links to safety data sheets, technical sheets, and other files.',
      documentName: 'Document name',
      documentUrl: 'Web address',
      documentUrlPlaceholder: 'https://',
      addDocument: 'Add document',
      removeDocument: (name: string) => `Remove ${name}`,
      documentUrlInvalid: (name: string) => `Enter a web address starting with https:// for ${name}.`,
      summary: (type: string, producer: string, dosage: number, unit: string) =>
        [type, producer, `${dosage} ${unit}`].filter(Boolean).join(' · '),
      details: (pack: string, procedureName: string, documents: number) =>
        [
          pack && `Pack of ${pack}`,
          procedureName && `Procedure: ${procedureName}`,
          documents > 0 && (documents === 1 ? '1 document' : `${documents} documents`),
        ]
          .filter(Boolean)
          .join(' · '),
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

  members: {
    eyebrow: 'Shared winery',
    title: 'Members',
    ownerDescription: 'Invite people, choose what they can do, and remove access.',
    memberDescription: 'Everyone who can open this winery.',
    roles: { owner: 'Owner', cellar_worker: 'Cellar worker', viewer: 'Viewer' },
    roleHelp: {
      owner: 'Everything, including settings, tanks, and members.',
      cellar_worker: 'Records cellar work; cannot change settings or tanks.',
      viewer: 'Can look at records but not change them.',
    },
    wineryName: 'Winery name',
    rename: 'Rename winery',
    you: (name: string) => `${name} · you`,
    noEmail: 'No email',
    roleFor: (name: string) => `Role for ${name}`,
    remove: (name: string) => `Remove ${name}`,
    confirmRemove: (name: string) => `Remove ${name} from this winery?`,
    myName: 'Your name on records',
    saveName: 'Save name',
    inviteTitle: 'Invite someone',
    inviteName: 'Their name',
    inviteNameRequired: 'Enter who the invite is for.',
    inviteRole: 'Role',
    createLink: 'Create link',
    sendLink: (name: string) =>
      `Send this link to ${name}. It works once and expires in 14 days. It won't be shown again.`,
    inviteLink: 'Invite link',
    copy: 'Copy',
    copied: 'Copied',
    copyBlocked: 'Copying was blocked. Select the link and copy it yourself.',
    openInvites: 'Open invites',
    inviteMeta: (role: string, expires: string) => `${role} · expires ${expires}`,
    cancelInvite: 'Cancel invite',
    cancelInviteFor: (name: string) => `Cancel the invite for ${name}`,
    leave: 'Leave winery',
    confirmLeave: 'Leave this winery? You will need a new invite to come back.',
  },

  readings: {
    range: (min: number | null | undefined, max: number | null | undefined, unit: string) => {
      const suffix = unit ? ` ${unit}` : ''
      if (min !== null && min !== undefined && max !== null && max !== undefined) return `${min} to ${max}${suffix}`
      if (min !== null && min !== undefined) return `at least ${min}${suffix}`
      if (max !== null && max !== undefined) return `at most ${max}${suffix}`
      return ''
    },
    allowed: (range: string) => `allowed ${range}`,
    outsideRange: (name: string, range: string) =>
      `That's outside the allowed range for ${name}, ${range}. Check the value before saving.`,
    flagged: (value: string) => `${value} (outside range)`,
  },

  stock: {
    eyebrow: 'Treatment inventory',
    receiveTitle: 'Receive supplier lot',
    receive: 'Receive lot',
    product: 'Product',
    noProducts: 'Add a treatment product in Settings before receiving stock.',
    lotNumber: 'Supplier lot number',
    quantity: 'Received quantity',
    lowStockAt: 'Low-stock level',
    receivedAt: 'Received at',
    expiresAt: 'Expires',
    price: (unit: string, currency: string) => `Price per ${unit} (${currency})`,
    priceHint: 'Optional. Gives the value of the stock left.',
    comment: 'Comment',
    editDetails: 'Edit details',
    priceLabel: 'Price',
    pricePerUnit: (price: string, unit: string) => `${price} per ${unit}`,
    stockValue: 'Stock value',
    productRequired: 'Choose a product.',
    lotNumberRequired: 'Enter a supplier lot number.',
    lotNumberTaken: 'That supplier lot number already exists.',
    quantityPositive: 'Received quantity must be greater than zero.',
    lowStockInvalid: 'Enter a low-stock level of zero or more.',
    priceInvalid: 'Enter a price of zero or more, or leave it empty.',
    dateInvalid: 'Enter valid dates.',
    lotMissing: 'This lot no longer exists.',
    received: (product: string, lot: string) => `${product} lot ${lot} received.`,
    saved: (lot: string) => `Lot ${lot} saved.`,
    count: 'Count stock',
    counted: (unit: string) => `Counted amount (${unit})`,
    saveCount: 'Save count',
    writeOff: 'Write off',
    writeOffAmount: (unit: string) => `Amount (${unit})`,
    reason: 'Reason',
    close: 'Close lot',
    closeLeft: (amount: string, unit: string) => `The ${amount} ${unit} left will be written off.`,
    closeEmpty: 'The lot is empty. Closing it takes it off treatment lists and stock alerts.',
    reopen: 'Reopen lot',
    countInvalid: 'Enter the amount counted, zero or more.',
    countUnchanged: 'That matches the stock already recorded.',
    reasonRequired: 'Give a reason, so the record explains the change.',
    writeOffInvalid: (most: string, unit: string) => `Enter an amount above zero and no more than ${most} ${unit}.`,
    lotClosed: 'This lot is closed. Reopen it first.',
    lotOpen: 'This lot is already open.',
    countSaved: (lot: string) => `Stock count for ${lot} saved.`,
    wroteOff: (amount: string, unit: string, lot: string) => `${amount} ${unit} of ${lot} written off.`,
    closed: (lot: string) => `Lot ${lot} closed.`,
    reopened: (lot: string) => `Lot ${lot} reopened.`,
    closedOn: (date: string) => `Closed ${date}`,
    closedLabel: 'Closed',
    status: { closed: 'Closed', empty: 'Empty', expired: 'Expired', low: 'Low stock', 'in-stock': 'In stock' },
    movements: { receipt: 'Received', application: 'Applied', adjustment: 'Count corrected', disposal: 'Written off' },
    note: 'Note',
    movementsSummary: 'Every change to stock',
  },

  treatments: {
    pack: 'Pack',
    procedure: 'Procedure',
    documents: 'Product documents',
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
