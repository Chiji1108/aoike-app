/**
 * FIT のお試し用のデータに置く、見本の書類（PDF）を作る。`pnpm run make-fit-samples`
 * 中身は書類の名前と架空の項目だけ。公的な書類の様式・印影は真似ない。入っている Chrome で印刷し、字形は PDF に埋め込む
 */
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "@playwright/test"
import { DOC_TYPE_LABELS, type DocType } from "../src/lib/fit/documents"

const OUT = join(import.meta.dirname, "../src/server/fit-samples")

const name = ["名前", "見本 ○○"]
const site = ["設置場所", "見本県見本市見本町0丁目0番地"]
const equipment = ["設備", "パネル 見本-P000、パワコン 見本-C000"]

const ITEMS: Partial<Record<DocType, string[][]>> = {
  application_form: [name, site, equipment, ["ビルダー", "見本ホーム"]],
  building_cert: [["建築主", "見本 ○○"], ["地番", "見本県見本市見本町0番0"], ["確認済証番号", "見本-0000"]],
  layout: [["施主", "見本 ○○"], equipment, ["枚数", "00枚"], ["出力", "0.0kW"]],
  grid_contract: [["売電契約者", "見本 ○○"], site, ["接続契約日", "0000年00月00日"], ["出力", "0.0kW"]],
  poa: [["委任者", "見本 ○○"], ["受任者", "見本行政書士事務所"], ["委任する事項", "再生可能エネルギー発電事業計画の申請（見本）"]],
  seal_cert: [name, ["住所", "見本県見本市見本町0-0-0"], ["発行日", "0000年00月00日"], ["印影", "（見本のため無し）"]],
  approval_notice: [["事業者", "見本 ○○"], ["設備ID", "見本-0000"], ["認定日", "0000年00月00日"], site],
  application_copy: [["事業者", "見本 ○○"], ["申請ID", "見本-0000"], ["申請日", "0000年00月00日"], site, equipment],
}

const html = (title: string, items: string[][]) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>${title}（見本）</title><style>
  @page { size: A4; margin: 0 }
  body { margin: 0; padding: 28mm 24mm; font: 12pt/1.7 "Hiragino Sans", "Noto Sans JP", sans-serif; color: #222 }
  h1 { margin: 0 0 12mm; font-size: 22pt; text-align: center }
  table { width: 100%; border-collapse: collapse }
  th, td { border: 1px solid #999; padding: 3mm 4mm; text-align: left; font-weight: normal }
  th { width: 38mm; background: #f3f3f3 }
  .mark { margin: 24mm 0; text-align: center; font-size: 110pt; line-height: 1; font-weight: bold; color: #e9a5a5; letter-spacing: 0.2em; text-indent: 0.2em }
  p { text-align: center; font-size: 10pt; color: #666 }
</style></head><body><h1>${title}</h1>
<table>${items.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>
<div class="mark">見本</div><p>お試し用の見本です。実在の書類ではなく、書いてある名前・番号はすべて架空です。</p></body></html>`

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: "chrome" })
const page = await browser.newPage()
for (const [type, items] of Object.entries(ITEMS)) {
  await page.setContent(html(DOC_TYPE_LABELS[type as DocType], items))
  await page.pdf({ path: join(OUT, `${type}.pdf`), preferCSSPageSize: true, printBackground: true, tagged: false })
}
await browser.close()
