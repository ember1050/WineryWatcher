import { describe, expect, it } from 'vitest'
import { wineryStateFromBackup } from './wineryData'

describe('wineryStateFromBackup', () => {
  it('gives backups made before grades were editable the starter grades', () => {
    const state = wineryStateFromBackup({ cellars: [{ id: 'c1', name: 'Main', description: '' }] })
    expect(state.qualityGrades.map((grade) => grade.name)).toEqual(['Estate', 'Reserve', 'Single vineyard', 'Cellar selection'])
  })

  it('keeps the grades a backup has', () => {
    const state = wineryStateFromBackup({ qualityGrades: [{ id: 'g1', name: 'Grand cru', active: true }] })
    expect(state.qualityGrades).toEqual([{ id: 'g1', name: 'Grand cru', active: true }])
  })
})
