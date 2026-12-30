/**
 * Every English string the app shows, grouped by feature. Strings that need
 * values are functions. Another language would be a file of the same shape
 * (see `Strings` in ./index.ts).
 */
/** Names joined for a sentence: Olive, Sam, and Ana. */
const listOf = (items: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(items)
const dayCount = (count: number) => (count === 1 ? '1 day' : `${count} days`)

export const en = {
  common: {
    add: 'Add',
    cancel: 'Cancel',
    close: 'Close',
    /** A search that found nothing exactly, showing what's a letter off (lib/search.ts). */
    closeMatches: 'No exact matches. Showing close ones.',
    view: 'View',
    viewItem: (name: string) => `View ${name}`,
    hide: 'Hide',
    save: 'Save',
    show: 'Show',
    saved: (name: string) => `${name} saved.`,
    editItem: (name: string) => `Edit ${name}`,
    hideItem: (name: string) => `Hide ${name}`,
    password: {
      show: 'Show password',
      hide: 'Hide password',
      /** Read out for a rule's tick, and for its circle until it's met. */
      met: 'Met',
      unmet: 'Not met yet',
      minLength: (count: number) => `At least ${count} characters`,
      matches: 'Matches the new password',
    },
    delete: 'Delete',
    deleteItem: (name: string) => `Delete ${name}`,
    showItem: (name: string) => `Show ${name}`,
    reason: 'Reason',
    reasonRequired: 'Give a reason, so the record explains the change.',
    occurredAt: 'Occurred at',
    comment: 'Comment',
    /** Shown in a field that can be left empty. */
    optional: 'Optional',
    yes: 'Yes',
    no: 'No',
    /** A ticked checklist step on a work order (#15). */
    stepDone: 'Done',
    /** Heads an operation's preview of what it will do. */
    result: 'Result',
  },

  units: {
    m: { short: 'm', name: 'Meters', one: 'meter' },
    ft: { short: 'ft', name: 'Feet', one: 'foot' },
  },

  settings: {
    /** Eyebrow on the Cellar setup sections' panels. */
    eyebrow: 'Cellar setup',
    /** Settings, from the cog or the account menu: you, this winery, and its cellar setup. */
    page: {
      title: 'Settings',
      nav: 'Settings sections',
      groups: { you: 'You', winery: 'This winery', setup: 'Cellar setup' },
      sections: {
        account: 'Account',
        team: 'Team',
        activity: 'Activity',
        preferences: 'Preferences',
        data: 'Data and backup',
        cellars: 'Cellars',
        wine: 'Wine',
        grades: 'Grades',
        analyses: 'Measurements',
        products: 'Products',
        plans: 'Plans',
        orders: 'Work orders',
        forms: 'Forms',
      },
      /** Where something is in Settings, for directions. */
      place: (section: string) => `Settings › ${section}`,
    },
    /** Shown to members who aren't owners; `owners` lists the owners' names. */
    ownersManage: (owners: string[]) =>
      owners.length > 0 ? `Owners manage these settings: ${listOf(owners)}.` : 'Only owners can change these settings.',
    /** Cellar setup, for a cellar worker an owner lets add to this section's list. */
    youCanAdd: (things: string, owners: string[]) =>
      `You can add new ${things}. Owners manage everything else here${owners.length > 0 ? `: ${listOf(owners)}` : ''}.`,
    workerAdds: {
      title: 'What cellar workers can add',
      description: 'Cellar workers can add to the lists ticked here. Only owners change or remove items.',
      lists: { treatmentProducts: 'Treatment products', varieties: 'Varieties', analysisDefinitions: 'Measurements', listItems: 'Options in your own lists' },
      things: { treatmentProducts: 'treatment products', varieties: 'varieties', analysisDefinitions: 'measurements', listItems: 'options to your lists' },
      saved: 'Saved what cellar workers can add.',
    },
    nameRequired: (thing: string) => `Enter a ${thing}.`,
    nameTaken: (thing: string) => `That ${thing} already exists.`,
    name: 'Name',
    abbreviation: 'Abbreviation',

    prices: {
      title: 'Prices',
      description: 'Currency for prices, such as USD or EUR.',
      currency: 'Currency',
      currencyInvalid: 'Enter a currency code such as USD or EUR.',
      save: 'Save currency',
      saved: 'Currency saved.',
    },

    /** Settings → Winery for members who aren't owners. */
    preferences: {
      title: 'Winery preferences',
      numbering: (format: string, automatic: boolean, next: string) =>
        automatic ? `${format} · filled in automatically · next ${next}` : `${format} · entered by hand`,
    },

    dates: {
      title: 'Dates and times',
      description: 'How dates and times show, for everyone.',
      label: 'Format',
      styles: {
        'month-first': (example: string) => `Month first, 12-hour clock: ${example}`,
        'day-first': (example: string) => `Day first, 24-hour clock: ${example}`,
      },
      save: 'Save format',
      saved: 'Date format saved.',
    },

    units: {
      title: 'Units',
      description: 'Unit for room sizes. Sizes entered convert.',
      lengths: 'Lengths',
      save: 'Save unit',
      saved: 'Unit saved.',
    },

    numbering: {
      title: 'Batch numbers',
      description: 'How new batches are numbered.',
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
      description: 'Each cellar has its own map.',
      thing: 'cellar name',
      location: 'Location',
      locationMissing: 'Location not specified',
      add: 'Add cellar',
      missing: 'This cellar no longer exists.',
      lastOne: 'A winery needs a cellar. Rename this one instead.',
      hasTanks: (count: number) =>
        count === 1 ? 'Move or remove the tank in it first.' : `Move or remove the ${count} tanks in it first.`,
      /** Its drawn sections go with it. */
      confirmDelete: (name: string, sections: number) =>
        sections === 0
          ? `Delete ${name}?`
          : `Delete ${name} and the ${sections === 1 ? 'section' : `${sections} sections`} drawn on its map?`,
      deleted: (name: string) => `${name} deleted.`,
    },

    /** Setup items nothing uses can be deleted; those in use can only be hidden. */
    items: {
      missing: 'This item no longer exists.',
      inUse: (name: string) => `Records use ${name}, so it can only be hidden.`,
      confirmDelete: (name: string, copied?: 'plans' | 'work orders') =>
        copied ? `Delete ${name}? ${copied === 'plans' ? 'Plans' : 'Work orders'} made from it keep their own copy.` : `Delete ${name}? Nothing uses it yet.`,
      deleted: (name: string) => `${name} deleted.`,
    },

    wine: {
      title: 'Wine definitions',
      description: 'Categories and varieties for new batches.',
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
      description: 'Grades for batches and blends.',
      grade: 'grade',
      add: 'Add grade',
    },

    analyses: {
      title: 'Measurements',
      description: 'What you measure, for readings, reading sets, charts, and plans.',
      thing: 'measurement',
      unit: 'Unit',
      unitless: 'unitless',
      /** Density's unit is a choice: readings, plans, and the chart all use it (#6). */
      densityUnits: {
        sg: 'SG (specific gravity)',
        oechsle: '°Oe (Oechsle)',
        brix: '°Bx (Brix)',
        kmw: '°KMW (Klosterneuburger Mostwaage)',
      },
      densityUnitHint: 'Used for readings, plans, and charts.',
      group: 'Group',
      /** What each field does, under it (Emma 2026-12-29). */
      groupHint: 'Lab analyses show in the batch report.',
      decimals: 'Decimals',
      defaultValue: 'Default value',
      defaultHint: 'Filled in when recorded alone.',
      min: 'Lowest allowed',
      minHint: 'Lower readings are flagged.',
      max: 'Highest allowed',
      maxHint: 'Higher readings are flagged.',
      rangeInvalid: 'The lowest allowed value must be below the highest.',
      missing: 'This measurement no longer exists.',
      inUse: (name: string) => `Readings or charts use ${name}, so it can only be hidden.`,
      confirmDelete: (name: string) => `Delete ${name}? No readings use it yet.`,
      deleted: (name: string) => `${name} deleted.`,
      numberInvalid: 'Enter numbers for the allowed range, or leave them empty.',
      groups: { measurement: 'Cellar measurement', analysis: 'Lab analysis' },
      /** Where it's used: the reading sets that ask for it, and the readings taken. */
      usage: (sets: number, readings: number) =>
        [sets === 0 ? '' : sets === 1 ? 'in 1 reading set' : `in ${sets} reading sets`, readings === 0 ? '' : readings === 1 ? '1 reading' : `${readings} readings`]
          .filter(Boolean)
          .join(' · ') || 'not used yet',
      summary: (abbreviation: string, group: string, unit: string, decimals: number, range: string, usage: string) =>
        [abbreviation, group, unit, decimals === 1 ? '1 decimal' : `${decimals} decimals`, range, usage].filter(Boolean).join(' · '),
      add: 'Add measurement',
    },

    products: {
      title: 'Treatment products',
      description: 'What you add to wine, and its usual dose.',
      thing: 'treatment product',
      type: 'Type',
      producer: 'Producer',
      producerMissing: 'Unspecified producer',
      dosage: 'Standard dosage',
      dosageOf: (ingredient: string) => `Standard dosage of ${ingredient}`,
      dosageRequired: 'Enter a standard dosage above zero.',
      unitLocked: 'The stock unit is fixed once lots of this product are received.',
      dialogEyebrow: 'Treatment product',
      newTitle: 'New treatment product',
      dosageUnit: 'Dosage unit',
      unitUnsuited: (unit: string) => `Dose a liquid by volume and anything else by weight; ${unit} doesn't suit this product.`,
      byIngredient: 'Dosed by an ingredient in it, such as SO2',
      ingredient: 'Ingredient',
      ingredientRequired: 'Name the ingredient the dose measures, such as SO2.',
      strength: 'Strength',
      strengthField: 'Strength (%)',
      strengthInvalid: 'Enter how strong the ingredient is, above 0 and up to 100%.',
      /** `{strength}` and `{grams}` come formatted; `{grams}` is ten times the percentage. */
      strengthHint: (liquid: boolean, ingredient: string, strength?: string, grams?: string) =>
        strength && grams
          ? `${strength}% is ${grams} g of ${ingredient || 'it'} per ${liquid ? 'litre' : 'kg'} of the product.`
          : liquid
            ? 'Grams of it in 100 mL of the product.'
            : "Percent of the product's weight.",
      inventoryUnit: 'Stock unit',
      packSize: 'Pack size',
      packUnit: 'Pack unit',
      packSizeInvalid: 'Enter a pack size above zero, or leave it empty.',
      procedureName: 'Procedure name',
      procedure: 'Procedure',
      procedureHint: 'Shown to the crew when they apply the product.',
      documents: 'Documents',
      documentsHint: 'Such as safety data sheets.',
      documentName: 'Document name',
      addDocument: 'Add document',
      summary: (type: string, producer: string, dose: string) => [type, producer, dose].filter(Boolean).join(' · '),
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
      description: 'Fermentation stages by density, with targets and additions.',
      add: 'New plan template',
    },

    orders: {
      title: 'Work-order templates',
      description: 'Jobs that repeat, such as a pump-over.',
      template: 'template name',
      add: 'Add template',
      type: 'Work type',
      estimate: 'Estimated minutes',
      estimateInvalid: 'Estimated minutes must be a whole number, 0 or more.',
      details: 'Description',
      summary: (type: string, minutes?: number, fields = 0, steps = 0, severalTanks = false, products = 0) =>
        [
          type,
          minutes === undefined ? '' : `${minutes} min`,
          fields === 0 ? '' : fields === 1 ? '1 field' : `${fields} fields`,
          products === 0 ? '' : products === 1 ? '1 product' : `${products} products`,
          steps === 0 ? '' : steps === 1 ? '1 step' : `${steps} steps`,
          severalTanks ? 'for several tanks' : '',
        ]
          .filter(Boolean)
          .join(' · '),
      /** What the worker fills in on an order from the template (#15). */
      fields: 'Fields to fill in',
      fieldsHint: 'Fields other than checklist steps are set up under Forms.',
      /** A checklist step typed into the template (Emma 2026-12-30, 1A), made a work-order field when it's saved. */
      newStep: 'New checklist step',
      addStep: 'Add step',
      stepAdded: 'Checklist step · added when saved',
      stepTaken: (name: string) => (name ? `A work-order field is already called ${name}.` : 'Enter a name for the step.'),
      /** A Treatment's products, each wine an order from it is for gets (1A). */
      products: 'Products',
      productsHint: 'Each wine the order is for gets these.',
      noProducts: 'Add a product under Products first.',
      product: 'Product',
      dose: 'Dose',
      doseUnit: 'Unit',
      addProduct: 'Add a product',
      removeProduct: (product: string) => `Remove ${product}`,
      optional: 'Optional',
      optionalItem: (name: string) => `${name} optional`,
      readingSet: 'Measurements',
      readingSetHint: 'A reading set, recorded as readings when the order is finished.',
      noReadingSet: 'None',
      /** Templates whose orders become each order's steps (#15). */
      steps: 'Steps it adds',
      stepsHint: 'Each order made from it gets these as its steps.',
      /** One order for several tanks, a row each (#15). */
      severalTanks: 'One order for several tanks, a row each',
      /** The editor under the list: a template's new, or the one being edited. */
      newTemplate: 'New template',
      editing: (name: string) => `Editing ${name}`,
      /** Beside the editor: an order made from the template, in the window it opens in. */
      preview: {
        title: 'Preview',
        hint: 'An order made from it.',
        untitled: 'New template',
        /** Where an order's target shows, known only once it's made. */
        target: 'The wine or tank it’s for',
        /** For work that moves wine, planned for each order. */
        planned: 'Once its move is planned, the plan shows in it too.',
        tanks: (count: number) => (count === 1 ? 'Shown with one of your tanks.' : `Shown with ${count} of your tanks.`),
        /** An analysis or a treatment, shown for the wine in the winery's first tank (1A). */
        wine: 'Shown with one of your wines.',
      },
    },

    forms: {
      title: 'Reading sets',
      description: 'Measurements recorded together, such as a lab panel.',
      set: 'reading set name',
      add: 'Add reading set',
      measurements: 'Measurements',
      addMeasurement: 'Add a measurement',
      choose: 'Choose a measurement',
      /** Rows of a batch form or work-order template that are the winery's own fields. */
      addField: 'Add a field',
      chooseField: 'Choose a field',
      /** Ticked: the field can't be left empty. */
      required: 'Required',
      requiredItem: (name: string) => `${name} required`,
      off: 'Off: not asked until turned back on',
      measurementsRequired: 'Choose at least one measurement.',
      none: 'None of its measurements are shown.',
      copy: 'Copy',
      copyItem: (name: string) => `Copy ${name}`,
      copyName: (name: string) => `${name} copy`,
      drag: (name: string) => `Move ${name}: drag it, or use the up and down arrow keys`,
      moved: (name: string, position: number, count: number) => `${name} is ${position} of ${count}.`,
      remove: (name: string) => `Remove ${name}`,
      confirmDelete: (name: string) => `Delete the reading set ${name}? Readings recorded with it stay.`,
      deleted: (name: string) => `${name} deleted.`,
      missing: 'That reading set no longer exists.',
      restore: (count: number) => (count === 1 ? 'Restore the deleted provided set' : `Restore ${count} deleted provided sets`),
      restored: (names: string) => `${names} restored.`,
    },

    /** Batch forms (#9): what New batch asks for. Copying, moving, and removing rows read as for reading sets. */
    batchForms: {
      title: 'Batch forms',
      description: 'What New batch asks for. With several forms, it asks which.',
      form: 'batch form name',
      fields: 'Fields',
      alwaysAsked: 'Always asked',
      confirmDelete: (name: string) => `Delete the batch form ${name}? Batches started with it stay as they are.`,
      lastOne: 'New batch needs a form. Change this one instead.',
      missing: 'That batch form no longer exists.',
      restore: (count: number) => (count === 1 ? 'Restore the deleted provided form' : `Restore ${count} deleted provided forms`),
    },

    /** Batch fields (#9): the app's own, which can be renamed, and the winery's. */
    fields: {
      title: 'Batch fields',
      description: "Rename the app's batch fields or add your own, such as the grower.",
      thing: 'field name',
      builtIn: 'Built in',
      renamed: (name: string) => `Built in: ${name}`,
      /** Under a built-in field's name while it's renamed. */
      resetHint: (name: string) => `Leave empty to call it ${name} again.`,
      add: 'Add field',
      type: 'Type',
      types: { step: 'Checklist step', text: 'Text', number: 'Number', choice: 'Choice', date: 'Date', 'yes-no': 'Yes or no' },
      long: 'Several lines',
      unit: 'Unit',
      decimals: 'Decimals',
      source: 'Options from',
      sources: { categories: 'Categories', varieties: 'Varieties', grades: 'Grades', cellars: 'Cellars', products: 'Products' },
      newList: 'A new list',
      options: 'Options, one per line',
      multiple: 'Several can be chosen',
      lockedHint: 'It has values already, so its type and options stay as they are.',
      summary: {
        text: (long: boolean) => (long ? 'Text, several lines' : 'Text'),
        number: (unit: string, decimals: number) => [`Number`, unit, `${decimals} ${decimals === 1 ? 'decimal' : 'decimals'}`].filter(Boolean).join(' · '),
        choice: (source: string, multiple: boolean) => `${multiple ? 'Choices' : 'Choice'} from ${source}`,
        /** Before an owner's list, named as a link to it; ends in a space. */
        choiceFrom: (multiple: boolean) => (multiple ? 'Choices from ' : 'Choice from '),
        showList: (name: string) => `Show the ${name} list`,
        date: 'Date',
        'yes-no': 'Yes or no',
        step: 'Checklist step',
      },
      optionsRequired: 'Enter at least one option.',
      sourceMissing: 'Choose where its options come from.',
      decimalsInvalid: 'Decimals must be a whole number from 0 to 6.',
      typeInvalid: 'Only work-order fields can be checklist steps.',
      locked: (name: string) => `Batches have values for ${name}, so its type and options can't change.`,
      inUse: (name: string) => `Batches have values for ${name}, so it can only be turned off.`,
      confirmDelete: (name: string) => `Delete the field ${name}? No batch has a value for it.`,
      missing: 'That field no longer exists.',
    },

    filtrationFields: {
      title: 'Filtration fields',
      description: 'What a filtration records, such as the grade and sheets.',
    },

    /** Fields work orders ask the worker to fill in (#15). */
    workOrderFields: {
      title: 'Work-order fields',
      description: "Rename the app's work-order fields or add your own, such as checklist steps.",
    },

    /** Owners' own lists of options for choice fields. */
    lists: {
      title: 'Lists',
      description: 'Your own option lists, such as growers or parcels.',
      thing: 'list name',
      name: 'List name',
      add: 'Add list',
      option: 'option',
      /** The box for an option's name, adding or renaming it. */
      optionName: 'Option',
      addOption: 'Add option',
      /** Asked when a new option seems to repeat one already on the list (Emma 2026-12-28). */
      sameAs: (name: string, off: boolean) => (off ? `Did you mean ${name}? It's turned off.` : `Did you mean ${name}?`),
      addAnyway: (name: string) => `Add ${name} anyway`,
      options: (count: number) => (count === 1 ? '1 option' : `${count} options`),
      usedBy: (labels: string[]) => `Used by ${listOf(labels)}`,
      unused: 'Not used by a field',
      empty: 'No options yet.',
      confirmDelete: (name: string, count: number) =>
        `Delete the list ${name}${count > 0 ? ` and its ${count === 1 ? 'option' : `${count} options`}` : ''}? No field uses it.`,
      inUse: (name: string, labels: string[]) => `${listOf(labels)} ${labels.length === 1 ? 'takes' : 'take'} options from ${name}, so it can't be deleted.`,
      missing: 'That list no longer exists.',
    },

    data: {
      demoTitle: 'Local data',
      demoDescription: 'Saved in this browser only.',
      sharedTitle: 'Your data',
      sharedDescription: 'Download a copy any time.',
      backup: 'Download JSON backup',
      reset: 'Reset demo data',
      resetConfirm: 'Reset the demo?',
      resetDone: 'Demo reset.',
      deleteWinery: 'Delete winery',
      deleteEyebrow: 'Shared winery',
      deleteTitle: (name: string) => `Delete ${name}?`,
      deleteWarning: "Deletes the winery and all its records, for everyone. Can't be undone; download a backup first.",
      deleteConfirm: (name: string) => `Type ${name} to confirm`,
      deleting: 'Deleting…',
      /** What goes with a deleted winery, a line each, for the things it holds. */
      deleteLostTitle: 'Deleted with it',
      deleteLost: {
        batches: (count: number) => (count === 1 ? '1 batch' : `${count} batches`),
        readings: (count: number) => (count === 1 ? '1 reading' : `${count} readings`),
        tanks: (count: number) => (count === 1 ? '1 tank' : `${count} tanks`),
        workOrders: (count: number) => (count === 1 ? '1 work order' : `${count} work orders`),
        treatments: (count: number) => (count === 1 ? '1 treatment' : `${count} treatments`),
        lots: (count: number) => (count === 1 ? '1 lot of treatment stock' : `${count} lots of treatment stock`),
        members: (count: number) => (count === 1 ? '1 other member loses access' : `${count} other members lose access`),
      },
      deleteBackup: 'Download a backup first',
      deletePassword: 'Your password',
      /** The delete button while it waits, so the owner stops to read. */
      deleteWait: (seconds: number) => `Delete winery (${seconds})`,
      deletePasswordWrong: "That password isn't right.",
    },

    /** Settings › Data and backup: another winery's setup copied in, for owners (Emma 2026-12-29, 4B). */
    copySetup: {
      title: 'Copy setup from another winery',
      description: "Products, measurements, plans, templates, forms, and lists from a winery you're in. Names already here are skipped.",
      from: 'From',
      choose: 'Choose a winery',
      loading: 'Loading its setup…',
      kinds: {
        products: 'Treatment products',
        measurements: 'Measurements',
        varieties: 'Categories and varieties',
        grades: 'Quality grades',
        plans: 'Fermentation plans',
        templates: 'Work-order templates',
        forms: 'Forms and lists',
      },
      /** Beside each kind: how many are new here, and how many are here already. */
      counts: (fresh: number, here: number) =>
        [fresh > 0 ? `${fresh} new` : '', here > 0 ? `${here} already here` : ''].filter(Boolean).join(' · ') || 'none',
      /** Names, a few then how many more. */
      names: (names: string[]) => (names.length > 8 ? `${names.slice(0, 8).join(', ')}, and ${names.length - 8} more` : listOf(names)),
      also: (names: string) => `Also copied, as what you chose uses them: ${names}.`,
      skipped: (names: string) => `Already here, so skipped: ${names}.`,
      copy: 'Copy setup',
      copied: (count: number, winery: string) => `Copied ${count === 1 ? '1 item' : `${count} items`} from ${winery}.`,
      nothing: 'Everything chosen is already here.',
    },
  },

  members: {
    title: 'Members',
    ownerDescription: 'Invite people and set their roles.',
    memberDescription: 'Everyone who can open this winery.',
    roles: { owner: 'Owner', cellar_worker: 'Cellar worker', viewer: 'Viewer' },
    roleHelp: {
      owner: 'Everything, including settings, tanks, and members.',
      cellar_worker: "Records cellar work. Can't change settings or tanks.",
      viewer: 'Can look at records but not change them.',
    },
    wineryName: 'Winery name',
    wineryNameDescription: 'The name every member sees.',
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
    sendLink: (name: string) => `Send this link to ${name}. It works once, for 14 days, and won't show again.`,
    inviteLink: 'Invite link',
    inviteMessageLabel: 'Message to send',
    roleWithArticle: { owner: 'an owner', cellar_worker: 'a cellar worker', viewer: 'a viewer' },
    inviteMessage: (name: string, winery: string, role: string, url: string) =>
      `Hi ${name}, you're invited to join ${winery} on WineryWatcher as ${role}.\n\nOpen this link to create your account and join:\n${url}\n\nThe link works once and expires in 14 days.`,
    inviteShareTitle: (winery: string) => `Join ${winery} on WineryWatcher`,
    share: 'Share…',
    copyMessage: 'Copy message',
    copyLink: 'Copy link',
    copied: 'Copied',
    copyBlocked: 'Copying was blocked. Select the link and copy it yourself.',
    openInvites: 'Open invites',
    inviteMeta: (role: string, expires: string) => `${role} · expires ${expires}`,
    cancelInvite: 'Cancel invite',
    cancelInviteFor: (name: string) => `Cancel the invite for ${name}`,
    leave: 'Leave winery',
    confirmLeave: 'Leave this winery? You will need a new invite to come back.',
  },

  welcome: {
    eyebrow: 'WineryWatcher',
    title: 'Welcome',
    subtitle: 'Cellar records and traceability for your winery.',
    choicesLabel: 'How do you want to start?',
    demo: {
      title: 'Try the demo',
      description: 'A sample winery, saved only in this browser.',
    },
    team: {
      title: 'Use with your team',
      description: 'Sign in, set up your winery, and invite your team.',
    },
    hint: 'Got an invite link? Open it to join your winery.',
  },

  setup: {
    eyebrow: 'Getting started',
    title: (winery: string) => `Set up ${winery}`,
    /** Read out for the progress bar of filled and empty steps. */
    progress: (done: number, total: number) => `${done} of ${total} done`,
    /** Beside the progress bar while the checklist is collapsed. */
    next: (step: string) => `Next: ${step}`,
    label: 'Setup steps',
    collapseLabel: 'Collapse the setup checklist',
    expandLabel: 'Expand the setup checklist',
    dismissLabel: 'Dismiss the setup checklist',
    /** `{place}` is where in Settings to bring it back. */
    dismissed: (place: string) => `Setup checklist dismissed. To bring it back, open ${place}.`,
    /** In Settings, after the checklist is dismissed with steps still to do. */
    restore: {
      title: 'Setup checklist',
      description: (left: number) =>
        `You dismissed it with ${left} ${left === 1 ? 'step' : 'steps'} still to do. It shows at the top of the Cellars page.`,
      show: 'Show it again',
    },
    /** Read out for a done step's tick. */
    done: 'Done',
    /** Why Start a batch is greyed out in a winery with no tanks. */
    needsTank: 'Add a tank first. Each batch starts in an empty tank.',
    steps: {
      tanks: {
        title: 'Add your tanks',
        description: 'Put your tanks and barrels on the map.',
        action: 'Add tanks',
      },
      settings: {
        title: 'Look over your setup',
        description: 'Check the starter varieties, measurements, products, and plans.',
        action: 'Open Cellar setup',
      },
      team: {
        title: 'Invite your team',
        description: 'Invite people, each with a role.',
        action: 'Invite people',
      },
      batch: {
        title: 'Start your first batch',
        description: 'Start a batch in an empty tank.',
        action: 'Start a batch',
      },
      work: {
        title: 'Plan work for the team',
        description: 'Assign work orders; each person finds theirs under Assigned to me.',
        action: 'New work order',
      },
      stock: {
        title: 'Record your treatment stock',
        description: 'Receive supplier lots, so additions draw from real stock.',
        action: 'Receive lot',
      },
    },
  },

  demoBanner: {
    label: 'Demo',
    text: "Saved only in this browser. Don't enter real records.",
    /** Once, when a demo kept from an older sample winery starts again from the current one. */
    refreshed: 'The sample winery was updated, so the demo started afresh.',
  },

  /** After an update: what changed since this browser last looked, from CHANGELOG.md. */
  whatsNew: {
    title: "What's new",
    version: (version: string) => `Version ${version}`,
    /** Versions missed before the newest, counted rather than listed. */
    earlier: (count: number) => (count === 1 ? 'And 1 earlier version, under All changes.' : `And ${count} earlier versions, under All changes.`),
    dismiss: 'Got it',
    all: 'All changes',
    allUrl: 'https://github.com/ember1050/WineryWatcher/blob/main/CHANGELOG.md',
  },

  /** When this tab runs an older version of the app than the one deployed (#7). */
  update: {
    ready: 'A new version of WineryWatcher is ready.',
    refused: "WineryWatcher was updated, so your last change wasn't saved. Reload to save it.",
    reload: 'Reload',
  },

  /** Changes the server refused from an older version of the app, kept to save once a newer one loads (#7). */
  keptChanges: {
    title: 'Changes not saved',
    intro: 'WineryWatcher was updated before these changes were saved:',
    introUnnamed: 'WineryWatcher was updated before your last changes were saved.',
    more: (count: number) => `and ${count} more`,
    leftOut: (count: number) =>
      count === 1 ? "1 change can't be saved, as its record has been deleted since." : `${count} changes can't be saved, as their records have been deleted since.`,
    choose: 'Save them on the latest records, or discard them.',
    cantSave: "You can't change records in this winery any more, so they can't be saved.",
    discard: 'Discard',
    save: 'Save them',
  },

  account: {
    label: 'Account',
    demoPlace: 'Demo · saved in this browser',
    wineryPlace: (winery: string, role?: string) => (role ? `${winery} · ${role}` : winery),
    openDemo: 'Open the demo',
    switchWinery: 'Switch winery',
    /** The winery badge at the foot of the sidebar: what it is, then what it does. */
    wineryBadge: (winery: string, detail: string, action: string) => `${winery} · ${detail}. ${action}`,
    settings: 'Settings',
    feedback: 'Send feedback',
    install: 'Install the app',
    addToHomeScreen: 'Add to Home Screen',
    /** `{action}` stands for the name of the iPhone menu item, shown in bold. */
    iosHint: 'In Safari, tap the Share button, then {action}. The app then opens full screen like any other app.',
    signOut: 'Sign out',
    /** The Account tab of Settings. */
    panel: {
      title: 'Your account',
      description: 'Your name on records, the email you sign in with, and your role here.',
      demoTitle: 'Demo',
      demoDescription: 'The demo has no account. Sign in to a shared winery to work with your team.',
    },
    password: {
      title: 'Change password',
      current: 'Current password',
      next: 'New password',
      confirm: 'Confirm new password',
      submit: 'Change password',
      tooShort: 'Choose a new password of at least 8 characters.',
      mismatch: "The new passwords don't match.",
      wrongCurrent: "Your current password isn't right.",
      same: 'Choose a password that differs from your current one.',
      offline: "You're offline. Check your connection and try again.",
      failed: 'Your password could not be changed.',
      changed: 'Password changed.',
    },
  },

  sharedWinery: {
    viewOnly: 'View only.',
    eyebrow: 'WineryWatcher beta',
    opening: 'Opening WineryWatcher…',
    backToDemo: 'Back to the demo',
    tryAgain: 'Try again',
    notNow: 'Not now',
    signOut: 'Sign out',
    auth: {
      signInTitle: 'Sign in',
      signUpTitle: 'Create your account',
      subtitle: "Shared wineries keep every member's records in sync.",
      invited: "You've been invited to a winery. Sign in or create an account to join it.",
      signInTab: 'Sign in',
      signUpTab: 'Create account',
      name: 'Your name',
      email: 'Email',
      password: 'Password',
      working: 'One moment…',
      signIn: 'Sign in',
      signUp: 'Create account',
      forgotPassword: 'Forgot your password? Ask whoever runs your beta.',
      nameRequired: 'Enter your name. It appears on the records you make.',
      passwordShort: 'Choose a password of at least 8 characters.',
      confirmEmail: 'Check your email to confirm your account, then sign in.',
      errors: {
        offline: "You're offline. Check your connection and try again.",
        invalidCredentials: "That email and password don't match an account.",
        accountExists: 'An account with this email already exists. Sign in instead.',
        weakPassword: 'Choose a longer password of at least 8 characters.',
        invalidEmail: 'Enter a valid email address.',
        rateLimited: 'Too many attempts. Wait a minute, then try again.',
        signUpClosed: 'New accounts are closed right now.',
        unknown: 'Something went wrong. Try again.',
      },
    },
    join: {
      checkFailed: "Couldn't check the invite",
      checking: 'Checking your invite…',
      notFound: 'Invite not found',
      notFoundHelp: "This invite link isn't valid. Check that you copied all of it.",
      alreadyMember: "You're already a member of this winery.",
      open: (winery: string) => `Open ${winery}`,
      title: (winery: string) => `Join ${winery}`,
      invitedAs: (role: string) => `You're invited as ${role.toLocaleLowerCase()}.`,
      name: 'Your name at this winery',
      joining: 'Joining…',
      join: 'Join winery',
      status: {
        revoked: 'This invite was cancelled. Ask the winery owner for a new link.',
        accepted: 'This invite has already been used. Ask the winery owner for a new link.',
        expired: 'This invite has expired. Ask the winery owner for a new link.',
      },
    },
    picker: {
      title: 'Your wineries',
      label: 'Your wineries',
      loading: 'Loading your wineries…',
      membership: (role: string, name: string) => `${role} · as ${name}`,
      createAnother: 'Create another winery',
    },
    create: {
      title: 'Create a winery',
      noWineries: 'You are not part of a winery yet. Create one, or open an invite link from your winery.',
      name: 'Winery name',
      namePlaceholder: 'e.g. Hillside Cellars',
      yourName: 'Your name',
      startWith: 'Start with',
      starts: {
        sample: {
          title: 'Sample records',
          copy: "Example tanks, batches, and work orders to practise with. Delete the winery when you're done.",
        },
        starter: {
          title: 'Starter settings',
          copy: 'One cellar plus standard varieties, measurements, and products. No tanks or wine yet.',
        },
        backup: {
          title: 'A backup file',
          copy: 'Records from a JSON backup, such as one downloaded from the demo.',
        },
        /** Another of your wineries' setup (Emma 2026-12-29, 4B). */
        setup: {
          title: 'Setup from one of your wineries',
          copy: 'Its products, measurements, plans, templates, forms, and lists. No tanks, wine, or stock.',
        },
      },
      copyFrom: 'Copy from',
      setupSummary: (name: string) => `Copied setup from ${name}`,
      backupFile: 'Backup file',
      backupSummary: (tanks: number, batches: number, orders: number) =>
        `${tanks} tanks, ${batches} batches, ${orders} work orders`,
      notBackup: 'That file is not a WineryWatcher backup.',
      unreadable: 'That backup could not be read.',
      chooseBackup: 'Choose a backup file first.',
      partlySeeded: (message: string) => `The winery was created, but some records weren't added: ${message}`,
      openAnyway: (message: string) => `${message}\n\nOpen the new winery anyway?`,
      creating: 'Creating…',
      create: 'Create winery',
      importedSummary: (fileName: string) => `Imported ${fileName}`,
      seededSummary: { sample: 'Added sample records', starter: 'Added starter records' },
    },
    workspace: {
      openFailed: "Couldn't open this winery",
      chooseAnother: 'Choose another winery',
      loading: 'Loading your winery…',
      member: 'Member',
      subtitle: (role: string, count: number) => `${role} · ${count} member${count === 1 ? '' : 's'}`,
      unsaved: 'Some changes are still being saved. Leave anyway and lose them?',
      goneTitle: "This winery isn't available",
      goneHelp: 'It was deleted, or an owner removed you from it.',
    },
  },

  blend: {
    done: 'Blend recorded.',
    receive: (tank: string, batch: string) => `${tank} · ${batch} (this batch receives the others)`,
    removeSource: 'Remove source',
    loss: 'Loss',
    lost: (volume: string) => `${volume} lost`,
    /** Into several tanks: what each gets. */
    parts: (wine: string, list: string) => `Each tank gets a part of ${wine}: ${list}.`,
    /** When every source is a part of one wine, what they make stays that wine. */
    sameWine: (wine: string) => `These are all parts of ${wine}, so what they make stays ${wine}.`,
    whole: (wine: string, tank: string) => `All of ${wine} comes together in ${tank}, so it's ${wine} again.`,
    mismatch: (into: string, out: string) => `The tanks take ${into}, but the blend makes ${out}.`,
  },

  split: {
    /** After choosing several tanks, when the wine runs out before the last of them. */
    unneeded: (count: number, volume: string) =>
      `${volume} fills the first tanks chosen, so ${count === 1 ? 'the last one was' : `the last ${count} were`} left out.`,
  },

  rack: {
    done: 'Batch racked.',
    volume: 'Volume',
    addTank: 'Add a tank',
    removeTank: 'Remove this tank',
    cleaned: (tank: string) => `${tank} cleaned before filling`,
    noTank: 'No empty tank.',
    /** When the tanks chosen can't hold all of it. */
    full: (capacity: string, rest: string, source: string) => `The tanks hold ${capacity}; ${rest} stays in ${source}.`,
    over: (volume: string) => `${volume} more than there is.`,
    moves: (source: string, destination: string) => `${source} empties and needs cleaning; the batch moves to ${destination}.`,
    parts: (wine: string, list: string) => `${wine} becomes the name for the whole wine, and each tank gets a part: ${list}.`,
    newParts: (wine: string, list: string) => `Each tank gets a new part of ${wine}: ${list}.`,
    partIn: (part: string, tank: string) => `${part} in ${tank}`,
    partStays: (part: string, tank: string) => `${part} stays in ${tank}`,
    empties: (tank: string) => `${tank} becomes empty and needs cleaning.`,
    partKeeps: (part: string, volume: string, tank: string) => `${part} keeps ${volume} in ${tank}.`,
    partEnds: (part: string, tank: string) => `${part} is then finished, and ${tank} needs cleaning.`,
    /** After racking into several tanks, or into one with some left behind. */
    intoParts: (parts: string) => `Racked into ${parts}.`,
  },

  /** Wine filtered on its way into a tank (#16). */
  filtration: {
    /** What a Filtration order is choosing a batch for (#15). */
    action: 'Filtration',
    filtered: 'Filtered',
    noFields: 'To record the filter grade or sheets used, add filtration fields in Settings › Forms.',
  },

  /** A wine in several tanks, and its parts: one in each tank. */
  parts: {
    eyebrow: 'PARTS',
    tanks: (count: number) => (count === 1 ? '1 tank' : `${count} tanks`),
    inTanks: (count: number) => (count === 1 ? 'In 1 tank' : `In ${count} tanks`),
    inParts: 'In parts',
    /** On a wine in several tanks, where a batch shows its tank's capacity. */
    tanksLabel: 'Tanks',
    partOf: (wine: string) => `Part of ${wine}`,
    held: (tank: string, volume: string) => `${tank} · ${volume}`,
    finished: 'Finished',
    none: 'None of its parts hold wine now.',
  },

  /** Fermentation checks (Gärkontrolle, Emma 2026-12-28): the wines due their density and temperature check. */
  checks: {
    due: (count: number) => (count === 1 ? '1 wine is due a fermentation check' : `${count} wines are due a fermentation check`),
    make: 'Make the order',
    /** On the map, beside the tank's state. */
    flag: 'Check due',
    column: 'Fermentation check',
    states: { due: 'Due', checked: 'Checked' },
    settings: {
      title: 'Fermentation checks',
      hint: 'Fermenting wines are due once their last density reading is this old.',
      everyHours: 'Check every (hours)',
      dryAt: (unit: string) => `Dry at (${unit})`,
      save: 'Save fermentation checks',
      saved: 'Fermentation checks saved.',
      invalidHours: 'Enter whole hours from 1 to 168.',
      invalidDry: (low: string, high: string) => `Enter a density from ${low} to ${high}.`,
    },
  },

  workOrders: {
    list: {
      all: 'All',
      mine: 'Assigned to me',
      eyebrow: 'ASSIGNED WORK',
      count: (count: number) => (count === 1 ? '1 work order' : `${count} work orders`),
      label: 'Work orders',
      create: 'New work order',
      printSelected: (count: number) => `Print ${count} selected`,
      done: 'Mark done',
      reopen: 'Reopen',
      complete: (name: string) => `Mark ${name} done`,
      reopenLabel: (name: string) => `Reopen ${name}`,
      assignedTo: 'Assigned to',
      scheduled: 'Scheduled',
      minutes: (minutes: number) => `~${minutes} min`,
      fromPlan: 'Fermentation plan',
    },
    /** Time spent on an order, recorded by whoever did the work. */
    worked: {
      label: 'Minutes worked',
      summary: 'Worked',
      invalid: 'Time worked must be a whole number of minutes.',
    },
    /** Under the work menu once one of its templates is chosen: the kind of work it is (Emma 2026-12-30, 2A). */
    fromTemplate: { typeOf: (type: string) => `${type} · template` },
    perBatch: {
      /** An analysis is the usual job for several batches at once, such as a lab panel. */
      name: 'Analysis panel',
    },
    perTank: {
      target: (tank: string, batch?: string) => (batch ? `${batch} · ${tank}` : tank),
      create: (count: number) => (count === 1 ? 'Create work order' : `Create ${count} work orders`),
    },
    /** What an order is for (Emma 2026-12-30, 7A): tanks and wines chosen, or none for a general job. */
    targets: {
      /** The button and the window choosing them: several or one, tanks too or only wines. */
      choose: {
        any: 'Choose tanks or wines',
        wines: 'Choose wines',
        one: 'Choose a tank or wine',
        wine: 'Choose the wine',
      },
      change: 'Change',
      eyebrow: 'WORK ORDER',
      search: 'Search tanks and wines',
      notInTank: 'Not in a tank',
      empty: 'Empty',
      none: 'Nothing matches.',
      done: 'Done',
      remove: (name: string) => `Remove ${name}`,
      /** Under several chosen: how many orders they make. */
      each: 'One order each',
      rowPerTank: 'One order, a row per tank',
      /** Tanks chosen for an analysis that hold no wine to measure. */
      leftOut: (names: string) => `${names}: no wine, so left out`,
    },
    /** The app's work-order fields, as Settings names them until a winery renames them (#15). */
    builtIns: {
      type: 'Work type',
      name: 'Name',
      target: 'Target',
      assignee: 'Assigned to',
      scheduled: 'Scheduled',
      estimate: 'Estimated minutes',
      worked: 'Minutes worked',
      description: 'Description',
    },
    columns: {
      status: 'Status',
      code: 'Code',
      name: 'Name',
      type: 'Type',
      target: 'Target',
      assignee: 'Assigned to',
      scheduled: 'Scheduled',
      estimate: 'Estimated minutes',
      worked: 'Minutes worked',
      description: 'Description',
    },
    noOrders: 'No work orders yet.',
    noneMine: 'Nothing is assigned to you here.',
    noneMatch: 'No work orders match this filter.',
    planInstead: 'Plan as work order',
    planName: {
      rack: (batch: string) => `Rack ${batch}`,
      split: (batch: string) => `Split ${batch}`,
      blend: (batch: string) => `Blend into ${batch}`,
      volume: (batch: string) => `Change volume of ${batch}`,
      treatment: (batch: string) => `Treat ${batch}`,
    },
    planned: 'Planned operation',
    /** In a new order of a type that can carry out an operation: planning it. */
    planIt: {
      rack: 'Plan the rack',
      split: 'Plan the split',
      blend: 'Plan the blend',
      volume: 'Plan the volume change',
      treatment: 'Plan the treatment',
    },
    /** A Filtration order plans a rack with Filtered ticked (#15). */
    planFiltration: 'Plan the filtration',
    filterName: (batch: string) => `Filter ${batch}`,
    filteredFirst: 'A filtration needs Filtered ticked in its plan. Change the plan, or choose Racking.',
    changePlan: 'Change plan',
    planHint: 'Finalizing the order carries out its plan.',
    planFirst: (type: string) => `Plan the ${type.toLocaleLowerCase()} first, or choose General for a job without a plan.`,
    /** The main button of an operation dialog planning for a work order being made. */
    addPlan: 'Add to work order',
    /** One order over several wines, filled in as a table (#15). */
    /** A treatment order's additions (Emma 2026-12-28): each a product for a wine, booked as it's done. */
    additions: {
      title: 'Additions',
      /** The order's name until it's given another. */
      name: (products: string[]) => `Add ${listOf(products)}`,
      /** A new order's treatments, each planned in its wine's Treatment dialog (Emma 2026-12-30, 3A). */
      planned: 'Planned treatments',
      add: 'Add a treatment',
      addAnother: 'Add another treatment',
      /** Under Add with several wines chosen. */
      toEach: (count: number) => (count === 2 ? 'Each goes to both wines.' : `Each goes to all ${count} wines.`),
      /** A planned treatment, read out: "Fermaid O for 2026-GA-003". */
      lineLabel: (product: string, wine: string) => `${product} for ${wine}`,
      change: (line: string) => `Change ${line}`,
      remove: (line: string) => `Remove ${line}`,
      lot: 'Lot',
      /** The paper's columns for an order's additions. */
      tank: 'Tank',
      wine: 'Wine',
      product: 'Product',
      amount: 'Amount',
      dose: 'Dose',
      noProducts: 'Add a treatment product in Settings first.',
      /** A treatment template's products with no lot in stock (1A). */
      noStock: (products: string[]) => `No stock of ${listOf(products)}, so ${products.length === 1 ? "it isn't" : "they aren't"} planned.`,
      doseInvalid: 'Enter a dose above zero for each product.',
      amountInvalid: 'Enter an amount above zero for each addition.',
      none: 'Add a treatment first.',
      /** A line's tick, read out: "Fermaid O for A01". */
      doneLabel: (product: string, tank: string) => `${product} for ${tank}`,
      leaveOut: 'Leave out',
      include: 'Put back',
      leftOut: 'Left out',
      doneBy: (actor: string, at: string) => `${actor} · ${at}`,
      /** What's left before Mark done. */
      left: (count: number) => (count === 1 ? '1 addition' : `${count} additions`),
      alreadyDone: 'That addition is done already.',
      notDone: "That addition isn't done.",
      lotMissing: 'Choose a lot of that product.',
      takenBack: (product: string) => `${product} taken back`,
      takenBackDetail: (amount: string, lot: string, code: string) => `${amount} back to lot ${lot}, from ${code}.`,
      takenBackMovement: (code: string) => `Taken back, ${code}`,
    },
    round: {
      note: 'One order, a row per wine',
      readingSet: 'Measure',
      noSets: 'Add a reading set with measurements in Settings › Forms first.',
      /** An analysis measures wines (Emma 2026-12-30, 4A). */
      chooseWines: 'Choose the wines to measure.',
      notANumber: (measurement: string, batch: string) => `${measurement} for ${batch} isn't a number.`,
      nothingTyped: 'Type at least one reading first.',
      commentAlone: (batch: string) => `${batch} has a comment but no reading. Type a reading, or clear the comment.`,
      nothingTicked: 'Tick at least one wine to treat.',
      productMissing: 'This product no longer exists.',
      lotRequired: 'Choose the lot the product comes from.',
      failed: (batch: string, reason: string) => `${batch}: ${reason}`,
      target: (count: number) => `${count} wines`,
      /** A template's fields for each of several tanks (#15). */
      tanksTarget: (count: number) => `${count} tanks`,
      noTanks: 'at least one tank ticked',
      tankMissing: (tank: string, fields: string) => `${tank} (${fields})`,
      includeTank: (tank: string) => `Include ${tank}`,
      cleanTogether: 'Tanks to clean, one order, a row each',
      cleanEach: 'Tanks to clean, an order each',
      cellFor: (field: string, tank: string) => `${field} for ${tank}`,
      cleaned: (code: string, cleaned: string[], holding: string[]) =>
        [
          `${code} done${cleaned.length > 0 ? `, and ${listOf(cleaned)} ${cleaned.length === 1 ? 'is' : 'are'} recorded as cleaned` : ''}.`,
          holding.length > 0 ? `${listOf(holding)} ${holding.length === 1 ? "holds a batch, so it wasn't" : "hold batches, so they weren't"} marked as cleaned.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      title: { analysis: 'Readings', treatment: 'Treatments', tanks: 'Tanks' },
      tank: 'Tank',
      wine: 'Wine',
      volume: 'Volume',
      amount: (unit: string) => `Amount (${unit})`,
      treat: 'Treat',
      total: 'Total',
      treatOne: (batch: string) => `Treat ${batch}`,
      reading: (measurement: string, batch: string) => `${measurement} for ${batch}`,
      leftOut: 'Finished or in parts, so left out',
      at: { analysis: 'Measured at', treatment: 'Treated at' },
      lot: 'Supplier lot',
      noLots: 'No lot of this product has stock. Receive one under Treatments first.',
      book: { analysis: 'Save readings', treatment: 'Book treatments' },
      bookHint: {
        analysis: 'Empty rows are skipped. Saving finishes the order.',
        treatment: 'Unticked wines are left out. Booking finishes the order.',
      },
      dose: (product: string, dose: string) => `${product} at ${dose}`,
      timeInvalid: 'Enter when the work was done.',
      booked: 'This round is booked already.',
      bookedOn: (when: string) => `Booked ${when}`,
      compare: 'Compare on a chart',
    },
    /** What a work order asks the worker to fill in (#15). */
    fields: {
      title: 'To fill in',
      optional: (label: string) => `${label} (optional)`,
      missing: (list: string) => `Still to do before it can be done: ${list}.`,
      empty: 'Not filled in',
    },
    /** Orders under another, such as cleaning the tank a rack empties (#15). */
    steps: {
      title: 'Steps',
      progress: (done: number, total: number) => `${done} of ${total} done`,
      stepOf: (code: string) => `Step of ${code}`,
      add: 'Add a step',
      submit: 'Add step',
      /** The step's own window, over its order's. */
      newTitle: 'New step',
      changeTitle: 'Change step',
      save: 'Save step',
      stepOfNew: 'Step of the new order',
      /** A step's target while its order makes one for each tank or wine (Emma 2026-12-30, 6A). */
      eachOwn: 'Each order’s own',
      nameFirst: 'Enter a name for the step.',
      remove: (name: string) => `Remove ${name}`,
      /** In the new-order window. */
      draftHint: 'Each becomes an order under this one.',
      partOf: 'Part of',
      cleanName: 'Clean tank',
      added: (code: string, parent: string) => `${code} added as a step of ${parent}.`,
      createdWith: (code: string, count: number) => `${code} created, with ${count === 1 ? 'its step' : `${count} steps`}.`,
      cancelledWith: (code: string) => `Cancelled with ${code}`,
      cancelsToo: (count: number) =>
        count === 1 ? 'Its unfinished step is cancelled with it.' : `Its ${count} unfinished steps are cancelled with it.`,
      cancelled: (code: string, count: number) => `${code}: cancelled, with ${count === 1 ? 'its step' : `${count} steps`}.`,
      /** A Filtration step rides on its order's move. */
      ridesOn: (code: string) => `Done with ${code}: finalizing it records the filtration, with these details.`,
      notOnItsOwn: (code: string) => `This step is done when ${code} is finalized.`,
      cantAdd: "That step can't go under this order.",
      filteredWith: (code: string) => `Filtered when ${code} was finalized`,
      notFiltered: (code: string) => `Not filtered when ${code} was finalized`,
      /** Once an order is done: its open steps that can be marked done with it, and any that stay open. */
      finishedEyebrow: (code: string) => `${code} done`,
      finishToo: (count: number) => (count === 1 ? 'Mark its open step done too?' : `Mark its ${count} open steps done too?`),
      stayOpen: (count: number) => (count === 1 ? 'This one stays open:' : 'These stay open:'),
      held: (step: string, why: string) => `${step} (${why})`,
      hold: {
        blocked: (reason?: string) => (reason ? `can't proceed: ${reason}` : "can't proceed"),
        fields: (list: string) => `still to fill in: ${list}`,
        finalize: 'finalized on its own',
        book: 'booked on its own',
      },
      leaveOpen: (count: number) => (count === 1 ? 'Leave it open' : 'Leave them open'),
      markToo: (count: number) => (count === 1 ? 'Mark it done' : `Mark ${count} done`),
      doneWith: (code: string) => `Done with ${code}`,
      doneToo: (code: string, count: number, cleaned: string[]) =>
        `${code}: ${count === 1 ? 'its step is' : `its ${count} steps are`} done too${
          cleaned.length > 0 ? `, and ${listOf(cleaned)} ${cleaned.length === 1 ? 'is' : 'are'} recorded as cleaned` : ''
        }.`,
      stillOpen: (codes: string[]) =>
        codes.length === 1 ? `Its step ${codes[0]} is still open.` : `Its steps ${listOf(codes)} are still open.`,
    },
    finalizeAction: 'Finalize…',
    finalize: (code: string) => `Finalize ${code}`,
    finalized: (code: string) => `${code} done.`,
    finalizedComment: 'Finalized; the operation was recorded',
    alreadyFinished: 'This work order is already done or cancelled.',
    describe: {
      rack: (tank: string, loss: number, filtered: boolean) =>
        `Rack to ${tank}${filtered ? ', filtered' : ''}${loss > 0 ? `, ${loss} L loss` : ''}`,
      split: (parts: string) => `Split into ${parts}`,
      blend: (sources: string, tank: string, filtered: boolean) => `Blend ${sources} into ${tank}${filtered ? ', filtered' : ''}`,
      volume: (volume: string) => `Change the volume to ${volume}`,
      treatment: (product: string, dosage: string, lot?: string) =>
        lot ? `Add ${product} at ${dosage}, from lot ${lot}` : `Add ${product} at ${dosage}`,
    },
    part: (tank: string, volume: string) => `${tank} ${volume}`,
    unknown: 'unknown',
  },

  feedback: {
    includes: 'Includes this screen and your browser.',
  },

  report: {
    noLineage: 'No other batch in its history.',
  },

  print: {
    list: 'Print list',
    loss: 'Loss',
    order: 'Print',
    button: 'Print or save PDF',
    eyebrow: 'Work orders',
    title: (count: number) => (count === 1 ? 'Print 1 work order' : `Print ${count} work orders`),
    heading: (code: string, name: string) => `${code} · ${name}`,
    /** A step printed as a part of its order's sheet (#15). */
    stepHeading: (code: string, name: string) => `Step ${code} · ${name}`,
    type: 'Type',
    target: 'Target',
    assignee: 'Assigned to',
    scheduled: 'Scheduled',
    estimate: 'Estimated time',
    worked: 'Time worked',
    minutes: (minutes: number) => `${minutes} min`,
    status: 'Status',
    description: 'Description',
    procedure: 'Procedure',
    documents: 'Documents',
    document: (name: string, url: string) => `${name}: ${url}`,
    doneBy: 'Done by',
    doneAt: 'Date and time',
    notes: 'Notes',
    /** A round's column for ticking each treatment off on paper. */
    roundDone: 'Done',
    roundSkipped: 'Left out',
    /** A procedure's or documents' heading on an order adding several products. */
    forProduct: (title: string, product: string) => `${title}: ${product}`,
  },

  chart: {
    empty: 'No readings yet.',
    /** Worked out from the density and the batch's starting sugar, as a guide. */
    sugar: 'Sugar (estimated)',
    sugarValue: (grams: number) => `${grams} g/L`,
    start: 'Chart start',
    end: 'Chart end',
    alsoShow: 'Also show',
    extraLimit: 'Up to four extra series at once',
    /** Several wines' readings of one measurement on one chart. */
    compare: {
      eyebrow: 'Measurements',
      title: (count: number) => `Compare ${count} wines`,
      measurement: 'Measurement',
      along: 'Along',
      axis: { date: 'Date', day: 'Fermentation day' },
      day: (day: number) => `Day ${day}`,
      label: (measurement: string, count: number) => (count === 1 ? `${measurement} of 1 wine` : `${measurement} of ${count} wines`),
      point: (wine: string, when: string, value: string) => `${wine} · ${when} · ${value}`,
      noReading: 'No reading',
      noMeasurements: 'None of these wines has a reading yet.',
      noneShown: (measurement: string) => `None of the wines shown has a reading of ${measurement} yet.`,
      limit: (count: number) => `Up to ${count} wines show at once. Hide one to show another.`,
    },
  },

  /** Keeping empty barrels sound between wines: sulfur burned in them, or holding water. */
  barrels: {
    /** Each kind of care, as the button that records it. */
    action: { sulfured: 'Burn sulfur', 'holding-water': 'Fill with holding water', 'topped-up': 'Top up holding water' },
    /** Each kind of care, as it reads in a barrel's history. */
    done: { sulfured: 'Sulfur burned', 'holding-water': 'Filled with holding water', 'topped-up': 'Holding water topped up' },
    /** Under each choice for an empty barrel. */
    choice: {
      sulfured: (weeks: number) => `Drained and dry; burn sulfur again in ${weeks} weeks.`,
      'holding-water': (weeks: number) => `Water with acid and SO2 keeps the wood swollen; top it up in ${weeks} weeks.`,
      'topped-up': 'Add water up to the bung.',
    },
    noteHint: {
      sulfured: 'Optional, such as 2.5 g of sulfur.',
      'holding-water': 'Optional, such as 180 g citric acid and 160 g metabisulfite.',
      'topped-up': 'Optional, such as 8 L of water.',
    },
    when: 'When',
    note: 'Note',
    /** How a barrel in storage is kept, as one line. */
    storage: {
      sulfur: (date: string) => `Sulfured ${date}`,
      water: (since: string) => `Holding water since ${since}`,
      waterTopped: (since: string, last: string) => `Holding water since ${since}, topped up ${last}`,
      unknown: 'In storage',
    },
    /** Added to a storage line once the next burn or top-up is due. */
    due: { sulfur: 'sulfur due', water: 'top-up due' },
    dueOn: (date: string) => `next ${date}`,
    /** A barrel's map label adds its storage. */
    mapLabel: (label: string, storage: string) => `${label}, ${storage}`,
    /** Under a map with empty barrels: what each rim means. */
    legend: {
      label: 'Barrel rims',
      sulfur: 'Sulfured',
      water: 'Holding water',
      due: 'Due',
      none: 'Nothing recorded',
      cleaning: 'Needs cleaning',
    },
    /** At the top of an empty barrel's dialog: how it's kept, since when, and what's next. */
    status: {
      ago: (days: number) => (days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`),
      sulfur: (ago: string) => `Sulfured ${ago}`,
      sulfurDue: (ago: string) => `Sulfur due · burned ${ago}`,
      water: (days: number) => (days === 0 ? 'In holding water since today' : `In holding water · ${dayCount(days)}`),
      waterDue: (days: number) => `Top-up due · in holding water ${dayCount(days)}`,
      kept: (days: number) => (days === 0 ? 'In storage since today' : `In storage · ${dayCount(days)}`),
      keptDue: (days: number) => `Care due · in storage ${dayCount(days)}`,
      none: 'No storage care recorded',
      noneDetail: "Empty barrels dry out and leak unless they're kept with sulfur or holding water.",
      unknownHow: "How it's kept isn't recorded",
      filled: (date: string) => `Filled ${date}`,
      toppedUp: (date: string) => `topped up ${date}`,
      nextBurn: (date: string) => `next burn ${date}`,
      nextTopUp: (date: string) => `next top-up ${date}`,
      nextCare: (date: string) => `next care ${date}`,
      dueSince: (date: string, days: number) => (days === 0 ? 'due today' : `due since ${date}, ${dayCount(days)} overdue`),
      /** Beside the choice that's due. */
      flag: 'Due',
    },
    recorded: (action: string, names: string[]) =>
      names.length === 1 ? `${action}: ${names[0]}.` : `${action}: ${names.length} barrels.`,
    onlyEmptyBarrels: 'Only empty barrels can be kept with sulfur or holding water.',
    onlyWater: 'Only barrels kept with holding water can be topped up.',
    whenInvalid: 'Enter when it was done.',
    eyebrow: (names: string[]) => (names.length === 1 ? names[0] : `${names.length} barrels`),
    storageColumn: 'Storage',
    /** Before a stored barrel is filled. */
    rinse: (name: string) => `Drained and rinsed ${name} before filling`,
    /** Starting a batch in a barrel that's in storage. */
    rinseStart: {
      title: (name: string) => `${name} is in storage.`,
      detail: (storage: string) => `${storage}.`,
      done: 'Drained and rinsed',
      skip: 'Start without rinsing',
      reason: 'Reason for starting without rinsing',
    },
    /** An empty barrel in storage (Emma 2026-12-30, 5A): drained and rinsed now, or an order for it, as a tank is cleaned. */
    rinsing: {
      title: (name: string) => `${name} is in storage`,
      mark: 'Mark drained and rinsed',
      order: 'Order rinsing',
      ordered: 'Rinsing ordered',
      /** The order's name. */
      name: 'Drain and rinse',
      done: (barrels: string[]) => `${listOf(barrels)} recorded as drained and rinsed.`,
      /** In its order's window, until it's done. */
      note: (barrel: string) => `Marking this order done records ${barrel} as drained and rinsed.`,
      orderDone: (code: string, barrel: string) => `${code} done, and ${barrel} is recorded as drained and rinsed.`,
    },
    settings: {
      title: 'Barrel care',
      sulfurWeeks: 'Burn sulfur again after (weeks)',
      topUpWeeks: 'Top up holding water after (weeks)',
      hint: 'Usual: sulfur every 3–4 weeks, holding water every 2–4.',
      save: 'Save barrel care',
      saved: 'Barrel care saved.',
      invalid: 'Enter whole weeks from 1 to 26.',
    },
  },
  batches: {
    volumeUpdated: 'Volume updated.',
    lossHint: 'Evaporation, spillage, and processing count as loss.',
    /** The + buttons on a batch's analyses and on its work orders. */
    recordAnalysis: 'Record a reading',
    newOrder: 'New work order for this batch',
    /** Under the starting volume when a batch starts in a tank. */
    tankCapacity: (capacity: string) => `${capacity} tank capacity`,
    /** The app's batch fields, as New batch and the batch page name them until a winery renames them. */
    builtIns: {
      category: 'Category',
      variety: 'Variety',
      started: 'Started',
      number: 'Batch number',
      volume: 'Starting volume',
      grade: 'Quality grade',
      sugar: 'Starting sugar',
      designation: 'Designation',
    },
    /** New batch, filled in with a batch form. */
    start: {
      done: 'Batch started.',
      title: 'New wine batch',
      /** Started from a tank: the title names it, so it's clear which one was clicked. */
      titleIn: (tank: string) => `New wine batch in ${tank}`,
      /** When the tank's room can't be found. */
      eyebrow: 'NEW BATCH',
      form: 'Form',
      designationHint: 'Left empty, it reads New lot.',
      noChoice: '—',
      required: (names: string[]) => `Fill in ${listOf(names)}.`,
      numberInvalid: (name: string) => `${name} must be a number.`,
      addOption: 'Add option',
      newOption: (list: string) => `New option for ${list}`,
      /** Asked when a new option seems to repeat one already on the list (Emma 2026-12-28). */
      sameAs: (name: string, off: boolean) => (off ? `Did you mean ${name}? It's turned off.` : `Did you mean ${name}?`),
      useOption: (name: string) => `Use ${name}`,
      addAnyway: (name: string) => `Add ${name} anyway`,
    },
    list: {
      active: 'Active',
      finished: 'Finished',
      eyebrow: 'BATCH REGISTER',
      activeTitle: 'Active batches',
      finishedTitle: 'Finished batches',
      count: (count: number) => `${count} records · select a batch number to open`,
      noneActive: 'No active batches.',
      noneFinished: 'No finished batches yet.',
      noBatches: 'No batches yet. Start one from an empty tank on the map.',
      open: (batch: string) => `Open ${batch}`,
      newOrders: (count: number) => (count === 1 ? 'New work order for 1 batch' : `New work orders for ${count} batches`),
      compare: 'Compare on a chart',
      /** A finished batch in search results, with the tank it was last in. */
      finishedIn: (tank?: string) => (tank ? `finished in ${tank}` : 'finished'),
    },
    columns: {
      batch: 'Batch',
      prefix: 'Tank prefix',
      tank: 'Tank',
      year: 'Year',
      volume: 'Volume (L)',
      inTankSince: 'In tank since',
      started: 'Started',
      finished: 'Finished',
      lastTank: 'Last tank',
      packaged: 'Packaged',
      lot: 'Bottling lot',
      /** The latest density, in the winery's unit (#13). */
      density: (unit: string) => `Density (${unit})`,
      /** A winery's number field, with its unit. */
      withUnit: (label: string, unit: string) => `${label} (${unit})`,
    },
    /** Finishing a batch: where its wine went, all at once. */
    finish: {
      title: 'Finish batch',
      closes: 'This closes the batch.',
      empties: (tank: string) => `${tank} becomes empty and needs cleaning. `,
      kept: 'The batch record and its history stay available.',
      at: 'Finished at',
      went: 'Where the wine went',
      kinds: { bottles: 'Bottles', kegs: 'Kegs', 'bag-in-box': 'Bag-in-box', bulk: 'Sold in bulk', other: 'Other' },
      kind: 'Into',
      size: 'Size',
      otherSize: 'Other size',
      sizeL: 'Size (L)',
      count: 'How many',
      volume: 'Volume',
      description: 'What became of it',
      descriptionPlaceholder: 'Such as distilled',
      add: 'Add packaging',
      remove: (line: number) => `Remove packaging ${line}`,
      lot: 'Bottling lot',
      lotHint: 'Optional, as on the labels or the bottling record.',
      keepPart: 'Finishes the whole batch. To keep some, split it first.',
      packaged: (packaged: string, total: string, lost: string) => `${packaged} of ${total} packaged; ${lost} lost.`,
      nothing: (total: string) => `Nothing packaged: all ${total} is recorded as lost.`,
      over: (packaged: string, total: string) => `${packaged} is more than the ${total} in the batch.`,
      comment: 'Final comment',
      submit: 'Finish batch',
      /** On a finished batch and its report. */
      volumeAt: 'Volume at finish',
      lost: 'Lost at finish',
      done: (batch: string, tank?: string) => (tank ? `${batch} finished; ${tank} needs cleaning.` : `${batch} finished.`),
    },
    /** Batches that aren't in a tank yet, such as fruit waiting to be crushed. */
    waiting: {
      notInTank: 'Not in a tank',
      trayLabel: 'Batches not in a tank',
      count: (count: number) => (count === 1 ? '1 batch waiting for a tank' : `${count} batches waiting for a tank`),
      putIn: 'Put in a tank',
      putInBatch: (batch: string) => `Put ${batch} in a tank`,
      startWithout: 'Start without a tank',
      startWithoutHint: 'Put it in a tank later.',
      startEyebrow: 'NOT IN A TANK YET',
      emptyTank: (tank: string) => `${tank} is empty`,
      emptyTankEyebrow: 'EMPTY TANK',
      startNew: 'Start a new batch',
      startNewHint: (tank: string) => `In ${tank}.`,
      putInHere: (batch: string) => `Put ${batch} here`,
      waitingSince: (volume: string, variety: string, since: string) => `${volume} of ${variety}, waiting since ${since}.`,
      choices: 'What goes in this tank',
      tank: 'Tank',
      pickTank: 'Choose a tank for the batch',
      loss: 'Loss',
      arrives: (volume: string, tank: string) => `${volume} arrives in ${tank}`,
      holds: (tank: string, batch: string, volume: string) => `${tank} holds ${batch}, ${volume}.`,
      combine: 'Combine them',
      addTo: (batch: string) => `Add to ${batch}`,
      addToHint: 'The batch in the tank keeps its number and history.',
      asNew: 'Make a new batch of both',
      asNewHint: 'Both batches finish, and the new one takes the tank.',
      newNumber: 'New batch number',
      cleaned: 'The tank was cleaned first',
      /** What a split leaves of a batch that isn't in a tank. */
      remains: (volume: string) => `${volume} remains, not in a tank`,
      result: {
        empty: (batch: string, tank: string) => `${batch} moves into ${tank}.`,
        addTo: (batch: string, volume: string) => `${batch} then holds ${volume}.`,
        asNew: (batch: string, volume: string) => `${batch} starts with ${volume}.`,
      },
      done: {
        moved: (batch: string, tank: string) => `${batch} is in ${tank}.`,
        added: (batch: string, target: string) => `${batch} added to ${target}.`,
        made: (batch: string, tank: string) => `${batch} started in ${tank}.`,
      },
    },
  },

  tanks: {
    list: {
      eyebrow: 'ALL TANKS',
      count: (count: number) => (count === 1 ? '1 tank' : `${count} tanks`),
      label: 'Tanks',
      search: 'Search tanks',
      searchPlaceholder: 'Search tank, batch, variety...',
      none: 'No tanks match this search.',
      noTanks: 'No tanks yet. Owners add them on the Cellars map.',
      markClean: (tank: string) => `Mark ${tank} as cleaned`,
      newOrders: (count: number) => (count === 1 ? 'New work order for 1 tank' : `New work orders for ${count} tanks`),
      edit: (tank: string) => `Edit ${tank}`,
      open: (tank: string) => `Open ${tank}`,
    },
    allFull: 'Every tank is full.',
    /** A tank that needs cleaning (Emma 2026-12-29): recorded as cleaned now, or a Cleaning order for it. */
    cleaning: {
      needs: (tank: string) => `${tank} needs cleaning`,
      mark: 'Mark cleaned',
      order: 'Order cleaning',
      orderFor: (tank: string) => `Order cleaning for ${tank}`,
      /** The tank's Cleaning order, already made, opens instead of another. */
      open: (code: string) => `Open ${code}`,
      ordered: 'Cleaning ordered',
      startAnyway: 'Start a batch anyway',
      startWithout: 'Start without cleaning',
      reason: 'Reason for starting without cleaning',
      reasonShort: 'Reason',
      done: (tanks: string[]) => `${listOf(tanks)} recorded as cleaned.`,
      failed: 'The cleaning could not be recorded.',
    },
    columns: {
      tank: 'Tank',
      prefix: 'Prefix',
      status: 'Status',
      batch: 'Batch',
      volume: 'Volume (L)',
      volumeOf: (volume: string, capacity: string) => `${volume} / ${capacity}`,
      wine: 'Wine (L)',
      cellar: 'Cellar',
      section: 'Section',
      sanitation: 'Sanitation',
      lastSanitized: 'Last sanitation',
    },
    eyebrow: 'Tank',
    history: 'History',
    historyItem: (name: string) => `History of ${name}`,
    historyTitle: (name: string) => `${name} history`,
    historyEmpty: 'No batches or cleanings yet.',
    cleaned: 'Cleaned',
    cleanedBy: (when: string, who: string) => `${when} · ${who}`,
    stay: (from: string, to: string) => `${from} to ${to}`,
    stayNow: (from: string) => `Since ${from}`,
    batchTitle: (number: string, variety: string) => `${number} · ${variety}`,
    open: 'Open',
    openBatch: (number: string) => `Open ${number}`,
    configEyebrow: 'Cellar configuration',
    addTitle: 'Add tank',
    editTitle: 'Edit tank',
    cellar: 'Cellar',
    prefix: 'Prefix',
    prefixHint: 'Shown before the name: T- and 01 make T-01.',
    shownAs: (label: string) => `Shown on the map as ${label}.`,
    name: 'Name',
    description: 'Description',
    /** Where on the cellar map a new tank goes: one of its drawn sections. */
    section: 'Section',
    noSections: 'No sections yet; tanks go on the open floor.',
    capacity: 'Capacity (L)',
    type: 'Tank type',
    types: {
      standard: 'Standard',
      small: 'Small lot',
      'open-top': 'Open-top fermenter',
      egg: 'Egg',
      barrel: 'Barrel',
      'barrel-group': 'Barrel rack',
    },
    barrelCapacity: 'A standard barrel holds 225 L.',
    cleanliness: 'Sanitation state',
    cleanlinessOptions: { clean: 'Clean', 'needs-cleaning': 'Needs cleaning', stored: 'In storage', unknown: 'Unknown' },
    lastSanitized: 'Last sanitized',
    cardLabel: 'Card shows',
    cardLabels: { number: 'Batch number', designation: 'Batch designation' },
    save: 'Save tank',
    delete: 'Delete tank',
    /** A tank no wine has been in; its cleanings go with it. */
    confirmDelete: (name: string, cleanings: number) =>
      cleanings === 0
        ? `Delete ${name}? No wine has been in it.`
        : `Delete ${name} and its ${cleanings === 1 ? 'cleaning record' : `${cleanings} cleaning records`}? No wine has been in it.`,
    nameRequired: 'Enter a name for the tank.',
    nameTaken: 'Another tank already has that name.',
    capacityInvalid: 'Tank capacity must be greater than zero.',
    capacityBelowWine: (volume: string) => `Capacity cannot be lower than the current ${volume}.`,
    dateInvalid: 'Enter when the tank was last sanitized.',
    missing: 'The selected tank no longer exists.',
    updated: (name: string) => `${name} updated.`,
    added: (name: string) => `${name} added to the cellar map.`,
    copied: (name: string, source: string) => `${name} added as a copy of ${source}.`,
    deleted: (name: string) => `${name} deleted.`,
    /** A tank that held wine can be archived but not deleted, so its history keeps it. */
    remove: {
      archive: 'Archive tank',
      confirmArchive: (name: string) => `Archive ${name}? It leaves the map, lists, and choices until restored. Its history is kept.`,
      archived: (name: string) => `${name} archived. Restore it from the Tanks page.`,
      hasHistory: (name: string) => `Wine has been in ${name}, so it can be archived but not deleted.`,
      holding: (batch: string) => (batch ? `Empty it first: it holds ${batch}.` : 'Empty it first.'),
      openOrders: (codes: string[]) => `Finish or cancel ${listOf(codes)} first.`,
      restoreTitle: 'Restore tank',
      restore: 'Restore tank',
      restored: (name: string) => `${name} restored to the cellar map.`,
      /** The Tanks page's list of archived tanks, under the register. */
      list: {
        eyebrow: 'ARCHIVED',
        title: (count: number) => (count === 1 ? '1 archived tank' : `${count} archived tanks`),
        description: 'Off the map until restored. Their history is kept.',
        meta: (date: string, cellar?: string) => [`Archived ${date}`, cellar].filter(Boolean).join(' · '),
        restore: (name: string) => `Restore ${name}`,
      },
    },
    bulk: {
      open: 'Add several',
      title: 'Add tanks',
      first: 'First tank',
      firstHint: 'The rest count up from it, such as T01, T02, T03.',
      count: 'How many',
      preview: (count: number, first: string, last: string) =>
        count === 1 ? `Adds ${first}.` : `Adds ${count} tanks: ${first} to ${last}.`,
      /** `barrels` when the run is of barrels, which are named as such. */
      submit: (count: number, barrels: boolean) => {
        const things = barrels ? 'barrels' : 'tanks'
        return count === 1 ? `Add 1 ${barrels ? 'barrel' : 'tank'}` : count > 1 ? `Add ${count} ${things}` : `Add ${things}`
      },
      countInvalid: (max: number) => `Add between 1 and ${max} tanks at a time.`,
      firstInvalid: "End the first tank's name with a number, such as T01.",
      taken: (names: string) => `These tanks already exist: ${names}.`,
      added: (count: number, first: string, last: string, barrels: boolean) =>
        count === 1 ? `${first} added to the cellar map.` : `${count} ${barrels ? 'barrels' : 'tanks'} added: ${first} to ${last}.`,
      tidy: 'Choose Edit layout to move them into place.',
    },
  },

  links: {
    title: 'Links',
    name: 'Link name',
    url: 'Web address',
    placeholder: 'https://',
    add: 'Add link',
    remove: (name: string) => `Remove ${name}`,
    hint: 'Such as a lab report or calibration chart.',
    invalid: (name: string) => `Enter a web address starting with https:// for ${name}.`,
  },

  table: {
    columns: 'Columns',
    columnsOf: (table: string) => `Columns shown in ${table}`,
    filter: (column: string) => `Filter ${column}`,
    filterPlaceholder: 'Filter',
    /** A filter's button, by what it's set to (#13). */
    all: 'All',
    any: 'Any',
    chosen: (count: number) => `${count} chosen`,
    between: (from: string, to: string) => `${from} – ${to}`,
    atLeast: (from: string) => `≥ ${from}`,
    atMost: (to: string) => `≤ ${to}`,
    /** The value to tick for rows that have none. */
    none: 'None',
    from: 'From',
    to: 'To',
    clear: 'Clear',
    clearFilters: 'Clear filters',
    showing: (shown: number, total: number) => `Showing ${shown} of ${total}`,
    selectAll: 'Select every row shown',
    select: (row: string) => `Select ${row}`,
    selected: (count: number) => `${count} selected`,
    clearSelection: 'Clear selection',
    export: 'Export to Excel',
    exportSelected: (count: number) => `Export ${count} selected to Excel`,
    actions: 'Actions',
    noMatch: 'No rows match these filters.',
    ascending: '↑',
    descending: '↓',
  },

  exports: {
    button: 'Export to Excel',
    recall: 'Export recall to Excel',
    readings: 'Export readings to Excel',
    batchActivity: 'Batch activity exported to Excel.',
    register: 'Current register exported to Excel.',
    sheets: {
      activity: 'Activity',
      batches: 'Batches',
      lots: 'Treatment lots',
      workOrders: 'Work orders',
      tanks: 'Tanks',
      readings: 'Readings',
      traceability: 'Traceability',
      stock: 'Stock',
    },
  },

  /** The header's + menu: everything someone can start, the screen's likeliest first. */
  create: {
    label: 'Create',
    suggested: 'Suggested',
    forBatch: 'For a batch',
    forThisBatch: (batch: string) => `For ${batch}`,
    fresh: 'New',
    actions: {
      start: 'Start a batch',
      reading: 'Reading',
      treatment: 'Treatment',
      rack: 'Rack',
      'put-in': 'Put in a tank',
      split: 'Split',
      blend: 'Blend',
      volume: 'Change volume',
      finish: 'Finish',
      'work-order': 'Work order',
      'receive-stock': 'Receive stock',
      tank: 'Tank',
    },
    /** Asked when a batch action is started away from a batch's page. */
    chooseBatch: {
      title: 'Which batch?',
      search: 'Search batches',
      none: 'No active batch matches.',
      noBatches: 'No batch is active yet. Start one first.',
      notInTank: 'Not in a tank',
    },
  },

  map: {
    emptyMap: {
      noTanks: 'This cellar has no tanks yet.',
      ownerHint: 'Add each tank and barrel, or a numbered run of them at once.',
      memberHint: "An owner adds the cellar's tanks.",
      filtered: 'No tanks match this view.',
      filteredHint: 'Add a tank or change the current filters.',
    },
    /** Tanks drawn over each other: a note while the layout is edited, and a choice when a click lands on several. */
    overlap: {
      note: (pairs: string[]) => `Drawn over each other: ${pairs.join('; ')}. Move them apart.`,
      pair: (first: string, second: string) => `${first} and ${second}`,
      title: 'Which tank?',
      eyebrow: 'Tanks drawn over each other',
      label: 'Tanks here',
    },
    states: { active: 'Active', attention: 'Attention', ready: 'Ready', 'needs-cleaning': 'Needs cleaning' },
    /** The counts above the map, where the label alone doesn't say enough. */
    tiles: { review: 'Too warm or behind plan' },
    /** Over the map: the first tank needing review, its wine, and how far behind it is. */
    banner: {
      warm: (tank: string) => `${tank} is too warm.`,
      behind: (tank: string) => `${tank} is behind plan.`,
      densities: (actual: string, expected: string) => `${actual} recorded, plan ${expected}`,
      noDensity: 'review the latest density reading',
      more: (count: number) => `${count} more to review`,
    },
    vessel: (tank: string, state: string, behindPlan: boolean, checkDue = false) =>
      [tank, state, behindPlan && 'fermentation behind plan', checkDue && 'check due'].filter(Boolean).join(', '),
    moveVessel: (tank: string, across: number, down: number) =>
      `Move tank ${tank}. Position ${across} percent across and ${down} percent down.`,
    open: (tank: string) => `Open ${tank}`,
    move: (tank: string) => `Move ${tank}`,
    choose: (tank: string) => `Choose ${tank}`,
    behindPlan: 'Behind plan',
    full: (percent: number) => `${percent}% full`,
    barrelsFull: (percent: number, volume: string) => `${percent}% full · ${volume}`,
    empty: 'Empty',
    batchCaption: (variety: string, capacity: string, barrels: boolean) =>
      `${variety} · ${capacity} ${barrels ? 'barrels' : 'tank'}`,
    /** An empty tank's caption; its badge already says whether it's ready or needs cleaning. */
    emptyCaption: (capacity: string, barrels: boolean) => `${capacity} ${barrels ? 'barrels' : 'tank'}`,
    northMark: 'N',
    zoom: 'Map zoom',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomReset: 'Show the whole room',
    zoomLevel: (percent: number) => `${percent}%`,
    fullScreen: 'Full screen',
    leaveFullScreen: 'Leave full screen',
    sections: {
      newName: (number: number) => `Section ${number}`,
      name: 'Section name',
      nameRequired: 'Give every section a name.',
      move: (section: string) => `Move section ${section}`,
      resize: (section: string) => `Resize section ${section}`,
      /** The menu by a chosen section's name, while the layout is edited. */
      more: (section: string) => `More for ${section}`,
      toFront: 'Bring to front',
      toBack: 'Send to back',
      remove: 'Delete section',
      zoomTo: (section: string) => `Zoom to ${section}`,
    },
    /** The top bar's menu of things to add to the cellar; each item goes without "Add", which the menu says. */
    add: {
      label: 'Add',
      tank: 'Tank',
      several: 'Several tanks',
      section: 'Section',
      copy: (tank: string) => `Copy of ${tank}`,
      copies: (count: number) => `Copies of ${count} tanks`,
    },
    layout: {
      /** The tools over the chosen tanks, named for screen readers. */
      one: (tank: string) => `Selected ${tank}`,
      many: (count: number) => `${count} tanks selected`,
      /** The − and + over a chosen tank on the map, named on hover and to screen readers. */
      size: 'Size',
      smaller: 'Smaller',
      larger: 'Larger',
      /** The menu over several chosen tanks. */
      arrange: 'Arrange',
      sameSize: 'Same size',
      row: 'Line up in a row',
      column: 'Line up in a column',
      spaceEvenly: 'Space evenly',
      spaceNeedsThree: 'Select three or more tanks to space them evenly.',
      editTank: 'Edit tank',
      copy: 'Copy',
      delete: 'Delete',
      copied: (tank: string) => `${tank} copied.`,
      copiedMany: (count: number) => `${count} tanks copied.`,
      pasted: (names: string[]) => `${listOf(names)} added as copies.`,
      /** By Cancel while the layout is edited, with their keys on hover. */
      undo: 'Undo',
      undoHint: 'Undo (Ctrl or ⌘ Z)',
      redo: 'Redo',
      redoHint: 'Redo (Ctrl or ⌘ Shift Z)',
      paste: 'Paste',
      pasteHint: (tank: string) => `Paste a copy of ${tank} (Ctrl or ⌘ V)`,
      pasteHintMany: (count: number) => `Paste copies of ${count} tanks (Ctrl or ⌘ V)`,
      pasteNothing: 'Copy a tank to paste it here.',
      /** Asking before the chosen tanks come off the map; Undo or Cancel brings them back until the layout is saved. */
      removing: {
        title: (count: number, tank: string) => (count === 1 ? `Delete ${tank}` : `Delete ${count} tanks`),
        /** In the notice: tanks that can't be deleted yet. */
        holding: (tank: string, batch: string) => `${tank} holds ${batch || 'wine'} and can't be deleted until empty.`,
        ordered: (tank: string, codes: string[]) => `${tank} has ${listOf(codes)} open and can't be deleted until ${codes.length === 1 ? "it's" : "they're"} done.`,
        /** Says how many go when some of those chosen stay. */
        confirm: (count: number, all: boolean) => (all ? 'Delete' : count === 1 ? 'Delete 1 tank' : `Delete ${count} tanks`),
      },
      snap: 'Snap',
      snapHint: 'Snap to tanks, sections, and walls.',
      tips: 'Tips',
      tipList: (unit: string) => [
        'Drag a tank, or use the arrow keys; Shift for bigger steps.',
        'Drag a box or Shift-click to choose several.',
        'Drag a section by its name.',
        '+ and − resize. Ctrl/⌘ C and V copy. Delete removes.',
        'Ctrl/⌘ Z undoes, Shift Z redoes. Cancel drops every change.',
        'Snap lines things up; hold Alt (Option) to place freely.',
        `Drag the room's far corner, or use the arrow keys, to resize; a grid square is one ${unit}.`,
        'Click the floor to deselect.',
      ],
    },
    room: {
      /** The handle on the room's far corner. */
      resize: (size: string) => `Resize the room, now ${size}`,
      sizeByDragging: 'Size the room by dragging its corner',
      /** Beside the corner of a room without a size, while the layout is edited. */
      dragToSize: 'Drag to size the room',
      /** By the map's zoom, while the layout is edited; it turns the north arrow too. */
      rotate: 'Rotate the room 90°',
      rotateNeedsSize: "Drag the room's far corner to give it a size first.",
      sides: { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' },
      northAt: (side: string) => `North is at the ${side.toLocaleLowerCase()} of the map`,
      size: (width: number, length: number, unit: string) => `${width} × ${length} ${unit}`,
      sizeRequired: 'Enter both the width and the length.',
      sizeRange: (min: number, max: number, unit: string) => `Enter a width and length from ${min} to ${max} ${unit}.`,
      outside: (names: string) => `${names} would end up outside the room. Move them first, or choose a larger size.`,
      cellarMissing: 'This cellar no longer exists.',
    },
    pick: 'Choose on map',
    pickNoneFree: 'No tank is free: each one holds wine or is chosen for another destination.',
    pickEyebrow: 'Cellar map',
    pickDestination: 'Choose the destination tank',
    pickTarget: 'Choose the target tank',
    pickNote: 'Choose a tank.',
    pickSeveral: 'Choose several on map',
    pickSeveralTitle: 'Choose the destination tanks',
    pickSeveralNote: 'Choose tanks or a section; they fill in order, each to capacity.',
    pickGroups: 'Whole sections',
    /** Choosing tanks on the map itself for work orders (#15). */
    choosing: {
      label: 'Chosen tanks',
      count: (count: number) => (count === 1 ? '1 tank chosen' : `${count} tanks chosen`),
      clear: 'Clear',
      /** A click on a section, which offers work orders for its tanks, or a chart of their wines. */
      section: (name: string) => `Tanks in ${name}`,
      sectionEyebrow: 'Section',
    },
    pickGroup: (section: string, count: number) => `All of ${section} (${count})`,
    useSeveral: (count: number) => (count === 1 ? 'Use this one' : `Use these ${count}`),
    cellar: 'Cellar',
    mapOf: (cellar: string) => `Map of ${cellar}`,
    noTanks: 'This cellar has no tanks yet.',
    use: (tank: string) => `Use ${tank}`,
    chooseFirst: 'Choose a tank',
  },

  /** Settings › Activity: every save to a shared winery. */
  activityLog: {
    title: 'Who changed what',
    description: 'Every save, newest first. Only owners see this.',
    person: 'Person',
    everyone: 'Everyone',
    records: 'Records',
    allRecords: 'All records',
    from: 'From',
    to: 'To',
    label: 'Saves',
    empty: 'No saves match these filters.',
    older: 'Show older saves',
    loading: 'Loading saves…',
    formerMember: 'A former member',
    meta: (who: string, when: string) => `${who} · ${when}`,
    more: (count: number) => `and ${count} more`,
    openBatch: (number: string) => `Open batch ${number}`,
    /** Each kind of record, one and many, for summaries such as "2 batches, 1 tank". */
    kinds: {
      cellars: ['cellar', 'cellars'],
      vessels: ['tank', 'tanks'],
      layout: ['map position', 'map positions'],
      'cellar-sections': ['cellar section', 'cellar sections'],
      categories: ['category', 'categories'],
      varieties: ['variety', 'varieties'],
      'analysis-definitions': ['measurement', 'measurements'],
      batches: ['batch', 'batches'],
      lineage: ['lineage link', 'lineage links'],
      'work-orders': ['work order', 'work orders'],
      'treatment-products': ['treatment product', 'treatment products'],
      'inventory-lots': ['lot', 'lots'],
      'inventory-movements': ['stock movement', 'stock movements'],
      'treatment-applications': ['treatment', 'treatments'],
      'plan-templates': ['plan template', 'plan templates'],
      'fermentation-plans': ['fermentation plan', 'fermentation plans'],
      settings: ['winery setting', 'winery settings'],
      'quality-grades': ['quality grade', 'quality grades'],
      'sanitation-records': ['cleaning record', 'cleaning records'],
      'list-items': ['list option', 'list options'],
    } as Record<string, [string, string]>,
  },

  activity: {
    /** The name of a batch, tank, or lot in an activity entry, as a button that opens it. */
    openBatch: (number: string) => `Open batch ${number}`,
    openTank: (name: string) => `History of tank ${name}`,
    openLot: (lotNumber: string) => `Open lot ${lotNumber}`,
  },

  targets: {
    title: 'Target temperature',
    label: 'Target (°C)',
    hint: 'Shown on the chart. A plan sets its own.',
    clear: 'Clear target',
    save: 'Save target',
    /** The target under the chart, as a button that opens the dialog. */
    change: (current: string) => `Change the target temperature, now ${current}`,
    add: 'Set a target temperature',
    none: 'Set',
    invalid: (min: number, max: number) => `Enter a target from ${min} to ${max} °C, or leave it empty for none.`,
    unchanged: 'That is already the target.',
    noneToClear: 'There is no target to clear. Enter one, or choose Cancel.',
    batchMissing: 'This batch no longer exists.',
    setTitle: 'Target temperature set',
    clearedTitle: 'Target temperature cleared',
    setDetail: (from: number | null, to: number) => (from === null ? `${to.toFixed(1)} °C.` : `${from.toFixed(1)} °C → ${to.toFixed(1)} °C.`),
    clearedDetail: (from: number) => `Was ${from.toFixed(1)} °C.`,
    saved: (value: number) => `Target set to ${value.toFixed(1)} °C.`,
    cleared: 'Target cleared.',
  },

  readings: {
    recorded: (count: number) => (count === 1 ? 'Reading recorded.' : `${count} readings recorded.`),
    behind: 'Reading recorded. Behind plan.',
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
    count: (count: number) => (count === 1 ? '1 reading' : `${count} readings`),
    correct: 'Correct',
    correctItem: (date: string) => `Correct the reading from ${date}`,
    correcting: (date: string, value: string) => `Correcting the reading from ${date}, recorded as ${value}.`,
    correctedValue: (unit: string) => (unit ? `Corrected value (${unit})` : 'Corrected value'),
    saveCorrection: 'Save correction',
    correctionColumn: 'Correction',
    valueInvalid: 'Enter the corrected value.',
    valueUnchanged: 'That is the value already recorded.',
    readingMissing: 'This reading no longer exists.',
    correctedTitle: (name: string) => `${name} corrected`,
    correctedDetail: (from: number, to: number, unit: string, reason: string) =>
      `Changed from ${from} to ${to}${unit ? ` ${unit}` : ''}: ${reason}`,
    corrected: (name: string) => `${name} reading corrected.`,
    wasValue: (value: string, original: string) => `${value} (corrected from ${original})`,
    /** Recording readings: one measurement, or a reading set's at once (#8). */
    title: 'Record readings',
    sets: 'Reading sets',
    one: 'One measurement',
    noneEntered: 'Enter at least one reading.',
    saveOne: 'Save reading',
    saveSeveral: 'Save readings',
    /** Adds another measurement to those chosen, such as a lab value the set doesn't have. */
    addMeasurement: 'Add a measurement',
    chooseMeasurement: 'Choose a measurement',
    /** A field's value on a timeline entry: a filtered move's (#16), or a reading field an older version recorded (#8). */
    fieldValue: (label: string, value: string) => `${label}: ${value}`,
  },

  stock: {
    eyebrow: 'Treatment inventory',
    receiveTitle: 'Receive supplier lot',
    receive: 'Receive lot',
    product: 'Product',
    noProducts: 'Add a treatment product in Settings before receiving stock.',
    lotNumber: 'Supplier lot number',
    lotNumberHint: 'Optional. Without one, the lot goes by the day it was received.',
    /** A lot received without a number, in a sentence ("from lot received Dec 23, 2026") and on its own. */
    receivedOn: (date: string) => `received ${date}`,
    unnumbered: (date: string) => `No lot number · received ${date}`,
    /** In the lot list, beside the day it was received. */
    noNumber: 'No lot number',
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
    lotNumberTaken: 'That supplier lot number already exists.',
    quantityPositive: 'Received quantity must be greater than zero.',
    lowStockInvalid: 'Enter a low-stock level of zero or more.',
    priceInvalid: 'Enter a price of zero or more, or leave it empty.',
    dateInvalid: 'Enter valid dates.',
    lotMissing: 'This lot no longer exists.',
    received: (product: string, lot: string) => (lot ? `${product} lot ${lot} received.` : `${product} received.`),
    saved: (lot: string) => `Lot ${lot} saved.`,
    count: 'Count stock',
    counted: (unit: string) => `Counted amount (${unit})`,
    saveCount: 'Save count',
    writeOff: 'Write off',
    writeOffAmount: (unit: string) => `Amount (${unit})`,
    close: 'Close lot',
    closeLeft: (amount: string, unit: string) => `The ${amount} ${unit} left will be written off.`,
    closeEmpty: 'Empty. Closing it takes it off lists and alerts.',
    reopen: 'Reopen lot',
    countInvalid: 'Enter the amount counted, zero or more.',
    countUnchanged: 'That matches the stock already recorded.',
    writeOffInvalid: (most: string, unit: string) => `Enter an amount above zero and no more than ${most} ${unit}.`,
    lotClosed: 'This lot is closed. Reopen it first.',
    lotOpen: 'This lot is already open.',
    countSaved: (lot: string) => `Stock count for lot ${lot} saved.`,
    wroteOff: (amount: string, unit: string, lot: string) => `${amount} ${unit} of lot ${lot} written off.`,
    closed: (lot: string) => `Lot ${lot} closed.`,
    reopened: (lot: string) => `Lot ${lot} reopened.`,
    closedOn: (date: string) => `Closed ${date}`,
    closedLabel: 'Closed',
    status: { closed: 'Closed', empty: 'Empty', expired: 'Expired', low: 'Low stock', 'in-stock': 'In stock' },
    lots: {
      eyebrow: 'PRODUCT LOTS',
      title: 'Inventory and traceability',
      label: 'Product lots',
      none: 'No lots received yet.',
      open: (lot: string) => `View batches affected by lot ${lot}`,
    },
    columns: {
      product: 'Product',
      type: 'Type',
      producer: 'Producer',
      lot: 'Lot',
      stock: 'Stock',
      stockOf: (current: string, starting: string, unit: string) => `${current} ${unit} / ${starting} ${unit}`,
      unit: 'Unit',
      received: 'Received',
      closed: 'Closed',
      expires: 'Expires',
      price: 'Price per unit',
      batches: 'Batches',
      status: 'Status',
    },
    movements: { receipt: 'Received', application: 'Applied', adjustment: 'Count corrected', disposal: 'Written off' },
    note: 'Note',
    movementsSummary: 'Every change to stock',
  },

  treatments: {
    applied: 'Treatment applied.',
    pack: 'Pack',
    procedure: 'Procedure',
    documents: 'Product documents',
    dosage: 'Dosage',
    dosageOf: (ingredient: string) => `Dosage of ${ingredient}`,
    unit: 'Dosage unit',
    /** The working for a dose of an ingredient: "1 L of Sulfur solution adds 150 g of SO2." */
    adds: (amount: string, product: string, grams: string, ingredient: string) =>
      `${amount} of ${product} adds ${grams} of ${ingredient}.`,
  },

  plans: {
    complete: 'Fermentation plan complete.',
    applyHint: 'Apply a plan to follow its stages.',
    followHint: 'Density readings move it on; each stage makes its work orders.',
    templates: 'Plan templates',
    empty: 'No plan templates yet.',
    /** `{place}` is where in Settings plan templates are made. */
    noTemplate: (place: string) => `Create a plan template in ${place} first.`,
    hiddenName: (name: string) => `${name} · hidden`,
    /** `endsAt` and `tolerance` come with their unit: "-5 °Oe", "≈ 1.4 °Bx". */
    summary: (stages: number, endsAt: string, tolerance: string) =>
      `${stages === 1 ? '1 stage' : `${stages} stages`} · ends at ${endsAt} · behind after ${tolerance}`,
    stage: (name: string, startsAt: string | null, temperatureC: number | null, additions: string) =>
      [startsAt === null ? name : `${name} ≤ ${startsAt}`, temperatureC === null ? '' : `${temperatureC} °C`, additions]
        .filter(Boolean)
        .join(' · '),
    stages: (stages: string[]) => stages.join('  →  '),
    removeAddition: 'Remove addition',
  },
}
