import { usePersistentState } from './usePersistentState'
import { sampleWineryState, type WineryData, type WineryState } from './wineryData'

const sample = sampleWineryState()
const key = (name: string) => `winerywatcher.v3.${name}`

/** The demo winery, saved only in this browser. */
export function useLocalWinery(): WineryData {
  const [cellars, setCellars] = usePersistentState(key('cellars'), sample.cellars)
  const [vessels, setVessels] = usePersistentState(key('vessels'), sample.vessels)
  const [cellarLayout, setCellarLayout] = usePersistentState(
    key('layout'),
    sample.cellarLayout,
  )
  const [categories, setCategories] = usePersistentState(
    key('categories'),
    sample.categories,
  )
  const [varieties, setVarieties] = usePersistentState(
    key('varieties'),
    sample.varieties,
  )
  const [analysisDefinitions, setAnalysisDefinitions] = usePersistentState(
    key('analysis-definitions'),
    sample.analysisDefinitions,
  )
  const [batches, setBatches] = usePersistentState(key('batches'), sample.batches)
  const [lineage, setLineage] = usePersistentState(key('lineage'), sample.lineage)
  const [workOrders, setWorkOrders] = usePersistentState(
    key('work-orders'),
    sample.workOrders,
  )
  const [treatmentProducts, setTreatmentProducts] = usePersistentState(
    key('treatment-products'),
    sample.treatmentProducts,
  )
  const [inventoryLots, setInventoryLots] = usePersistentState(
    key('inventory-lots'),
    sample.inventoryLots,
  )
  const [inventoryMovements, setInventoryMovements] = usePersistentState(
    key('inventory-movements'),
    sample.inventoryMovements,
  )
  const [treatmentApplications, setTreatmentApplications] = usePersistentState(
    key('treatment-applications'),
    sample.treatmentApplications,
  )
  const [planTemplates, setPlanTemplates] = usePersistentState(
    key('plan-templates'),
    sample.planTemplates,
  )
  const [fermentationPlans, setFermentationPlans] = usePersistentState(
    key('fermentation-plans'),
    sample.fermentationPlans,
  )

  const state: WineryState = {
    cellars,
    vessels,
    cellarLayout,
    categories,
    varieties,
    analysisDefinitions,
    batches,
    lineage,
    workOrders,
    treatmentProducts,
    inventoryLots,
    inventoryMovements,
    treatmentApplications,
    planTemplates,
    fermentationPlans,
  }
  const set = {
    cellars: setCellars,
    vessels: setVessels,
    cellarLayout: setCellarLayout,
    categories: setCategories,
    varieties: setVarieties,
    analysisDefinitions: setAnalysisDefinitions,
    batches: setBatches,
    lineage: setLineage,
    workOrders: setWorkOrders,
    treatmentProducts: setTreatmentProducts,
    inventoryLots: setInventoryLots,
    inventoryMovements: setInventoryMovements,
    treatmentApplications: setTreatmentApplications,
    planTemplates: setPlanTemplates,
    fermentationPlans: setFermentationPlans,
  }
  const replaceAll = (next: WineryState) => {
    setCellars(next.cellars)
    setVessels(next.vessels)
    setCellarLayout(next.cellarLayout)
    setCategories(next.categories)
    setVarieties(next.varieties)
    setAnalysisDefinitions(next.analysisDefinitions)
    setBatches(next.batches)
    setLineage(next.lineage)
    setWorkOrders(next.workOrders)
    setTreatmentProducts(next.treatmentProducts)
    setInventoryLots(next.inventoryLots)
    setInventoryMovements(next.inventoryMovements)
    setTreatmentApplications(next.treatmentApplications)
    setPlanTemplates(next.planTemplates)
    setFermentationPlans(next.fermentationPlans)
  }
  return { state, set, replaceAll }
}
