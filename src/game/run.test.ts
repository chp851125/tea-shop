import { describe, expect, it } from 'vitest'
import { newWallet } from './finance'
import { daysLeft, deadlineDays, endReason, newGame, shopNameError } from './run'
import type { DayRecord } from './report'

const days = (n: number) => Array.from({ length: n }, () => ({}) as DayRecord)
const base = (over: Partial<Parameters<typeof endReason>[0]> = {}) => ({
  config: { shopName: 'x', startMonth: 1, term: 'half' as const },
  level: 1,
  history: days(0),
  wallet: newWallet(1000),
  ...over,
})

describe('經營期限', () => {
  it('從起始月份 1 日起算整數個月', () => {
    expect(deadlineDays(1, 'half')).toBe(31 + 28 + 31 + 30 + 31 + 30)
    expect(deadlineDays(1, 'year')).toBe(365)
    expect(deadlineDays(12, 'half')).toBe(31 + 31 + 28 + 31 + 30 + 31)
    expect(deadlineDays(5, 'three')).toBe(365 * 3)
    expect(deadlineDays(5, 'infinite')).toBeNull()
  })
  it('剩餘天數', () => {
    expect(daysLeft({ shopName: 'x', startMonth: 1, term: 'half' }, days(100))).toBe(181 - 100)
    expect(daysLeft({ shopName: 'x', startMonth: 1, term: 'half' }, days(999))).toBe(0)
    expect(daysLeft({ shopName: 'x', startMonth: 1, term: 'infinite' }, days(999))).toBeNull()
  })
})

describe('結束判定', () => {
  it('進行中不結束', () => expect(endReason(base({ history: days(10) }))).toBeUndefined())
  it('破產結束', () => expect(endReason(base({ wallet: { cash: -5, debtDays: 3, bankrupt: true } }))).toBe('bankrupt'))
  it('期限到未達 LV5 結束；差一天不結束', () => {
    expect(endReason(base({ history: days(181) }))).toBe('deadline')
    expect(endReason(base({ history: days(180) }))).toBeUndefined()
  })
  it('期限到但已達 LV5 不結束', () => expect(endReason(base({ history: days(500), level: 5 }))).toBeUndefined())
  it('無限模式只看破產', () => {
    const config = { shopName: 'x', startMonth: 1, term: 'infinite' as const }
    expect(endReason(base({ config, history: days(5000) }))).toBeUndefined()
    expect(endReason(base({ config, wallet: { cash: -1, debtDays: 3, bankrupt: true } }))).toBe('bankrupt')
  })
  it('破產優先於期限', () => {
    expect(endReason(base({ history: days(999), wallet: { cash: -1, debtDays: 3, bankrupt: true } }))).toBe('bankrupt')
  })
})

describe('開局', () => {
  it('從起始月份、LV1 開始，店名去頭尾空白', () => {
    const g = newGame({ shopName: '  阿花茶舖 ', startMonth: 8, term: 'year' }, () => 0.5)
    expect(g.config.shopName).toBe('阿花茶舖')
    expect(g.month).toBe(8)
    expect(g.level).toBe(1)
    expect(g.history).toEqual([])
  })
  it('店名檢查', () => {
    expect(shopNameError('')).toBeDefined()
    expect(shopNameError('   ')).toBeDefined()
    expect(shopNameError('a'.repeat(13))).toBeDefined()
    expect(shopNameError('好茶')).toBeUndefined()
  })
})
