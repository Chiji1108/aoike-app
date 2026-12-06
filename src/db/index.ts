import { env } from "cloudflare:workers"
import { drizzle } from "drizzle-orm/d1"
import * as authSchema from "./auth-schema"
import * as casesSchema from "./cases-schema"
import * as fitSchema from "./fit-schema"
import * as kintaiSchema from "./kintai-schema"

/** 全ツール共通の認証用 D1（Better Auth のユーザー・セッション） */
export function getAuthDb() {
  return drizzle(env.AUTH_DB, { schema: authSchema })
}

/** 勤怠の D1 */
export function getKintaiDb() {
  return drizzle(env.KINTAI_DB, { schema: kintaiSchema })
}

/** 工事経歴書 CSV の D1（顧客・案件・ルールなど） */
export function getCsvDb() {
  return drizzle(env.CSV_DB, { schema: casesSchema })
}

export type CsvDb = ReturnType<typeof getCsvDb>

/** FIT 申請の D1（案件・手続・不備・週次の案件表の記録） */
export function getFitDb() {
  return drizzle(env.FIT_DB, { schema: fitSchema })
}

export type FitDb = ReturnType<typeof getFitDb>

/** SHARP 様に試してもらう、お試し用の FIT の D1（架空のサンプルだけ。本物の事件簿とは別） */
export function getFitDemoDb() {
  return drizzle(env.FIT_DEMO_DB, { schema: fitSchema })
}

/** SHARP 用の画面が、お試し用の D1 を見ているか（wrangler.jsonc の vars の SHARP_DATA。"live" のときだけ本物） */
export function sharpUsesDemo() {
  const data: string = env.SHARP_DATA
  return data !== "live"
}

/** SHARP 用の画面が読み書きする FIT の D1 */
export function getSharpFitDb() {
  return sharpUsesDemo() ? getFitDemoDb() : getFitDb()
}
