import { describe, expect, it } from 'vitest'
import { playGame, summarizeGames, type GameResult } from './balance'

// 平衡的回歸檢查：用「普通」打法跑少量局（種子固定、結果可重現），確認節奏沒有被資料改壞。
// 完整的 100 局 × 三種打法請看 scripts/balance-run.sh。
describe('平衡回歸（普通打法）', () => {
  const results: GameResult[] = []
  for (let i = 0; i < 8; i++) results.push(playGame({ strategy: 'normal', seed: 5000 + i, startMonth: 1 + ((i * 5) % 12), maxDays: 460 }))
  const s = summarizeGames(results)

  it('不會破產', () => {
    expect(s.bankruptRate).toBe(0)
  })
  it('大多數局能在 460 天內升到 LV5，中位數約一年（240–400 天）', () => {
    expect(s.reachedRate).toBeGreaterThanOrEqual(0.75)
    expect(s.levels[5].median).toBeGreaterThanOrEqual(240)
    expect(s.levels[5].median).toBeLessThanOrEqual(400)
  })
  it('等級是一級一級升上去的，不會一下子跳級', () => {
    expect(s.levels[2].median).toBeGreaterThanOrEqual(25)
    expect(s.levels[3].median).toBeGreaterThan(s.levels[2].median + 30)
    expect(s.levels[4].median).toBeGreaterThan(s.levels[3].median + 30)
    expect(s.levels[5].median).toBeGreaterThan(s.levels[4].median + 30)
  })
  it('沒有單一飲料能通吃：最賺的一杯占整局毛利不到三成', () => {
    expect(s.avgTopShare).toBeLessThan(0.3)
  })
}, 120_000)
