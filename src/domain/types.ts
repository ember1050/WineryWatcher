/** In storage: an empty barrel kept with sulfur or holding water, to drain and rinse before it's filled. */
export type Cleanliness = 'clean' | 'needs-cleaning' | 'stored' | 'unknown'
export type VesselState = 'active' | 'attention' | 'ready' | 'needs-cleaning'
export type BatchStatus = 'active' | 'finished'
export type MetricId = string
export const inventoryUnits = ['kg', 'g', 'L'] as const
export type InventoryUnit = (typeof inventoryUnits)[number]
/** By weight per volume of wine (g/hL, g/L, mg/L), or by volume for liquids (mL/hL, mL/L). */
export const dosageUnits = ['g/hL', 'g/L', 'mg/L', 'mL/hL', 'mL/L'] as const
export type DosageUnit = (typeof dosageUnits)[number]

/** A side of the cellar map, as seen on screen. */
export type MapSide = 'top' | 'right' | 'bottom' | 'left'

/** The unit for lengths, such as a room's size: meters or feet. */
export type LengthUnit = 'm' | 'ft'

/** How dates and times read: month first with a 12-hour clock, or day first with a 24-hour clock. */
export type DateStyle = 'month-first' | 'day-first'

export interface Cellar {
  id: string
  name: string
  description: string
  /**
   * The room's size in meters: width across the map, length down it. Both are
   * unset until an owner enters them; the map is then drawn to scale.
   */
  widthM?: number
  lengthM?: number
  /** The side of the map that faces north; the top when unset. */
  north?: MapSide
}

export interface Vessel {
  id: string
  cellarId: string
  name: string
  description: string
  /** A barrel is one cask, grouped with others by the section it stands in; a barrel rack is an older single record for a whole rack. */
  tankType: 'standard' | 'small' | 'open-top' | 'egg' | 'barrel' | 'barrel-group'
  capacityL: number
  cleanliness: Cleanliness
  lastSanitizedAt: string
  batchId?: string
  /** Shown before the number, such as T or Barrel. Spaces at its end are kept. */
  prefix?: string
  /** What its card shows of the batch inside. */
  cardLabel?: 'number' | 'designation'
  /** Documents about the tank, such as its calibration chart. */
  links?: WebLink[]
  /**
   * ISO time it was archived: put away for good or for part of a season.
   * Until restored it's off the map, lists, and choices, but kept for its history.
   */
  archivedAt?: string
}

/** What keeps an empty barrel sound: sulfur burned in it, or holding water filled or topped up. */
export type BarrelCare = 'sulfured' | 'holding-water' | 'topped-up'

/** One cleaning of a tank, or care of an empty barrel, kept as its history. */
export interface SanitationRecord {
  id: string
  vesselId: string
  /** ISO time it was done. */
  at: string
  /** Who recorded it. */
  by: string
  /** Barrel care; a cleaning when unset. */
  kind?: BarrelCare
  /** Such as how much sulfur was burned. */
  note?: string
}

/** A named area drawn on a cellar map, such as a row or bay. Tanks sit on top of sections. */
export interface CellarSection {
  id: string
  cellarId: string
  name: string
  /** Left edge, top edge, width, and height, in percent of the map. */
  xPercent: number
  yPercent: number
  widthPercent: number
  heightPercent: number
  /** Sections on higher layers are drawn over those on lower ones. */
  layer: number
}

export interface CellarLayoutPosition {
  xPercent: number
  yPercent: number
  scale?: number
  /**
   * Set when turning the room moved the tank clear of another drawn over it: where the turn itself put it
   * (`from`), where it was moved (`to`), and the room's north side then. While it stays there, the next turn
   * starts from `from`, so turning back leaves no extra space between tanks (Emma 2026-12-28).
   */
  spread?: { north: MapSide; from: { xPercent: number; yPercent: number }; to: { xPercent: number; yPercent: number } }
}

/** An item an owner can move up or down its list in Settings, as products and grape varieties. */
export interface Positioned {
  /** Its place in the list; items without one follow, in the order they were added. */
  position?: number
}

export interface CategoryDefinition extends Positioned {
  id: string
  name: string
  abbreviation: string
  active: boolean
}

/** Setup lists an owner can let cellar workers add to. */
export type WorkerAddable = 'treatmentProducts' | 'varieties' | 'analysisDefinitions' | 'listItems'

/** Winery-wide preferences, kept as one record. */
export interface WinerySettings {
  id: 'winery'
  /** {YYYY} or {YY} is the year and {NNN} the running number, one N per digit. */
  batchNumberFormat: string
  /** When off, new batch numbers are left for people to fill in. */
  autoBatchNumbers: boolean
  /** ISO 4217 code for prices, such as USD. */
  currency: string
  /** The unit room sizes are entered and shown in. Stored sizes are in meters either way. */
  lengthUnit: LengthUnit
  /** How dates and times read for everyone in the winery. */
  dateStyle: DateStyle
  /** Lists cellar workers may add to. Changing or removing items stays with owners; the database enforces both. */
  workerAdds: WorkerAddable[]
  /** Weeks before an empty barrel's sulfur is due to be burned again. */
  sulfurEveryWeeks: number
  /** Weeks before a barrel's holding water is due to be topped up. */
  topUpEveryWeeks: number
  /** Hours before a fermenting wine is due its next fermentation check (Gärkontrolle, Emma 2026-12-28). */
  checkEveryHours: number
  /** At or below this density, in SG, a wine without an active plan counts as fermented dry and needs no checks. */
  dryAtSg: number
  /** The winery's own forms, and its copies of provided ones under the same id. Older records lack it. */
  forms?: FormTemplate[]
  /** Provided forms an owner deleted, until restored. */
  removedForms?: string[]
  /** Fields owners add to the winery's forms. Older records lack it. */
  fields?: FieldDefinition[]
  /** What the winery calls the app's batch fields, where an owner renamed them. Older records lack it. */
  batchLabels?: Partial<Record<BatchBuiltIn, string>>
  /** What the winery calls the app's work-order fields, where an owner renamed them (#15). Older records lack it. */
  workOrderLabels?: Partial<Record<WorkOrderBuiltIn, string>>
  /** Owners' own lists of options, such as Growers; their options are list items. Older records lack it. */
  lists?: OptionList[]
}

/** What a custom field holds, chosen by the owner who adds it. A step is a work order's checklist item, ticked when done (#15). */
export type FieldType = 'text' | 'number' | 'choice' | 'date' | 'yes-no' | 'step'

/** The lists in Settings a choice field can take its options from, or an owner's own list ("list:" and its id). */
export type ChoiceSource = 'categories' | 'varieties' | 'grades' | 'cellars' | 'products' | `list:${string}`

/** The records a field is on. */
export type FieldTarget = 'batch' | 'filtration' | 'work-order'

/**
 * A field an owner adds to the winery's forms. Its id never changes, so values
 * stay its own when it's renamed; one with values is hidden, not deleted.
 */
export interface FieldDefinition {
  id: string
  target: FieldTarget
  label: string
  type: FieldType
  /** Text: several lines. */
  long?: boolean
  /** Number: its unit, and the decimals it's shown with. */
  unit?: string
  decimals?: number
  /** Choice: where its options come from, and whether several can be picked. */
  source?: ChoiceSource
  multiple?: boolean
  /** Off takes it off the forms; its values stay. */
  active: boolean
}

/** An owner's own list of options, such as Growers. */
export interface OptionList {
  id: string
  name: string
}

/** One option in an owner's list; cellar workers may add them if an owner allows. */
export interface ListItem extends Positioned {
  id: string
  listId: string
  name: string
  /** Off stops it being offered; values that name it stay. */
  active: boolean
}

/** What a form is for: a reading set records measurements together (#8); a batch form is what New batch asks for (#9). */
export type FormKind = 'reading' | 'batch'

/** One row of a reading set: a measurement, recorded as a reading (#8). */
export type FormItem = { metricId: MetricId }

/** Measurements recorded together, such as a lab panel. */
export interface ReadingSet {
  id: string
  kind: 'reading'
  name: string
  items: FormItem[]
}

/** The app's own batch fields. Category, variety, start, number, and volume are on every batch form. */
export type BatchBuiltIn = 'category' | 'variety' | 'started' | 'number' | 'volume' | 'grade' | 'sugar' | 'designation'

/** One row of a batch form: one of the app's fields or one of the winery's, which may have to be filled in. */
export type BatchFormItem = ({ builtIn: BatchBuiltIn } | { fieldId: string }) & { required?: boolean }

/** What New batch asks for, in order. */
export interface BatchForm {
  id: string
  kind: 'batch'
  name: string
  items: BatchFormItem[]
}

/**
 * A form a winery fills in. The app provides some; a winery keeps its own
 * copy of one only once an owner changes it.
 */
export type FormTemplate = ReadingSet | BatchForm

export interface QualityGradeDefinition extends Positioned {
  id: string
  name: string
  active: boolean
}

export interface VarietyDefinition extends Positioned {
  id: string
  name: string
  categoryId: string
  abbreviation: string
  active: boolean
}

export interface AnalysisDefinition {
  id: MetricId
  name: string
  abbreviation: string
  unit: string
  group: 'measurement' | 'analysis'
  decimals: number
  defaultValue: number | null
  hidden: boolean
  /** Readings outside these are flagged for checking, not refused. */
  min?: number | null
  max?: number | null
}

export interface AnalysisSnapshot {
  id: MetricId
  label: string
  abbreviation: string
  value: number | null
  unit: string
  observedAt: string | null
}

export interface Observation {
  id: string
  metricId: MetricId
  value: number
  observedAt: string
  actor: string
  /** Earlier values, oldest first, each with who changed it and why. */
  corrections?: ReadingCorrection[]
}

export interface ReadingCorrection {
  from: number
  actor: string
  at: string
  reason: string
}

export interface TimelineEvent {
  id: string
  kind: 'operation' | 'analysis' | 'treatment' | 'alert' | 'lineage'
  title: string
  detail: string
  occurredAt: string
  actor: string
  /** The batches, tanks, and lots the detail names, so it can link to them. Older entries lack it. */
  mentions?: EventMention[]
  /**
   * Values of the winery's fields kept with this entry, by field id: a filtered move's (#16), or
   * reading fields an older version recorded with readings (#8). Older entries lack it.
   */
  fields?: Record<string, FieldValue>
}

/** Something an activity entry names: a batch by number, a tank by name, or a lot by number. */
export interface EventMention {
  kind: 'batch' | 'tank' | 'lot'
  id: string
  /** The text in the entry's detail that names it. */
  label: string
}

export interface Batch {
  id: string
  number: string
  category: string
  variety: string
  designation: string
  productionYear: number
  qualityGrade: string
  /** Null when it wasn't measured. */
  startingSugarBrix: number | null
  initialVolumeL: number
  currentVolumeL: number
  lossVolumeL: number
  vesselId: string | null
  /** When the batch entered its current vessel; older records fall back to events. */
  vesselSince?: string
  /** Each vessel the batch has been in, oldest first. Older records lack it. */
  locations?: BatchLocation[]
  status: BatchStatus
  startedAt: string
  updatedAt: string
  currentTemperatureC: number | null
  targetTemperatureC: number | null
  /** Targets set by hand, oldest first, so the chart shows when each applied. Older records lack it. */
  targetChanges?: TargetChange[]
  analyses: AnalysisSnapshot[]
  observations: Observation[]
  events: TimelineEvent[]
  /** Documents about the wine, such as lab reports. */
  links?: WebLink[]
  /** Where its wine went when it was finished. Older records lack it. */
  finish?: BatchFinish
  /** Values of the winery's own fields, by field id. Older records lack it. */
  fields?: Record<string, FieldValue>
  /** On a wine in several tanks: it has no tank or wine of its own, and each tank holds one of its parts. */
  inParts?: true
  /** On a part of a wine in several tanks: the wine's id. */
  partOf?: string
}

/** A custom field's value: text, a number, yes or no, a date as YYYY-MM-DD, or the ids of chosen options. */
export type FieldValue = string | number | boolean | string[]

/** What a finished batch's wine went into. */
export type PackageKind = 'bottles' | 'kegs' | 'bag-in-box' | 'bulk' | 'other'

/** One part of a finished batch: containers of one size and how many, or a volume. */
export interface PackagedOutput {
  kind: PackageKind
  /** Bottles, kegs, and bag-in-box: each one's size in liters, and how many. */
  sizeL?: number
  count?: number
  /** Sold in bulk, or other: its volume in liters. */
  volumeL?: number
  /** Other: what became of it, such as distilled. */
  description?: string
}

/** Where a batch's wine went when it was finished, all at once; what wasn't packaged was lost. */
export interface BatchFinish {
  at: string
  /** The tank it was finished from, if it was in one. */
  vesselId: string | null
  outputs: PackagedOutput[]
  /** The bottling lot, as VinPilot's Bottling batch. */
  lot?: string
  /** What wasn't packaged, in liters. */
  lossL: number
}

/** A target temperature set by hand. A fermentation plan sets its own at each stage. */
export interface TargetChange {
  at: string
  /** Null when the target was cleared. */
  valueC: number | null
  /** The target it replaced. */
  fromC: number | null
}

export interface BatchLocation {
  vesselId: string
  from: string
  /** Empty while the batch is still there. */
  to?: string | null
}

export interface BatchLineage {
  id: string
  kind: 'split' | 'blend'
  sourceBatchId: string
  targetBatchId: string
  volumeL: number
  occurredAt: string
}

/** A job that repeats, kept so a new work order can start from it. Owners keep the list. */
export interface WorkOrderTemplate extends Positioned {
  id: string
  name: string
  type: WorkOrderType
  estimatedMinutes?: number
  /** Copied into each new order's description. */
  description: string
  /** Off stops a template being offered. Orders keep their own copy of it, so it can also be deleted. */
  active: boolean
  /** What the worker fills in, in order; copied into each new order (#15). Older records lack it. */
  items?: WorkOrderFieldItem[]
  /** A reading set to measure, recorded as readings when the order is finished (#15). */
  readingSetId?: string
  /** Templates whose orders are added as steps of each order made from it (#15). Older records lack it. */
  stepTemplateIds?: string[]
  /** For several tanks, one order with a row each, for general work or a cleaning (#15). Older records lack it. */
  severalTanks?: boolean
  /** A Treatment's products (Emma 2026-12-30, 1A): each wine an order from it is for gets them, at these doses. Older records lack it. */
  products?: TemplateProduct[]
}

/** A product a Treatment template adds, at its dose. */
export interface TemplateProduct {
  productId: string
  dosage: number
  dosageUnit: DosageUnit
}

/** The app's own work-order fields, which a winery can rename (#15). */
export type WorkOrderBuiltIn = 'type' | 'name' | 'target' | 'assignee' | 'scheduled' | 'estimate' | 'worked' | 'description'

/** One of the winery's work-order fields on a template or an order (#15). */
export interface WorkOrderFieldItem {
  fieldId: string
  /** A step must be ticked, any other field filled in, before the order can be finished. Steps are added required. */
  required: boolean
}

export type WorkOrderType =
  | 'General'
  | 'Analysis'
  | 'Cleaning'
  /** A rack with Filtered ticked, planned as such (#15). */
  | 'Filtration'
  | 'Treatment'
  | 'Racking'
  | 'Splitting'
  | 'Blending'
  | 'Volume change'

/** Shown status. "due" and "overdue" are derived from the schedule. */
export type WorkOrderStatus =
  | 'open'
  | 'due'
  | 'overdue'
  | 'blocked'
  | 'done'
  | 'cancelled'

/** One step in a work order's history. */
export interface WorkOrderHistoryEntry {
  at: string
  actor: string
  /** The status the order moved to, or "edited" when its details changed. */
  status: WorkOrderStatus | 'edited'
  comment?: string
}

export interface WorkOrder {
  id: string
  code: string
  type: WorkOrderType
  name: string
  target: string
  batchId?: string
  assignee: string
  assigneeInitials: string
  /** Set when the assignee is a member of a shared winery. */
  assigneeUserId?: string
  scheduledAt: string
  /** Stored state; only open, blocked, done, and cancelled are written. */
  status: WorkOrderStatus
  comment?: string
  createdBy?: string
  planId?: string
  /** The tank a cleaning order is for; finishing the order cleans it. */
  vesselId?: string
  estimatedMinutes?: number
  /** Time spent on the work, recorded by whoever did it. */
  workedMinutes?: number
  /** Why the order can't proceed; set while its status is blocked. */
  blockedReason?: string
  history?: WorkOrderHistoryEntry[]
  /** The operation the order plans; finalizing the order carries it out. */
  operation?: PlannedOperation
  /** Documents for the job, such as a procedure. */
  links?: WebLink[]
  /** One order over several wines, filled in as a table (#15). */
  round?: WorkOrderRound
  /** The fields to fill in, copied from its template when it was made (#15). */
  items?: WorkOrderFieldItem[]
  /** What's been filled in, by field id; a step is true once ticked. */
  fields?: Record<string, FieldValue>
  /** A reading set to measure when it's finished, recorded as readings (#15). */
  readingSetId?: string
  /** The order this is a step of (#15). A step has no steps of its own. */
  parentId?: string
  /** A treatment's additions, each a product for a wine, booked as it's done (Emma 2026-12-28). */
  additions?: AdditionLine[]
}

/**
 * One addition on a treatment order (Emma 2026-12-28): a product for a wine, from a lot, at a dose, with
 * its amount set when the order was planned.
 */
export interface AdditionLine {
  id: string
  batchId: string
  productId: string
  lotId: string
  dosage: number
  dosageUnit: DosageUnit
  /** What goes in, in the lot's unit: worked out from the wine's volume when planned, or typed. */
  quantity: number
  /** Left out: not to be added. */
  skipped?: true
  /** Added: when, by whom, and the treatment it recorded on the wine. */
  done?: { at: string; actor: string; applicationId: string }
}

/**
 * One work order over several wines (#15). An analysis round measures each
 * for the same things; a treatment round gives each the same dose of a
 * product. What's typed is kept on the order as it's typed, and booking
 * records it all at once, as at one time.
 */
export type WorkOrderRound =
  | {
      kind: 'analysis'
      /** The wines, in the order they're worked through. */
      batchIds: string[]
      /** What's measured, from the reading set it was made with. */
      metricIds: MetricId[]
      /** Typed so far, by batch and then measurement, in the winery's units. */
      values?: Record<string, Record<MetricId, string>>
      /** A comment for each wine as typed so far, by batch; booked with its readings. */
      comments?: Record<string, string>
      /** When it was booked; a reopened order isn't booked twice. */
      bookedAt?: string
    }
  | {
      /** A template's fields for each of several tanks (#15): general work or a cleaning, a row per tank. */
      kind: 'tanks'
      /** The tanks, in the order they're worked through. */
      vesselIds: string[]
      /** The wines in them when it was made, so each wine's page lists the order. */
      batchIds: string[]
      /** Tanks unticked, so left out. */
      skipped?: string[]
      /** Filled in so far, by tank and then field; a step is true once ticked. */
      values?: Record<string, Record<string, FieldValue>>
    }
  | {
      kind: 'treatment'
      batchIds: string[]
      productId: string
      dosage: number
      dosageUnit: DosageUnit
      /** Wines unticked, so left out when it's booked. */
      skipped?: string[]
      bookedAt?: string
    }

/** A batch operation saved for later, with the same input the direct action takes. */
export type PlannedOperation =
  | { kind: 'rack'; input: RackBatchInput }
  | { kind: 'split'; input: SplitBatchInput }
  | { kind: 'blend'; input: BlendBatchesInput }
  | { kind: 'volume'; input: VolumeChangeInput }
  | { kind: 'treatment'; input: TreatmentApplicationInput }

export interface PlannedAddition {
  productId: string
  dosage: number
  /** The dose's unit; older additions without one use the product's. */
  dosageUnit?: DosageUnit
}

export interface FermentationStageTemplate {
  id: string
  name: string
  /** The stage begins once a recorded density is at or below this value. Null means at plan start. */
  startsAtDensity: number | null
  /** Planned days to reach the next stage, or the end density for the last stage. */
  expectedDays: number
  targetTemperatureC: number | null
  additions: PlannedAddition[]
  instructions: string
}

export interface FermentationPlanTemplate {
  id: string
  name: string
  description: string
  endDensity: number
  /** How far (SG) a reading may lag the expected curve before it counts as behind plan. */
  toleranceSg: number
  stages: FermentationStageTemplate[]
  active: boolean
}

export interface FermentationStage extends FermentationStageTemplate {
  reachedAt: string | null
  /** True when the batch was already past this stage when the plan started. */
  passedAtStart?: boolean
  workOrderIds: string[]
}

export interface FermentationPlan {
  id: string
  batchId: string
  templateId: string | null
  name: string
  startedAt: string
  startDensity: number
  endDensity: number
  toleranceSg: number
  assignee: string
  assigneeUserId?: string
  stages: FermentationStage[]
  status: 'active' | 'completed' | 'cancelled'
  completedAt?: string
}

export interface TreatmentProduct extends Positioned {
  id: string
  name: string
  type: string
  producer: string
  standardDosage: number
  dosageUnit: DosageUnit
  inventoryUnit: InventoryUnit
  /** What the dose measures when it isn't the product itself, such as SO2 in a sulfite. */
  ingredient?: string | null
  /** How much of the ingredient the product holds: grams per 100 mL when it's stocked in litres, otherwise percent by weight. */
  strength?: number | null
  active: boolean
  /** One pack as bought, such as a 25 kg sack. */
  packSize?: number | null
  packUnit?: InventoryUnit
  /** How the crew adds the product, shown when it's applied. */
  procedureName?: string
  procedure?: string
  /** Links to safety data sheets and other files. */
  documents?: WebLink[]
}

/** A named link to a document or page on the web, such as a safety data sheet. */
export interface WebLink {
  id: string
  name: string
  url: string
}

export interface InventoryLot {
  id: string
  productId: string
  product: string
  producer: string
  lotNumber: string
  currentQuantity: number
  startingQuantity: number
  unit: InventoryUnit
  lowStockAt: number
  receivedAt: string
  expiresAt: string
  comment?: string
  /** What one unit cost, in the winery's currency. */
  price?: number | null
  /** When the lot was closed; it then can't be applied or adjusted. */
  closedAt?: string | null
}

export interface InventoryMovement {
  id: string
  lotId: string
  kind: 'receipt' | 'application' | 'adjustment' | 'disposal'
  quantity: number
  occurredAt: string
  actor: string
  batchId?: string
  comment?: string
}

export interface TreatmentApplication {
  id: string
  batchId: string
  lotId: string
  dosage: number
  dosageUnit: DosageUnit
  /** What the dose measured, when it wasn't the product itself, such as SO2. */
  ingredient?: string
  quantity: number
  unit: InventoryUnit
  appliedAt: string
  actor: string
  comment?: string
  /**
   * Taken back after it was ticked on an order (2026-12-29): kept on record, as cellar workers can't
   * delete records, but no longer on the wine, so lists and totals skip it.
   */
  takenBack?: { at: string; actor: string }
}

export interface StartBatchInput {
  /** Null starts the batch outside any tank, to be put in one later. */
  vesselId: string | null
  category: string
  variety: string
  batchNumber: string
  startingVolumeL: number
  qualityGrade: string
  /** Null when it wasn't measured. */
  startingSugarBrix: number | null
  startedAt: string
  confirmClean: boolean
  /** Starts in a tank that wasn't cleaned; the reason is recorded. */
  uncleanReason?: string
  /** From a batch form that asks for it; otherwise the batch is a New lot until renamed. */
  designation?: string
  /** Values of the winery's own fields, by field id; empty ones left out. */
  fields?: Record<string, FieldValue>
}

export interface RackBatchInput {
  batchId: string
  /** The tank all of it goes into; with `destinations`, the first of them. */
  destinationVesselId: string
  lossVolumeL: number
  comment: string
  occurredAt: string
  confirmClean: boolean
  /**
   * The tanks it goes into and how much each takes; what's left stays in its
   * tank. Wine left in more than one tank becomes parts of one wine. Older
   * plans lack it.
   */
  destinations?: DestinationInput[]
  /** When the wine was filtered on the way. Older plans lack it. */
  filtration?: Filtration
}

/** A filtration on the way to a tank (#16): values of the winery's filtration fields, by field id. */
export interface Filtration {
  fields: Record<string, FieldValue>
}

/** A tank wine goes into, and how much it takes. */
export interface DestinationInput {
  vesselId: string
  volumeL: number
  confirmClean: boolean
}

export interface SplitDestinationInput {
  vesselId: string
  volumeL: number
  batchNumber: string
  confirmClean: boolean
  designation?: string
}

export interface SplitBatchInput {
  batchId: string
  destinations: SplitDestinationInput[]
  comment: string
  occurredAt: string
  /** Wine lost on the way, such as to a filter (#15). Older plans lack it. */
  lossVolumeL?: number
  /** When the wine was filtered on the way (#15). Older plans lack it. */
  filtration?: Filtration
}

export interface BlendContributionInput {
  batchId: string
  volumeL: number
}

export interface BlendBatchesInput {
  destinationVesselId?: string
  targetVesselId?: string
  targetBatchId?: string
  contributions: BlendContributionInput[]
  newBatchNumber?: string
  newBatch?: {
    batchNumber: string
    category: string
    variety: string
    designation: string
    productionYear: number
    qualityGrade: string
  }
  comment: string
  occurredAt: string
  confirmClean?: boolean
  confirmTargetClean?: boolean
  actor?: string
  /** For a tank that holds a batch: its batch joins the blend in full, and a new batch takes the tank. */
  combineAsNew?: boolean
  /**
   * Several empty tanks the blend goes into, and how much each takes: the
   * blend is then a wine in several tanks, a part in each. Older plans lack it.
   */
  targets?: DestinationInput[]
  /** Wine lost on the way, such as to a filter. Older plans lack it. */
  lossVolumeL?: number
  /** When the blend was filtered on the way. Older plans lack it. */
  filtration?: Filtration
}

export type VolumeChangeReason =
  | 'Correction'
  | 'Evaporation'
  | 'Sampling'
  | 'Spillage'
  | 'Processing loss'
  | 'Unrecorded transfer'
  | 'Other'

export interface VolumeChangeInput {
  batchId: string
  newVolumeL: number
  recordReductionAsLoss?: boolean
  reason?: VolumeChangeReason
  comment: string
  occurredAt: string
}

export interface TreatmentApplicationInput {
  batchId: string
  lotId: string
  productId?: string
  dosage: number
  /** The dose's unit; without one, the product's. */
  dosageUnit?: DosageUnit
  quantity: number
  appliedAt: string
  comment: string
}
