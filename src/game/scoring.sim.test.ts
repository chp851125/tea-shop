import { describe, expect, it } from 'vitest'
import { simulate } from './scoringSim'

// 驗收模擬：每個客群至少一杯 10 分，且 10 分比例低於 3%。
describe('評分模擬驗收', () => {
  it('各客群都有 10 分且比例 < 3%', () => {
    const results = simulate()
    console.log(
      '\n客群 | 杯數 | 10分杯數 | 比例\n' +
        results.map((r) => `${r.name} | ${r.total} | ${r.tens} | ${(r.ratio * 100).toFixed(2)}%`).join('\n'),
    )
    for (const r of results) {
      expect(r.tens, `${r.name} 至少一杯 10 分`).toBeGreaterThan(0)
      expect(r.ratio, `${r.name} 10 分比例`).toBeLessThan(0.03)
    }
  }, 120_000)
})
