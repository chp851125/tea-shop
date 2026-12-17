import { describe, expect, it } from 'vitest'
import { GRACE_DAYS } from '../data/economy'
import { starterStaff } from './interview'
import { dailyFees, graceLeft, netProfit, newWallet, pay, settleWallet } from './finance'

describe('每日費用與淨利', () => {
  it('薪水 = 在職員工日薪合計（開局 3 位基本員工各 $20），淨利 = 營收 − 成本 − 薪水 − 租金', () => {
    const fees = dailyFees('residential', starterStaff())
    expect(fees.salary).toBe(60)
    expect(fees.rent).toBeGreaterThan(0)
    expect(netProfit(500, 120, fees)).toBe(500 - 120 - fees.salary - fees.rent)
  })
})

describe('日結算入帳與破產', () => {
  it('淨利入帳；現金仍為正時不計欠款', () => {
    const w = settleWallet(newWallet(1000), -200)
    expect(w).toEqual({ cash: 800, debtDays: 0, bankrupt: false })
  })

  it('現金為負連續達寬限天數即破產', () => {
    let w = newWallet(100)
    for (let i = 1; i < GRACE_DAYS; i++) {
      w = settleWallet(w, -150)
      expect(w.cash).toBeLessThan(0)
      expect(w.debtDays).toBe(i)
      expect(w.bankrupt).toBe(false)
      expect(graceLeft(w)).toBe(GRACE_DAYS - i)
    }
    w = settleWallet(w, -150)
    expect(w.bankrupt).toBe(true)
    expect(graceLeft(w)).toBe(0)
  })

  it('現金回到 0 以上，欠款天數歸零', () => {
    let w = settleWallet(newWallet(0), -50)
    expect(w.debtDays).toBe(1)
    w = settleWallet(w, 80)
    expect(w).toEqual({ cash: 30, debtDays: 0, bankrupt: false })
  })

  it('破產後不再變動', () => {
    const dead = { cash: -999, debtDays: GRACE_DAYS, bankrupt: true }
    expect(settleWallet(dead, 5000)).toBe(dead)
  })
})

describe('付款', () => {
  it('現金不足、現金為負或已破產都不能付', () => {
    expect(pay(newWallet(100), 101)).toBeUndefined()
    expect(pay({ cash: -1, debtDays: 1, bankrupt: false }, 0)).toBeUndefined()
    expect(pay({ cash: 999, debtDays: 3, bankrupt: true }, 1)).toBeUndefined()
  })
  it('夠錢就扣款', () => {
    expect(pay(newWallet(100), 40)?.cash).toBe(60)
  })
})
