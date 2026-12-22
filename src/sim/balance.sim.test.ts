import { describe, it } from 'vitest'
import type { DistrictId } from '../data/districts'
import { mulberry32, playGame, summarizeGames, type GameResult, type StrategyId } from './balance'

// 整體平衡模擬：平常 npm test 不跑（太久）。要跑時設環境變數：
//   VITE_BALANCE=normal VITE_BALANCE_GAMES=100 VITE_BALANCE_DISTRICT=school VITE_BALANCE_OUT=tmp_out/normal.json npx vitest run src/sim/balance.sim.test.ts
const env = import.meta.env as Record<string, string | undefined>
const strategy = env.VITE_BALANCE as StrategyId | undefined

describe.skipIf(!strategy)('整體平衡模擬', () => {
  it('跑整局', async () => {
    const games = Number(env.VITE_BALANCE_GAMES ?? 100)
    const maxDays = Number(env.VITE_BALANCE_DAYS ?? 540)
    const rng = mulberry32(20260101)
    const results: GameResult[] = []
    for (let i = 0; i < games; i++) {
      const startMonth = 1 + Math.floor(rng() * 12)
      results.push(playGame({ strategy: strategy!, seed: 1000 + i, startMonth, maxDays, district: env.VITE_BALANCE_DISTRICT as DistrictId | undefined }))
    }
    const summary = summarizeGames(results)
    const out = env.VITE_BALANCE_OUT
    if (out) {
      const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { writeFileSync: (p: string, d: string) => void }
      fs.writeFileSync(out, JSON.stringify({ summary, results: results.map((r) => ({ ...r, drinks: undefined })) }, null, 1))
    }
    console.log(JSON.stringify(summary))
  }, 3_600_000)
})
