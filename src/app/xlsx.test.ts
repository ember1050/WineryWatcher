import { describe, expect, it } from 'vitest'
import { columnName, crc32, workbook } from './xlsx'

// Parts are stored uncompressed, so their XML can be read straight from the bytes.
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

describe('workbook', () => {
  it('is a zip holding the workbook parts', () => {
    const bytes = workbook('Tanks', ['Tank'], [['A01']])
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    const end = new DataView(bytes.buffer, bytes.length - 22)
    expect(end.getUint32(0, true)).toBe(0x06054b50)
    expect(end.getUint16(10, true)).toBe(6)
    for (const part of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) {
      expect(text(bytes)).toContain(part)
    }
  })

  it('writes text, numbers, and dates as their own cell types', () => {
    const sheet = text(
      workbook('Tanks', ['Tank', 'Volume (L)', 'Since'], [['A<1>', 4700, new Date(2026, 0, 2, 12, 0)], [undefined, Number.NaN, null]]),
    )
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Tank</t></is></c>')
    expect(sheet).toContain('<t xml:space="preserve">A&lt;1&gt;</t>')
    expect(sheet).toContain('<c r="B2"><v>4700</v></c>')
    // Noon on 2 January 2026, in Excel's day count.
    expect(sheet).toContain('<c r="C2" s="2"><v>46024.5</v></c>')
    expect(sheet).toContain('<row r="3"></row>')
    expect(sheet).toContain('<autoFilter ref="A1:C3"/>')
  })

  it('checksums parts the way zip readers expect', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('names columns past Z', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA'])
  })
})
