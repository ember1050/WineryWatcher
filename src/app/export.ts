import { workbook, type Cell } from './xlsx'

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Saves records as an Excel workbook; each record is a row and its keys are the columns. */
export function downloadWorkbook(filename: string, sheet: string, records: Array<Record<string, Cell>>) {
  if (records.length === 0) return
  const header = [...new Set(records.flatMap((record) => Object.keys(record)))]
  const rows = records.map((record) => header.map((key) => record[key]))
  download(
    filename,
    new Blob([workbook(sheet, header, rows)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  )
}

export function downloadJson(filename: string, value: unknown) {
  download(filename, new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
}
