import type { DocType } from "@/lib/fit/documents"

/**
 * お試し用の手続に置く、見本の書類（fit-samples/<種類>.pdf。`pnpm run make-fit-samples` で作る）。
 * Worker に入れて持つ（公開のファイルにしない）。読むのは「サンプルを入れ直す」のときだけ
 */
const files = import.meta.glob<string>("./fit-samples/*.pdf", { query: "?inline", import: "default" })

export async function loadSampleDoc(docType: DocType): Promise<Uint8Array> {
  const load = files[`./fit-samples/${docType}.pdf`]
  if (!load) throw new Error(`見本の書類がありません（${docType}）`)
  const dataUrl = await load()
  return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0))
}
