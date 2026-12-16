import { formatNumber, formatVolume } from './format'
import type { Batch, PackagedOutput, PackageKind } from './types'

export const packageKinds: PackageKind[] = ['bottles', 'kegs', 'bag-in-box', 'bulk', 'other']

type ContainerKind = Extract<PackageKind, 'bottles' | 'kegs' | 'bag-in-box'>

/** Bottles, kegs, and bag-in-box are counted in containers of a size; bulk and other are a volume. */
export const isContainer = (kind: PackageKind): kind is ContainerKind =>
  kind === 'bottles' || kind === 'kegs' || kind === 'bag-in-box'

/** Common sizes of each container, in liters, the usual one first. */
export const containerSizes: Record<ContainerKind, number[]> = {
  bottles: [0.75, 0.375, 0.5, 1.5, 3, 0.187],
  kegs: [20, 19.5, 30, 50],
  'bag-in-box': [3, 1.5, 5, 10, 20],
}

const round = (value: number) => Math.round(value * 1000) / 1000

/** The wine in one output, in liters. */
export const outputVolume = (output: PackagedOutput) =>
  isContainer(output.kind) ? round((output.sizeL ?? 0) * (output.count ?? 0)) : (output.volumeL ?? 0)

/** All the wine packaged, in liters. */
export const packagedVolume = (outputs: PackagedOutput[]) =>
  round(outputs.reduce((total, output) => total + outputVolume(output), 0))

/** A container's size as its label gives it: 750 mL, 1.5 L. */
export const formatSize = (liters: number) => (liters < 1 ? `${formatNumber(liters * 1000, 0)} mL` : `${formatNumber(liters, 2)} L`)

const containerWords: Record<ContainerKind, [one: string, many: string]> = {
  bottles: ['bottle', 'bottles'],
  kegs: ['keg', 'kegs'],
  'bag-in-box': ['bag-in-box', 'bag-in-box'],
}

/** One output in words: 1,200 × 750 mL bottles, or 500 L sold in bulk. */
export function describeOutput(output: PackagedOutput) {
  if (isContainer(output.kind)) {
    const count = output.count ?? 0
    const [one, many] = containerWords[output.kind]
    return `${formatNumber(count, 0)} × ${formatSize(output.sizeL ?? 0)} ${count === 1 ? one : many}`
  }
  const volume = formatVolume(output.volumeL ?? 0)
  if (output.kind === 'bulk') return `${volume} sold in bulk`
  return output.description ? `${volume} ${output.description}` : `${volume} other`
}

/** Where a finished batch's wine went, in a few words; nothing for records from before. */
export const describePackaging = (batch: Pick<Batch, 'finish'>) => {
  const outputs = batch.finish?.outputs
  if (!outputs) return undefined
  return outputs.length === 0 ? 'Nothing packaged' : outputs.map(describeOutput).join(', ')
}

/** The tank a batch is in, or was last in. */
export const lastVesselId = (batch: Pick<Batch, 'vesselId' | 'finish' | 'locations'>) =>
  batch.vesselId ?? batch.finish?.vesselId ?? batch.locations?.at(-1)?.vesselId ?? null

/** When a batch was finished; older records keep it only in their history. */
export const finishedAt = (batch: Pick<Batch, 'finish' | 'events' | 'status'>) =>
  batch.status !== 'finished'
    ? undefined
    : (batch.finish?.at ?? batch.events.find((event) => event.title === 'Batch finished')?.occurredAt)

/** Why an output can't be recorded, or null when it can. */
export function outputProblem(output: PackagedOutput) {
  if (isContainer(output.kind)) {
    if (!(Number(output.sizeL) > 0)) return 'Enter the size of each container.'
    if (!Number.isInteger(output.count) || (output.count ?? 0) < 1) return 'Enter how many, as a whole number.'
    return null
  }
  return Number(output.volumeL) > 0 ? null : 'Enter the volume.'
}
