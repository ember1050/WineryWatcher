import {
  expectedCurve,
  expectedDensityAt,
  fermentationDay,
  stageWorkOrders,
} from '../domain/fermentation'
import { defaultSettings } from '../domain/domain'
import type {
  AnalysisDefinition,
  AnalysisSnapshot,
  Batch,
  BatchLineage,
  CategoryDefinition,
  Cellar,
  CellarLayoutPosition,
  CellarSection,
  FermentationPlan,
  FermentationPlanTemplate,
  FieldDefinition,
  InventoryMovement,
  InventoryLot,
  ListItem,
  Observation,
  OptionList,
  QualityGradeDefinition,
  WorkOrderTemplate,
  SanitationRecord,
  TreatmentApplication,
  TreatmentProduct,
  VarietyDefinition,
  Vessel,
  WinerySettings,
  WorkOrder,
} from '../domain/types'

// Fixture times are written as of FIXTURE_NOW and shifted by the same amount
// so the newest demo activity always lands just before the page loaded.
const FIXTURE_NOW = Date.parse('2026-10-28T14:00:00-07:00')
const demoOffsetMs =
  Math.round((Date.now() - FIXTURE_NOW) / 60_000) * 60_000

export function demoTime(iso: string) {
  return new Date(Date.parse(iso) + demoOffsetMs).toISOString()
}

export const initialCellars: Cellar[] = [
  {
    id: 'cellar-north',
    name: 'North Hall',
    description: 'Primary fermentation and small-lot cellar',
    widthM: 26,
    lengthM: 12,
    north: 'top',
  },
  {
    id: 'cellar-barrels',
    name: 'Barrel room',
    description: 'Barrels between wines',
    widthM: 12,
    lengthM: 6,
    north: 'top',
  },
]

export const initialCategories: CategoryDefinition[] = [
  { id: 'category-white', name: 'White', abbreviation: 'WH', active: true },
  { id: 'category-red', name: 'Red', abbreviation: 'RD', active: true },
  { id: 'category-rose', name: 'Rose', abbreviation: 'RS', active: true },
  {
    id: 'category-sparkling',
    name: 'Sparkling',
    abbreviation: 'SP',
    active: true,
  },
]

export const initialVarieties: VarietyDefinition[] = [
  {
    id: 'variety-chardonnay',
    name: 'Chardonnay',
    categoryId: 'category-white',
    abbreviation: 'CH',
    active: true,
  },
  {
    id: 'variety-pinot-noir',
    name: 'Pinot Noir',
    categoryId: 'category-red',
    abbreviation: 'PN',
    active: true,
  },
  {
    id: 'variety-riesling',
    name: 'Riesling',
    categoryId: 'category-white',
    abbreviation: 'RI',
    active: true,
  },
  {
    id: 'variety-sauvignon-blanc',
    name: 'Sauvignon Blanc',
    categoryId: 'category-white',
    abbreviation: 'SB',
    active: true,
  },
  {
    id: 'variety-pinot-gris',
    name: 'Pinot Gris',
    categoryId: 'category-white',
    abbreviation: 'PG',
    active: true,
  },
  {
    id: 'variety-gamay',
    name: 'Gamay',
    categoryId: 'category-red',
    abbreviation: 'GA',
    active: true,
  },
  {
    id: 'variety-cabernet-franc',
    name: 'Cabernet Franc',
    categoryId: 'category-red',
    abbreviation: 'CF',
    active: true,
  },
]

/**
 * The work-order fields a winery starts with, which the provided templates ask for (#15).
 * Orders already have Minutes worked, and printed ones end with Notes, so neither is a field here.
 */
export const initialWorkOrderFields: FieldDefinition[] = [
  { id: 'field-pump-over', target: 'work-order', label: 'Pump over', type: 'step', active: true },
  { id: 'field-pumping-time', target: 'work-order', label: 'Pumping time', type: 'number', unit: 'min', decimals: 0, active: true },
  { id: 'field-rinse', target: 'work-order', label: 'Rinse', type: 'step', active: true },
  { id: 'field-clean-caustic', target: 'work-order', label: 'Clean with caustic', type: 'step', active: true },
  { id: 'field-rinse-again', target: 'work-order', label: 'Rinse again', type: 'step', active: true },
  { id: 'field-sanitize', target: 'work-order', label: 'Sanitize', type: 'step', active: true },
  { id: 'field-drain', target: 'work-order', label: 'Drain', type: 'step', active: true },
  { id: 'field-sanitizer', target: 'work-order', label: 'Sanitizer', type: 'choice', source: 'list:list-sanitizer', multiple: false, active: true },
]

/** What a filtration records besides the wine lost (#16): its grade and the filter sheets, each picked from a list, and how many. */
export const initialFiltrationFields: FieldDefinition[] = [
  { id: 'field-filtration-grade', target: 'filtration', label: 'Filtration grade', type: 'choice', source: 'list:list-filtration-grade', multiple: false, active: true },
  { id: 'field-filter-sheets', target: 'filtration', label: 'Filter sheets', type: 'choice', source: 'list:list-filter-sheets', multiple: false, active: true },
  { id: 'field-sheet-count', target: 'filtration', label: 'Number of sheets', type: 'number', decimals: 0, active: true },
]

/** The Sanitizer field's options, and a filtration's grades and sheets: owners' own lists, as Settings › Forms makes them. */
export const initialOptionLists: OptionList[] = [
  { id: 'list-sanitizer', name: 'Sanitizer' },
  { id: 'list-filtration-grade', name: 'Filtration grades' },
  { id: 'list-filter-sheets', name: 'Filter sheets' },
]

export const initialListItems: ListItem[] = [
  { id: 'sanitizer-citric-acid', listId: 'list-sanitizer', name: 'Citric acid', active: true },
  { id: 'sanitizer-peracetic-acid', listId: 'list-sanitizer', name: 'Peracetic acid', active: true },
  { id: 'sanitizer-ozone', listId: 'list-sanitizer', name: 'Ozone', active: true },
  { id: 'grade-coarse', listId: 'list-filtration-grade', name: 'Coarse', active: true },
  { id: 'grade-clarifying', listId: 'list-filtration-grade', name: 'Clarifying', active: true },
  { id: 'grade-fine', listId: 'list-filtration-grade', name: 'Fine', active: true },
  { id: 'grade-sterile', listId: 'list-filtration-grade', name: 'Sterile', active: true },
  // Sheets by what they're made of; a winery adds the ones it buys, by name.
  { id: 'sheets-cellulose', listId: 'list-filter-sheets', name: 'Cellulose', active: true },
  { id: 'sheets-kieselguhr', listId: 'list-filter-sheets', name: 'Cellulose with kieselguhr', active: true },
  { id: 'sheets-carbon', listId: 'list-filter-sheets', name: 'Activated carbon', active: true },
]

/** A new winery's settings: the defaults, with the fields and lists above. */
export const initialSettings: WinerySettings = {
  ...defaultSettings,
  id: 'winery',
  fields: [...initialWorkOrderFields, ...initialFiltrationFields],
  lists: initialOptionLists,
}

export const initialWorkOrderTemplates: WorkOrderTemplate[] = [
  {
    id: 'template-pump-over',
    name: 'Pump over',
    type: 'General',
    estimatedMinutes: 20,
    description: 'Pump juice from the bottom over the cap until it is fully wetted.',
    items: [
      { fieldId: 'field-pump-over', required: true },
      { fieldId: 'field-pumping-time', required: false },
    ],
    active: true,
  },
  {
    id: 'template-analysis-panel',
    name: 'Analysis panel',
    type: 'Analysis',
    estimatedMinutes: 15,
    description: 'Take a sample and record pH, tartaric acid, free and total SO2, and alcohol.',
    readingSetId: 'reading-lab-panel',
    active: true,
  },
  {
    // The check a fermenting wine is due each day, ready made (Emma 2026-12-30, 1A).
    id: 'template-fermentation-check',
    name: 'Fermentation check',
    type: 'Analysis',
    estimatedMinutes: 10,
    description: 'Take a sample from each wine and record its density and temperature.',
    readingSetId: 'reading-fermentation-check',
    active: true,
  },
  {
    // Its products are planned for each wine an order from it is for (1A).
    id: 'template-add-nutrients',
    name: 'Add nutrients',
    type: 'Treatment',
    estimatedMinutes: 15,
    description: 'Dissolve the nutrient in a little of the wine, then stir it in.',
    products: [{ productId: 'product-fermaid-o', dosage: 25, dosageUnit: 'g/hL' }],
    active: true,
  },
  {
    id: 'template-clean-tank',
    name: 'Clean and sanitize tank',
    type: 'Cleaning',
    estimatedMinutes: 45,
    description: 'Rinse, clean with caustic, rinse, sanitize with citric acid, and drain.',
    items: [
      { fieldId: 'field-rinse', required: true },
      { fieldId: 'field-clean-caustic', required: true },
      { fieldId: 'field-rinse-again', required: true },
      { fieldId: 'field-sanitize', required: true },
      { fieldId: 'field-drain', required: true },
      { fieldId: 'field-sanitizer', required: false },
    ],
    active: true,
  },
  {
    // Its plan is a rack with Filtered ticked, which asks for the filtration fields above and the wine lost.
    id: 'template-filtration',
    name: 'Filtration',
    type: 'Filtration',
    estimatedMinutes: 60,
    description: 'Filter the wine into a clean tank. Record the filtration grade, the sheets used, and the wine lost.',
    active: true,
  },
  {
    // A rack through a filter: each order made from it gets a Filtration step (#15).
    id: 'template-rack-and-filter',
    name: 'Rack and filter',
    type: 'Racking',
    estimatedMinutes: 90,
    description: 'Rack the wine through the filter into a clean tank.',
    stepTemplateIds: ['template-filtration'],
    active: true,
  },
]

export const initialQualityGrades: QualityGradeDefinition[] = [
  { id: 'grade-estate', name: 'Estate', active: true },
  { id: 'grade-reserve', name: 'Reserve', active: true },
  { id: 'grade-single-vineyard', name: 'Single vineyard', active: true },
  { id: 'grade-cellar-selection', name: 'Cellar selection', active: true },
]

export const varietyOptions = initialVarieties.map((variety) => variety.name)

export const initialAnalysisDefinitions: AnalysisDefinition[] = [
  {
    id: 'density',
    name: 'Density',
    abbreviation: 'Density',
    unit: 'SG',
    group: 'measurement',
    decimals: 3,
    defaultValue: 1.018,
    hidden: false,
  },
  {
    id: 'temperature',
    name: 'Temperature',
    abbreviation: 'Temp',
    unit: '°C',
    group: 'measurement',
    decimals: 1,
    defaultValue: 18.4,
    hidden: false,
  },
  {
    id: 'ph',
    name: 'pH',
    abbreviation: 'pH',
    unit: 'pH',
    group: 'analysis',
    decimals: 2,
    defaultValue: 3.42,
    hidden: false,
  },
  {
    id: 'free-so2',
    name: 'Free SO2',
    abbreviation: 'Free SO2',
    unit: 'mg/L',
    group: 'analysis',
    decimals: 0,
    defaultValue: 28,
    hidden: false,
  },
  {
    id: 'total-so2',
    name: 'Total SO2',
    abbreviation: 'Total SO2',
    unit: 'mg/L',
    group: 'analysis',
    decimals: 0,
    defaultValue: 62,
    hidden: false,
  },
  {
    id: 'alcohol',
    name: 'Alcohol',
    abbreviation: 'Alcohol',
    unit: '%',
    group: 'analysis',
    decimals: 1,
    defaultValue: 12.8,
    hidden: false,
  },
  {
    id: 'ta',
    name: 'Tartaric acid',
    abbreviation: 'TA',
    unit: 'g/L',
    group: 'analysis',
    decimals: 2,
    defaultValue: 6.4,
    hidden: false,
  },
]

/**
 * Rack R1 in the barrel room, empty between wines: three sulfured lately and
 * one due again, three in holding water with one due a top-up, and one
 * rinsed and ready.
 */
const rack: Array<{ care: Array<[kind: NonNullable<SanitationRecord['kind']>, at: string, note: string]>; rinsedAt: string }> = [
  { rinsedAt: '2026-10-17T10:00:00-07:00', care: [['sulfured', '2026-10-19T10:30:00-07:00', '2.5 g of sulfur']] },
  { rinsedAt: '2026-10-17T10:10:00-07:00', care: [['sulfured', '2026-10-19T10:40:00-07:00', '2.5 g of sulfur']] },
  { rinsedAt: '2026-10-17T10:20:00-07:00', care: [['sulfured', '2026-10-19T10:50:00-07:00', '2.5 g of sulfur']] },
  { rinsedAt: '2026-09-22T09:00:00-07:00', care: [['sulfured', '2026-09-24T09:30:00-07:00', '2.5 g of sulfur']] },
  {
    rinsedAt: '2026-09-26T10:00:00-07:00',
    care: [
      ['holding-water', '2026-09-28T10:00:00-07:00', '180 g citric acid and 160 g metabisulfite'],
      ['topped-up', '2026-10-22T11:00:00-07:00', '8 L of water'],
    ],
  },
  { rinsedAt: '2026-10-02T10:00:00-07:00', care: [['holding-water', '2026-10-04T10:00:00-07:00', '180 g citric acid and 160 g metabisulfite']] },
  { rinsedAt: '2026-10-16T10:00:00-07:00', care: [['holding-water', '2026-10-18T10:00:00-07:00', '180 g citric acid and 160 g metabisulfite']] },
  { rinsedAt: '2026-10-27T15:00:00-07:00', care: [] },
]
const sampleTeam = ['Avery Stone', 'Luca Moretti', 'Maya Chen']

export const initialBarrels: Vessel[] = rack.map(({ care, rinsedAt }, index) => {
  // Sulfur and holding water sanitize a barrel; a top-up only adds water.
  const sanitized = care.filter(([kind]) => kind !== 'topped-up').at(-1)?.[1] ?? rinsedAt
  return {
    id: `v-r1-${index + 1}`,
    cellarId: 'cellar-barrels',
    name: `R1 ${index + 1}`,
    description: '',
    tankType: 'barrel',
    capacityL: 225,
    cleanliness: care.length > 0 ? 'stored' : 'clean',
    lastSanitizedAt: demoTime(sanitized),
  }
})

export const initialVessels: Vessel[] = [
  {
    id: 'v-a01',
    cellarId: 'cellar-north',
    name: 'A01',
    description: 'North fermentation tank 1',
    tankType: 'standard',
    capacityL: 12000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-08T09:20:00-07:00'),
    batchId: 'batch-riesling',
  },
  {
    id: 'v-a02',
    cellarId: 'cellar-north',
    name: 'A02',
    description: 'North fermentation tank 2',
    tankType: 'standard',
    capacityL: 8000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-11T13:10:00-07:00'),
    batchId: 'batch-chardonnay',
  },
  {
    id: 'v-a03',
    cellarId: 'cellar-north',
    name: 'A03',
    description: 'North fermentation tank 3',
    tankType: 'open-top',
    capacityL: 5000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-13T07:45:00-07:00'),
    batchId: 'batch-pinot-alert',
  },
  {
    id: 'v-a04',
    cellarId: 'cellar-north',
    name: 'A04',
    description: 'North fermentation tank 4',
    tankType: 'standard',
    capacityL: 5000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-27T15:30:00-07:00'),
  },
  {
    id: 'v-b01',
    cellarId: 'cellar-north',
    name: 'B01',
    description: 'South finishing tank 1',
    tankType: 'standard',
    capacityL: 10000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-09T11:00:00-07:00'),
    batchId: 'batch-sauvignon',
  },
  {
    id: 'v-b02',
    cellarId: 'cellar-north',
    name: 'B02',
    description: 'South finishing tank 2',
    tankType: 'standard',
    capacityL: 7500,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-12T14:30:00-07:00'),
    batchId: 'batch-pinot-gris',
  },
  {
    id: 'v-b03',
    cellarId: 'cellar-north',
    name: 'B03',
    description: 'South finishing tank 3',
    tankType: 'standard',
    capacityL: 7500,
    cleanliness: 'needs-cleaning',
    lastSanitizedAt: demoTime('2026-09-22T10:15:00-07:00'),
  },
  {
    id: 'v-b04',
    cellarId: 'cellar-north',
    name: 'B04',
    description: 'South finishing tank 4',
    tankType: 'standard',
    capacityL: 5000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-28T08:12:00-07:00'),
  },
  {
    id: 'v-c01',
    cellarId: 'cellar-north',
    name: 'C01',
    description: 'Small lot tank 1',
    tankType: 'small',
    capacityL: 3000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-14T16:40:00-07:00'),
    batchId: 'batch-gamay',
  },
  {
    id: 'v-c02',
    cellarId: 'cellar-north',
    name: 'C02',
    description: 'Small lot tank 2',
    tankType: 'small',
    capacityL: 3000,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-15T08:30:00-07:00'),
    batchId: 'batch-cab-franc',
  },
  {
    id: 'v-c03',
    cellarId: 'cellar-north',
    name: 'C03',
    description: 'Small lot tank 3',
    tankType: 'small',
    capacityL: 2500,
    cleanliness: 'needs-cleaning',
    lastSanitizedAt: demoTime('2026-09-18T12:10:00-07:00'),
  },
  {
    id: 'v-c04',
    cellarId: 'cellar-north',
    name: 'C04',
    description: 'Concrete egg',
    tankType: 'egg',
    capacityL: 2500,
    cleanliness: 'clean',
    lastSanitizedAt: demoTime('2026-10-26T09:05:00-07:00'),
  },
  ...initialBarrels,
]


/** Each sample tank's last cleaning, by the sample team, and the rack's rinses and care. */
export const initialSanitationRecords: SanitationRecord[] = [
  ...initialVessels
    .filter((vessel) => vessel.cellarId !== 'cellar-barrels')
    .map((vessel, index) => ({
      id: `cleaning-${vessel.id}`,
      vesselId: vessel.id,
      at: vessel.lastSanitizedAt,
      by: sampleTeam[index % 3],
    })),
  ...rack.flatMap(({ care, rinsedAt }, index) => {
    const vesselId = `v-r1-${index + 1}`
    const by = sampleTeam[index % 3]
    return [
      ...care.map(([kind, at, note]) => ({ id: `care-${vesselId}-${kind}`, vesselId, at: demoTime(at), by, kind, note })),
      { id: `cleaning-${vesselId}`, vesselId, at: demoTime(rinsedAt), by },
    ]
  }),
]

/** The sample cellar's floor plan: its rows, small lot bay, and forklift aisle. */
export const initialCellarSections: CellarSection[] = [
  { id: 'section-north', cellarId: 'cellar-north', name: 'North processing row', xPercent: 3, yPercent: 5, widthPercent: 61, heightPercent: 36, layer: 1 },
  { id: 'section-aisle', cellarId: 'cellar-north', name: 'Main forklift aisle', xPercent: 3, yPercent: 42.5, widthPercent: 61, heightPercent: 6, layer: 2 },
  { id: 'section-south', cellarId: 'cellar-north', name: 'South processing row', xPercent: 3, yPercent: 54, widthPercent: 61, heightPercent: 39, layer: 3 },
  { id: 'section-small-lots', cellarId: 'cellar-north', name: 'Small lot bay', xPercent: 68, yPercent: 5, widthPercent: 29, heightPercent: 86, layer: 4 },
  { id: 'section-r1', cellarId: 'cellar-barrels', name: 'R1', xPercent: 6, yPercent: 25, widthPercent: 88, heightPercent: 50, layer: 1 },
]

export const initialCellarLayout: Record<string, CellarLayoutPosition> = {
  'v-a01': { xPercent: 14, yPercent: 21 },
  'v-a02': { xPercent: 28, yPercent: 21 },
  'v-a03': { xPercent: 42, yPercent: 21 },
  'v-a04': { xPercent: 56, yPercent: 21 },
  'v-b01': { xPercent: 14, yPercent: 70 },
  'v-b02': { xPercent: 28, yPercent: 70 },
  'v-b03': { xPercent: 42, yPercent: 70 },
  'v-b04': { xPercent: 56, yPercent: 70 },
  'v-c01': { xPercent: 73, yPercent: 22 },
  'v-c02': { xPercent: 87, yPercent: 22 },
  'v-c03': { xPercent: 73, yPercent: 65 },
  'v-c04': { xPercent: 87, yPercent: 65 },
  ...Object.fromEntries(initialBarrels.map((barrel, index) => [barrel.id, { xPercent: 15 + index * 10, yPercent: 50 }])),
}

export const initialLineage: BatchLineage[] = []

const readingActor = 'Maya Chen'

function snapshotsFrom(observations: Observation[]): AnalysisSnapshot[] {
  return initialAnalysisDefinitions
    .filter((definition) => definition.id !== 'temperature' && !definition.hidden)
    .map((definition) => {
      const latest = observations.find(
        (observation) => observation.metricId === definition.id,
      )
      return {
        id: definition.id,
        label: definition.name,
        abbreviation: definition.abbreviation,
        value: latest?.value ?? null,
        unit: definition.unit,
        observedAt: latest?.observedAt ?? null,
      }
    })
}

/**
 * Evenly spaced density and temperature readings from firstAt to lastAt,
 * plus a lab panel (pH and SO2) at labAt, newest first like recorded data.
 */
function withReadings(
  batchId: string,
  options: {
    firstAt: string
    lastAt: string
    density: number[]
    temperature: number[]
    ph: number
    freeSo2: number
    labAt?: string
    finalDensity?: number
  },
): Pick<Batch, 'analyses' | 'observations'> {
  const first = Date.parse(options.firstAt)
  const last = Date.parse(options.lastAt)
  const count = options.density.length
  const step = count > 1 ? (last - first) / (count - 1) : 0
  const observations: Observation[] = []
  const add = (
    metricId: string,
    value: number,
    observedAt: string,
    suffix: string,
  ) =>
    observations.push({
      id: `${batchId}-${metricId}-${suffix}`,
      metricId,
      value,
      observedAt,
      actor: readingActor,
    })
  options.density.forEach((density, index) => {
    const observedAt = new Date(
      Math.round((first + step * index) / 60_000) * 60_000,
    ).toISOString()
    add('density', density, observedAt, String(index + 1))
    const temperature = options.temperature[index]
    if (temperature !== undefined) {
      add('temperature', temperature, observedAt, String(index + 1))
    }
  })
  const labAt = options.labAt ?? options.lastAt
  if (options.finalDensity !== undefined) {
    add('density', options.finalDensity, labAt, 'final')
  }
  add('ph', options.ph, labAt, 'lab')
  add('free-so2', options.freeSo2, labAt, 'lab')
  add('total-so2', options.freeSo2 + 34, labAt, 'lab')
  observations.sort(
    (left, right) => Date.parse(right.observedAt) - Date.parse(left.observedAt),
  )
  return { analyses: snapshotsFrom(observations), observations }
}

export const initialPlanTemplates: FermentationPlanTemplate[] = [
  {
    id: 'template-white-cool',
    name: 'White · cool fermentation',
    description:
      'Example plan for aromatic whites. Adjust densities, temperatures, and additions to your own winemaking.',
    endDensity: 0.995,
    toleranceSg: 0.006,
    active: true,
    stages: [
      {
        id: 'white-inoculation',
        name: 'Inoculation',
        startsAtDensity: null,
        expectedDays: 2,
        targetTemperatureC: 16,
        additions: [{ productId: 'product-go-ferm', dosage: 30 }],
        instructions: 'Inoculate and record density twice daily.',
      },
      {
        id: 'white-active',
        name: 'Active fermentation',
        startsAtDensity: 1.07,
        expectedDays: 8,
        targetTemperatureC: 14,
        additions: [{ productId: 'product-fermaid-o', dosage: 25 }],
        instructions: 'Add nutrient at about one-third sugar depletion.',
      },
      {
        id: 'white-finish',
        name: 'Finish',
        startsAtDensity: 1.02,
        expectedDays: 6,
        targetTemperatureC: 16,
        additions: [],
        instructions: 'Let the temperature rise to finish dry.',
      },
    ],
  },
  {
    id: 'template-red-warm',
    name: 'Red · warm fermentation',
    description:
      'Example plan for reds fermented on skins. Adjust densities, temperatures, and additions to your own winemaking.',
    endDensity: 0.996,
    toleranceSg: 0.006,
    active: true,
    stages: [
      {
        id: 'red-inoculation',
        name: 'Inoculation',
        startsAtDensity: null,
        expectedDays: 2,
        targetTemperatureC: 22,
        additions: [{ productId: 'product-go-ferm', dosage: 30 }],
        instructions: 'Punch down twice daily.',
      },
      {
        id: 'red-peak',
        name: 'Peak fermentation',
        startsAtDensity: 1.08,
        expectedDays: 5,
        targetTemperatureC: 24,
        additions: [{ productId: 'product-fermaid-o', dosage: 25 }],
        instructions: 'Punch down three times daily.',
      },
      {
        id: 'red-dry-down',
        name: 'Dry down',
        startsAtDensity: 1.02,
        expectedDays: 4,
        targetTemperatureC: 22,
        additions: [],
        instructions: 'Taste daily and plan pressing.',
      },
    ],
  },
]

// The demo Pinot Noir runs on the red plan: its peak stage created a
// nutrient work order that is now overdue, and its latest reading is behind.
const redTemplate = initialPlanTemplates[1]
const pinotReadings = withReadings('batch-pinot-alert', {
  firstAt: demoTime('2026-10-23T15:45:00-07:00'),
  lastAt: demoTime('2026-10-28T13:12:00-07:00'),
  density: [1.102, 1.096, 1.088, 1.079, 1.07, 1.063, 1.058, 1.054],
  temperature: [21.2, 22.1, 23.4, 24.8, 26.2, 27.1, 27.8, 28.2],
  ph: 3.51,
  freeSo2: 12,
})
const pinotDensity = pinotReadings.observations
  .filter((observation) => observation.metricId === 'density')
  .reverse()
const pinotPlanStart = pinotDensity[0].observedAt
const pinotPeakAt = pinotDensity.find(
  (observation) =>
    observation.value <= (redTemplate.stages[1].startsAtDensity ?? 0),
)!.observedAt
const pinotLatest = pinotDensity[pinotDensity.length - 1]
const pinotLatestAt = Date.parse(pinotLatest.observedAt)
const pinotExpected = expectedDensityAt(
  expectedCurve({
    startedAt: pinotPlanStart,
    startDensity: pinotDensity[0].value,
    endDensity: redTemplate.endDensity,
    stages: redTemplate.stages,
  }),
  pinotLatestAt,
)!

export const initialBatches: Batch[] = [
  {
    id: 'batch-riesling',
    number: '2026-RI-014',
    category: 'White',
    variety: 'Riesling',
    designation: 'West slope · Lot 14',
    productionYear: 2026,
    qualityGrade: 'Estate',
    startingSugarBrix: 22.1,
    initialVolumeL: 8800,
    currentVolumeL: 8450,
    lossVolumeL: 350,
    vesselId: 'v-a01',
    status: 'active',
    startedAt: demoTime('2026-10-18T08:35:00-07:00'),
    updatedAt: demoTime('2026-10-28T09:20:00-07:00'),
    currentTemperatureC: 14.8,
    targetTemperatureC: 15,
    ...withReadings('batch-riesling', {
      firstAt: demoTime('2026-10-18T10:35:00-07:00'),
      lastAt: demoTime('2026-10-28T09:15:00-07:00'),
      density: [1.082, 1.071, 1.058, 1.046, 1.035, 1.027, 1.022, 1.018],
      temperature: [18.2, 17.6, 16.8, 16.1, 15.7, 15.2, 14.9, 14.8],
      ph: 3.12,
      freeSo2: 24,
    }),
    events: [
      {
        id: 'evt-ri-1',
        kind: 'analysis',
        title: 'Density recorded',
        detail: 'Density measured at 1.018 SG.',
        occurredAt: demoTime('2026-10-28T09:15:00-07:00'),
        actor: 'Maya Chen',
      },
      {
        id: 'evt-ri-2',
        kind: 'treatment',
        title: 'Nutrient addition',
        detail: 'Fermaid O, lot FO-26-188 · 2.1 kg added.',
        occurredAt: demoTime('2026-10-26T14:20:00-07:00'),
        actor: 'Emma Pinnell',
      },
      {
        id: 'evt-ri-3',
        kind: 'operation',
        title: 'Batch started',
        detail: '8,800 L started in tank A01.',
        occurredAt: demoTime('2026-10-18T08:35:00-07:00'),
        actor: 'Emma Pinnell',
      },
    ],
  },
  {
    id: 'batch-chardonnay',
    number: '2026-CH-011',
    category: 'White',
    variety: 'Chardonnay',
    designation: 'Willow block',
    productionYear: 2026,
    qualityGrade: 'Reserve',
    startingSugarBrix: 23.4,
    initialVolumeL: 6500,
    currentVolumeL: 6200,
    lossVolumeL: 300,
    vesselId: 'v-a02',
    status: 'active',
    startedAt: demoTime('2026-10-20T10:15:00-07:00'),
    updatedAt: demoTime('2026-10-28T10:05:00-07:00'),
    currentTemperatureC: 16.2,
    targetTemperatureC: 16,
    ...withReadings('batch-chardonnay', {
      firstAt: demoTime('2026-10-20T12:15:00-07:00'),
      lastAt: demoTime('2026-10-28T10:05:00-07:00'),
      density: [1.091, 1.083, 1.072, 1.06, 1.05, 1.043, 1.037, 1.032],
      temperature: [19.4, 18.6, 18.1, 17.4, 16.9, 16.6, 16.3, 16.2],
      ph: 3.28,
      freeSo2: 19,
    }),
    events: [
      {
        id: 'evt-ch-1',
        kind: 'analysis',
        title: 'Morning analysis entered',
        detail: 'Density 1.032 SG · pH 3.28.',
        occurredAt: demoTime('2026-10-28T10:05:00-07:00'),
        actor: 'Maya Chen',
      },
      {
        id: 'evt-ch-2',
        kind: 'operation',
        title: 'Batch started',
        detail: '6,500 L started in tank A02.',
        occurredAt: demoTime('2026-10-20T10:15:00-07:00'),
        actor: 'Luca Moretti',
      },
    ],
  },
  {
    id: 'batch-pinot-alert',
    number: '2026-PN-006',
    category: 'Red',
    variety: 'Pinot Noir',
    designation: 'Upper terrace',
    productionYear: 2026,
    qualityGrade: 'Single vineyard',
    startingSugarBrix: 24.2,
    initialVolumeL: 4800,
    currentVolumeL: 4700,
    lossVolumeL: 100,
    vesselId: 'v-a03',
    status: 'active',
    startedAt: demoTime('2026-10-23T13:45:00-07:00'),
    updatedAt: demoTime('2026-10-28T13:12:00-07:00'),
    currentTemperatureC: 28.2,
    targetTemperatureC: 24,
    ...pinotReadings,
    events: [
      {
        id: 'evt-pn-1',
        kind: 'alert',
        title: 'Temperature above range',
        detail: '28.2°C measured against a 24.0°C target.',
        occurredAt: demoTime('2026-10-28T13:12:00-07:00'),
        actor: 'WineryWatcher',
      },
      {
        id: 'evt-pn-plan-behind',
        kind: 'alert',
        title: 'Fermentation behind plan',
        detail: `${pinotLatest.value.toFixed(3)} SG on fermentation day ${fermentationDay(
          pinotPlanStart,
          pinotLatestAt,
        )}; the plan expects ${pinotExpected.toFixed(3)} SG.`,
        occurredAt: pinotLatest.observedAt,
        actor: 'WineryWatcher',
      },
      {
        id: 'evt-pn-plan-peak',
        kind: 'operation',
        title: 'Plan stage reached: Peak fermentation',
        detail:
          '1.079 SG reached the 1.080 SG threshold · target 24 °C · 2 work orders created.',
        occurredAt: pinotPeakAt,
        actor: 'Emma Pinnell',
      },
      {
        id: 'evt-pn-2',
        kind: 'treatment',
        title: 'Yeast nutrient added',
        detail: 'Go-Ferm Protect, lot GFP-9842 · 1.8 kg added.',
        occurredAt: demoTime('2026-10-24T08:40:00-07:00'),
        actor: 'Emma Pinnell',
      },
      {
        id: 'evt-pn-plan-start',
        kind: 'operation',
        title: 'Fermentation plan started',
        detail:
          'Red · warm fermentation from 1.102 SG · stage Inoculation · 2 work orders created.',
        occurredAt: pinotPlanStart,
        actor: 'Emma Pinnell',
      },
      {
        id: 'evt-pn-3',
        kind: 'operation',
        title: 'Batch started',
        detail: '4,800 L started in tank A03.',
        occurredAt: demoTime('2026-10-23T13:45:00-07:00'),
        actor: 'Luca Moretti',
      },
    ],
  },
  {
    id: 'batch-sauvignon',
    number: '2026-SB-008',
    category: 'White',
    variety: 'Sauvignon Blanc',
    designation: 'Creek block',
    productionYear: 2026,
    qualityGrade: 'Estate',
    startingSugarBrix: 21.8,
    initialVolumeL: 9300,
    currentVolumeL: 9100,
    lossVolumeL: 200,
    vesselId: 'v-b01',
    status: 'active',
    startedAt: demoTime('2026-10-16T11:05:00-07:00'),
    updatedAt: demoTime('2026-10-28T08:25:00-07:00'),
    currentTemperatureC: 13.9,
    targetTemperatureC: 14,
    ...withReadings('batch-sauvignon', {
      firstAt: demoTime('2026-10-16T13:05:00-07:00'),
      lastAt: demoTime('2026-10-28T08:25:00-07:00'),
      density: [1.075, 1.06, 1.045, 1.032, 1.021, 1.014, 1.009, 1.006],
      temperature: [16.1, 15.6, 15.1, 14.7, 14.3, 14.1, 13.9, 13.9],
      ph: 3.18,
      freeSo2: 31,
    }),
    events: [
      {
        id: 'evt-sb-1',
        kind: 'analysis',
        title: 'Fermentation nearly dry',
        detail: 'Density recorded at 1.006 SG.',
        occurredAt: demoTime('2026-10-28T08:25:00-07:00'),
        actor: 'Maya Chen',
      },
      {
        id: 'evt-sb-2',
        kind: 'operation',
        title: 'Batch started',
        detail: '9,300 L started in tank B01.',
        occurredAt: demoTime('2026-10-16T11:05:00-07:00'),
        actor: 'Emma Pinnell',
      },
    ],
  },
  {
    id: 'batch-pinot-gris',
    number: '2026-PG-010',
    category: 'White',
    variety: 'Pinot Gris',
    designation: 'Lower orchard',
    productionYear: 2026,
    qualityGrade: 'Estate',
    startingSugarBrix: 22.6,
    initialVolumeL: 7100,
    currentVolumeL: 6920,
    lossVolumeL: 180,
    vesselId: 'v-b02',
    status: 'active',
    startedAt: demoTime('2026-10-19T09:20:00-07:00'),
    updatedAt: demoTime('2026-10-28T07:40:00-07:00'),
    currentTemperatureC: 15.4,
    targetTemperatureC: 15,
    ...withReadings('batch-pinot-gris', {
      firstAt: demoTime('2026-10-19T11:20:00-07:00'),
      lastAt: demoTime('2026-10-28T07:40:00-07:00'),
      density: [1.086, 1.076, 1.064, 1.052, 1.043, 1.035, 1.029, 1.024],
      temperature: [18.5, 18.1, 17.2, 16.6, 16.1, 15.8, 15.6, 15.4],
      ph: 3.24,
      freeSo2: 22,
    }),
    events: [
      {
        id: 'evt-pg-1',
        kind: 'analysis',
        title: 'Density recorded',
        detail: 'Density measured at 1.024 SG.',
        occurredAt: demoTime('2026-10-28T07:40:00-07:00'),
        actor: 'Maya Chen',
      },
      {
        id: 'evt-pg-2',
        kind: 'operation',
        title: 'Batch started',
        detail: '7,100 L started in tank B02.',
        occurredAt: demoTime('2026-10-19T09:20:00-07:00'),
        actor: 'Luca Moretti',
      },
    ],
  },
  {
    id: 'batch-gamay',
    number: '2026-GA-003',
    category: 'Red',
    variety: 'Gamay',
    designation: 'Carbonic trial',
    productionYear: 2026,
    qualityGrade: 'Cellar selection',
    startingSugarBrix: 23.1,
    initialVolumeL: 2750,
    currentVolumeL: 2680,
    lossVolumeL: 70,
    vesselId: 'v-c01',
    status: 'active',
    startedAt: demoTime('2026-10-25T14:10:00-07:00'),
    updatedAt: demoTime('2026-10-28T11:10:00-07:00'),
    currentTemperatureC: 22.6,
    targetTemperatureC: 22,
    ...withReadings('batch-gamay', {
      firstAt: demoTime('2026-10-25T16:10:00-07:00'),
      lastAt: demoTime('2026-10-28T11:10:00-07:00'),
      density: [1.098, 1.094, 1.09, 1.086, 1.082, 1.079, 1.075, 1.072],
      temperature: [18.5, 19.3, 20.1, 20.8, 21.4, 21.9, 22.2, 22.6],
      ph: 3.44,
      freeSo2: 9,
    }),
    events: [
      {
        id: 'evt-ga-1',
        kind: 'analysis',
        title: 'Density recorded',
        detail: 'Density measured at 1.072 SG.',
        occurredAt: demoTime('2026-10-28T11:10:00-07:00'),
        actor: 'Maya Chen',
      },
      {
        id: 'evt-ga-2',
        kind: 'operation',
        title: 'Batch started',
        detail: '2,750 L started in tank C01.',
        occurredAt: demoTime('2026-10-25T14:10:00-07:00'),
        actor: 'Emma Pinnell',
      },
    ],
  },
  {
    id: 'batch-cab-franc',
    number: '2026-CF-004',
    category: 'Red',
    variety: 'Cabernet Franc',
    designation: 'Library block',
    productionYear: 2026,
    qualityGrade: 'Reserve',
    startingSugarBrix: 24.5,
    initialVolumeL: 2800,
    currentVolumeL: 2740,
    lossVolumeL: 60,
    vesselId: 'v-c02',
    status: 'active',
    startedAt: demoTime('2026-10-24T09:30:00-07:00'),
    updatedAt: demoTime('2026-10-28T12:20:00-07:00'),
    currentTemperatureC: 25.1,
    targetTemperatureC: 24,
    ...withReadings('batch-cab-franc', {
      firstAt: demoTime('2026-10-24T11:30:00-07:00'),
      lastAt: demoTime('2026-10-28T12:20:00-07:00'),
      density: [1.104, 1.098, 1.091, 1.084, 1.077, 1.071, 1.067, 1.063],
      temperature: [20.2, 21.1, 22, 22.8, 23.6, 24.2, 24.8, 25.1],
      ph: 3.58,
      freeSo2: 11,
    }),
    events: [
      {
        id: 'evt-cf-1',
        kind: 'analysis',
        title: 'Analysis recorded',
        detail: 'Density 1.063 SG · pH 3.58.',
        occurredAt: demoTime('2026-10-28T12:20:00-07:00'),
        actor: 'Maya Chen',
      },
      {
        id: 'evt-cf-2',
        kind: 'operation',
        title: 'Batch started',
        detail: '2,800 L started in tank C02.',
        occurredAt: demoTime('2026-10-24T09:30:00-07:00'),
        actor: 'Emma Pinnell',
      },
    ],
  },
  {
    id: 'batch-finished',
    number: '2025-PN-018',
    category: 'Red',
    variety: 'Pinot Noir',
    designation: 'Estate reserve',
    productionYear: 2025,
    qualityGrade: 'Reserve',
    startingSugarBrix: 24,
    initialVolumeL: 5200,
    currentVolumeL: 4820,
    lossVolumeL: 380,
    vesselId: null,
    status: 'finished',
    startedAt: demoTime('2025-10-04T09:10:00-07:00'),
    updatedAt: demoTime('2026-08-18T15:45:00-07:00'),
    currentTemperatureC: null,
    targetTemperatureC: null,
    ...withReadings('batch-finished', {
      firstAt: demoTime('2025-10-04T11:10:00-07:00'),
      lastAt: demoTime('2025-10-25T09:00:00-07:00'),
      density: [1.101, 1.08, 1.052, 1.025, 1.008, 0.998, 0.995, 0.994],
      temperature: [22, 24, 27, 28, 26, 23, 20, 18],
      ph: 3.62,
      freeSo2: 28,
      labAt: demoTime('2026-08-18T15:30:00-07:00'),
      finalDensity: 0.994,
    }),
    // Bottled from A03, before this year's Pinot Noir went in.
    finish: {
      at: demoTime('2026-08-18T15:45:00-07:00'),
      vesselId: 'v-a03',
      outputs: [
        { kind: 'bottles', sizeL: 0.75, count: 6200 },
        { kind: 'kegs', sizeL: 20, count: 8 },
      ],
      lot: 'L25-PN-018',
      lossL: 10,
    },
    events: [
      {
        id: 'evt-finished-1',
        kind: 'operation',
        title: 'Batch finished',
        detail: 'Batch closed with 4,820 L: 6,200 × 750 mL bottles, 8 × 20 L kegs; 10 L lost. Bottling lot L25-PN-018.',
        occurredAt: demoTime('2026-08-18T15:45:00-07:00'),
        actor: 'Emma Pinnell',
      },
    ],
  },
]

// Statuses are stored as open; due today and overdue are derived from the
// schedule. The Pinot Noir plan's orders are appended at the end of the file.
const baseWorkOrders: WorkOrder[] = [
  {
    id: 'wo-1',
    code: 'WO-2026-081',
    type: 'Analysis',
    name: 'Morning fermentation panel',
    target: '2026-RI-014 · Tank A01',
    assignee: 'Maya Chen',
    assigneeInitials: 'MC',
    scheduledAt: demoTime('2026-10-28T08:00:00-07:00'),
    status: 'open',
    createdBy: 'Emma Pinnell',
  },
  {
    id: 'wo-3',
    code: 'WO-2026-083',
    type: 'Cleaning',
    name: 'Clean and sanitize tank',
    target: 'Tank B03',
    assignee: 'Avery Stone',
    assigneeInitials: 'AS',
    scheduledAt: demoTime('2026-10-29T09:00:00-07:00'),
    status: 'open',
    createdBy: 'Emma Pinnell',
  },
  {
    id: 'wo-4',
    code: 'WO-2026-079',
    type: 'Racking',
    name: 'Rack finished Sauvignon Blanc',
    target: '2026-SB-008 · B01 to C04',
    assignee: 'Luca Moretti',
    assigneeInitials: 'LM',
    scheduledAt: demoTime('2026-10-27T13:00:00-07:00'),
    status: 'blocked',
    createdBy: 'Emma Pinnell',
  },
  {
    id: 'wo-5',
    code: 'WO-2026-078',
    type: 'Analysis',
    name: 'Free SO2 check',
    target: '2026-CH-011 · Tank A02',
    assignee: 'Maya Chen',
    assigneeInitials: 'MC',
    scheduledAt: demoTime('2026-10-27T10:00:00-07:00'),
    status: 'done',
    createdBy: 'Emma Pinnell',
  },
]

export const initialInventoryLots: InventoryLot[] = [
  {
    id: 'lot-1',
    productId: 'product-fermaid-o',
    product: 'Fermaid O',
    producer: 'Lallemand',
    lotNumber: 'FO-26-188',
    currentQuantity: 18.4,
    startingQuantity: 25,
    unit: 'kg',
    lowStockAt: 5,
    receivedAt: demoTime('2026-09-01T09:00:00-07:00'),
    expiresAt: demoTime('2028-04-30T00:00:00-07:00'),
  },
  {
    id: 'lot-2',
    productId: 'product-go-ferm',
    product: 'Go-Ferm Protect',
    producer: 'Lallemand',
    lotNumber: 'GFP-9842',
    currentQuantity: 3.2,
    startingQuantity: 20,
    unit: 'kg',
    lowStockAt: 5,
    receivedAt: demoTime('2026-08-18T09:00:00-07:00'),
    expiresAt: demoTime('2027-09-15T00:00:00-07:00'),
  },
  {
    id: 'lot-3',
    productId: 'product-bentonite',
    product: 'Bentonite Plus',
    producer: 'Enartis',
    lotNumber: 'BP-77401',
    currentQuantity: 41,
    startingQuantity: 50,
    unit: 'kg',
    lowStockAt: 10,
    receivedAt: demoTime('2026-09-12T09:00:00-07:00'),
    expiresAt: demoTime('2029-01-10T00:00:00-08:00'),
  },
  {
    id: 'lot-4',
    productId: 'product-kmeta',
    product: 'Potassium metabisulfite',
    producer: 'AEB',
    lotNumber: 'KM-22614',
    currentQuantity: 8.7,
    startingQuantity: 10,
    unit: 'kg',
    lowStockAt: 2,
    receivedAt: demoTime('2026-07-28T09:00:00-07:00'),
    expiresAt: demoTime('2027-02-20T00:00:00-08:00'),
  },
]

export const initialTreatmentProducts: TreatmentProduct[] = [
  {
    id: 'product-fermaid-o',
    name: 'Fermaid O',
    type: 'Yeast nutrient',
    producer: 'Lallemand',
    standardDosage: 25,
    dosageUnit: 'g/hL',
    inventoryUnit: 'kg',
    active: true,
  },
  {
    id: 'product-go-ferm',
    name: 'Go-Ferm Protect',
    type: 'Yeast rehydration nutrient',
    producer: 'Lallemand',
    standardDosage: 30,
    dosageUnit: 'g/hL',
    inventoryUnit: 'kg',
    active: true,
  },
  {
    id: 'product-bentonite',
    name: 'Bentonite Plus',
    type: 'Fining agent',
    producer: 'Enartis',
    standardDosage: 45,
    dosageUnit: 'g/hL',
    inventoryUnit: 'kg',
    active: true,
  },
  {
    id: 'product-kmeta',
    name: 'Potassium metabisulfite',
    type: 'Sulfur addition',
    producer: 'AEB',
    standardDosage: 8,
    dosageUnit: 'g/hL',
    inventoryUnit: 'kg',
    active: true,
  },
]

export const initialTreatmentApplications: TreatmentApplication[] = [
  {
    id: 'application-ri-fermaid',
    batchId: 'batch-riesling',
    lotId: 'lot-1',
    dosage: 24.85,
    dosageUnit: 'g/hL',
    quantity: 2.1,
    unit: 'kg',
    appliedAt: demoTime('2026-10-26T14:20:00-07:00'),
    actor: 'Emma Pinnell',
    comment: 'Fermentation nutrient addition',
  },
  {
    id: 'application-pn-goferm',
    batchId: 'batch-pinot-alert',
    lotId: 'lot-2',
    dosage: 38.3,
    dosageUnit: 'g/hL',
    quantity: 1.8,
    unit: 'kg',
    appliedAt: demoTime('2026-10-24T08:40:00-07:00'),
    actor: 'Emma Pinnell',
    comment: 'Yeast nutrient addition',
  },
]

export const initialInventoryMovements: InventoryMovement[] = [
  ...initialInventoryLots.map((lot) => ({
    id: `movement-receipt-${lot.id}`,
    lotId: lot.id,
    kind: 'receipt' as const,
    quantity: lot.startingQuantity,
    occurredAt: lot.receivedAt,
    actor: 'Emma Pinnell',
    comment: 'Initial inventory receipt',
  })),
  ...initialTreatmentApplications.map((application) => ({
    id: `movement-${application.id}`,
    lotId: application.lotId,
    kind: 'application' as const,
    quantity: -application.quantity,
    occurredAt: application.appliedAt,
    actor: application.actor,
    batchId: application.batchId,
    comment: application.comment,
  })),
]

const pinotBatch = initialBatches.find(
  (batch) => batch.id === 'batch-pinot-alert',
)!
const pinotVessel = initialVessels.find((vessel) => vessel.id === 'v-a03')
const pinotPlanId = 'plan-pn-006'
const pinotStageOrders = (stageIndex: number, scheduledAt: string, volumeL: number) =>
  stageWorkOrders({
    planId: pinotPlanId,
    assignee: 'Luca Moretti',
    stage: redTemplate.stages[stageIndex],
    batch: { ...pinotBatch, currentVolumeL: volumeL },
    vessel: pinotVessel,
    products: initialTreatmentProducts,
    lots: initialInventoryLots,
    workOrders: [],
    scheduledAt,
    actor: 'Emma Pinnell',
  })
const [inoculationTasks, inoculationNutrient] = pinotStageOrders(
  0,
  pinotPlanStart,
  pinotBatch.initialVolumeL,
)
const [peakTasks, peakNutrient] = pinotStageOrders(
  1,
  pinotPeakAt,
  pinotBatch.currentVolumeL,
)

export const initialWorkOrders: WorkOrder[] = [
  baseWorkOrders[0],
  { ...peakNutrient, id: 'wo-2', code: 'WO-2026-082' },
  ...baseWorkOrders.slice(1),
  { ...peakTasks, id: 'wo-pn-3', code: 'WO-2026-080', status: 'done' },
  { ...inoculationNutrient, id: 'wo-pn-2', code: 'WO-2026-075', status: 'done' },
  { ...inoculationTasks, id: 'wo-pn-1', code: 'WO-2026-074', status: 'done' },
]

export const initialFermentationPlans: FermentationPlan[] = [
  {
    id: pinotPlanId,
    batchId: pinotBatch.id,
    templateId: redTemplate.id,
    name: redTemplate.name,
    startedAt: pinotPlanStart,
    startDensity: pinotDensity[0].value,
    endDensity: redTemplate.endDensity,
    toleranceSg: redTemplate.toleranceSg,
    assignee: 'Luca Moretti',
    status: 'active',
    stages: redTemplate.stages.map((stage, index) => ({
      ...stage,
      additions: stage.additions.map((addition) => ({ ...addition })),
      reachedAt:
        index === 0 ? pinotPlanStart : index === 1 ? pinotPeakAt : null,
      workOrderIds:
        index === 0 ? ['wo-pn-1', 'wo-pn-2'] : index === 1 ? ['wo-pn-3', 'wo-2'] : [],
    })),
  },
]
