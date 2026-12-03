export const OFFICE_NAME = "行政書士青池事務所"
/** app.aoike.jp 全体（ポータル・ログイン）の名前 */
export const APP_NAME = "青池事務所"
/** 勤怠のページの名前 */
export const KINTAI_NAME = "青池事務所 勤怠"
/** 工事経歴書 CSV のページの名前 */
export const CSV_NAME = "青池事務所 工事経歴CSV"
/** FIT 申請のページの名前 */
export const FIT_NAME = "青池事務所 FIT申請"

/** 使う Claude のモデル（工事経歴書 CSV の変換・チャット・工事場所の調査） */
export const MODEL = "claude-opus-5-5"

/** 公開URL。ここ以外のホスト名（下の LEGACY_HOSTS）で来たら、こちらへ転送する */
export const APP_ORIGIN = "https://app.aoike.jp"

/**
 * app.aoike.jp にまとめる前のホスト名と、まとめた後の行き先のパス。
 * 古いホスト名で来たアクセスは APP_ORIGIN の行き先へ転送する（src/lib/legacy-host.ts）。
 */
export const LEGACY_HOSTS: Record<string, string> = {
  "kintai.aoike.jp": "/kintai",
  "csv.aoike.jp": "/csv",
}

/**
 * ユーザーの役割。office は事務所（すべての画面）、sharp は SHARP（SESJ）の担当者（/sharp の FIT の案件表だけ）。
 * 使える範囲は src/server/middleware.ts で分ける
 */
export const USER_ROLES = ["office", "sharp"] as const
export type UserRole = (typeof USER_ROLES)[number]

/**
 * アカウント（役割ごとに1つ）。メールアドレスは固定でユーザーには見せない（ログインはパスワードだけ）。
 * 作り方とパスワードの設定は scripts/set-password.ts
 */
export const ACCOUNTS: Record<UserRole, { id: string; email: string; name: string; home: string }> = {
  office: { id: "office", email: "office@aoike.internal", name: "青池事務所", home: "/" },
  sharp: { id: "sharp", email: "sharp@aoike.internal", name: "SHARP", home: "/sharp" },
}

/** 入力時の初期値（前回の入力がない場合に使用） */
export const DEFAULT_ENTRY = {
  startTime: "09:00",
  endTime: "16:00",
  breakMinutes: 60,
  overtimeMinutes: 0,
} as const
