/**
 * アカウントの作成 / パスワード再設定（役割ごとに1つ。src/lib/constants.ts の ACCOUNTS）
 *
 *   pnpm run set-password                           # 事務所共通アカウント・ローカル（開発用 D1）
 *   pnpm run set-password --remote                  # 事務所共通アカウント・本番 D1
 *   pnpm run set-password --account=sharp           # SHARP 用アカウント・ローカル
 *   pnpm run set-password --account=sharp --remote  # SHARP 用アカウント・本番 D1
 *
 * パスワードを変更すると、すべての端末でログアウトされます。
 */
import { spawnSync } from "node:child_process"
import { createInterface } from "node:readline/promises"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ACCOUNTS, USER_ROLES, type UserRole } from "../src/lib/constants"
import { hashPassword } from "../src/lib/password"

const remote = process.argv.includes("--remote")
const accountArg = process.argv.find((a) => a.startsWith("--account="))?.slice("--account=".length) ?? "office"
const isRole = (v: string): v is UserRole => (USER_ROLES as readonly string[]).includes(v)
if (!isRole(accountArg)) {
  console.error(`--account は ${USER_ROLES.join(" / ")} のどれかにしてください。`)
  process.exit(1)
}
const role: UserRole = accountArg
const account = ACCOUNTS[role]
const fromArg = process.argv.slice(2).find((a) => !a.startsWith("--"))

/** 引数で渡さなければ、ターミナルで聞く */
async function ask(question: string) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(question)).trim()
  } finally {
    rl.close()
  }
}

const password = fromArg ?? (await ask("新しいパスワードを入力してください（8文字以上）: "))
if (!password || password.length < 8) {
  console.error("パスワードは8文字以上で入力してください。")
  process.exit(1)
}

const q = (s: string) => `'${s.replaceAll("'", "''")}'`
const hash = await hashPassword(password)
const now = Date.now()
const userIdExpr = `(SELECT id FROM "user" WHERE email = ${q(account.email)})`

const sql = `
INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
VALUES (${q(account.id)}, ${q(account.name)}, ${q(account.email)}, 1, ${q(role)}, ${now}, ${now})
ON CONFLICT(email) DO NOTHING;

INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
VALUES (${q(`${account.id}-credential`)}, ${userIdExpr}, 'credential', ${userIdExpr}, ${q(hash)}, ${now}, ${now})
ON CONFLICT(id) DO UPDATE SET password = excluded.password, updated_at = excluded.updated_at;

DELETE FROM session WHERE user_id = ${userIdExpr};
`

const dir = mkdtempSync(join(tmpdir(), "aoike-"))
const file = join(dir, "set-password.sql")
writeFileSync(file, sql)
try {
  const proc = spawnSync(
    "pnpm",
    ["exec", "wrangler", "d1", "execute", "AUTH_DB", remote ? "--remote" : "--local", "--yes", `--file=${file}`],
    { stdio: "inherit" },
  )
  if (proc.status !== 0) process.exit(proc.status ?? 1)
  console.log(`\n✔ ${account.name}のパスワードを設定しました（${remote ? "本番" : "ローカル"}）`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
