import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"
import { WEEKLY_COLUMNS, type WeeklyValues } from "../weekly"
import { sharpFileName, sharpXlsx } from "../weekly-xlsx"

const row = (name: string): WeeklyValues => WEEKLY_COLUMNS.map((_, i) => (i === 1 ? name : i === 5 ? "2026-11-02" : null))

async function read(bytes: Uint8Array) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(bytes.buffer as ArrayBuffer)
  return wb
}

describe("sharpXlsx", () => {
  it("渡した行を、週次と同じ見出しで1シートに、渡した順に出す", async () => {
    const wb = await read(await sharpXlsx([row("見本 二"), row("見本 一")]))
    expect(wb.worksheets.map((w) => w.name)).toEqual(["案件表"])
    const ws = wb.worksheets[0]!
    expect(ws.getRow(1).values).toEqual([undefined, ...WEEKLY_COLUMNS])
    expect(ws.rowCount).toBe(3)
    expect(ws.getCell(2, 2).value).toBe("見本 二")
    expect(ws.getCell(3, 2).value).toBe("見本 一")
  })

  it("日付は日付のセルにし、変更の印（塗り）は付けない", async () => {
    const ws = (await read(await sharpXlsx([row("見本 一")]))).worksheets[0]!
    expect(ws.getCell(2, 6).value).toBeInstanceOf(Date)
    expect(ws.getCell(2, 6).numFmt).toBe("yyyy/m/d")
    for (let c = 1; c <= WEEKLY_COLUMNS.length; c++) expect((ws.getCell(2, c).fill as ExcelJS.FillPattern | undefined)?.pattern ?? "none").toBe("none")
  })

  it("行が無くても見出しだけのファイルを作る", async () => {
    const ws = (await read(await sharpXlsx([]))).worksheets[0]!
    expect(ws.rowCount).toBe(1)
  })
})

describe("sharpFileName", () => {
  it("お試し用のデータなら「お試し」を付ける", () => {
    expect(sharpFileName("2026-12-06", false)).toMatch(/^FIT案件表_.+_2026-12-06\.xlsx$/)
    expect(sharpFileName("2026-12-06", true)).toMatch(/^FIT案件表_.+_2026-12-06_お試し\.xlsx$/)
  })
})
