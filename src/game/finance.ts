import type { DistrictId } from '../data/districts'
import { DAILY_RENT, GRACE_DAYS, STARTER_STAFF_COUNT, STARTER_WAGE } from '../data/economy'

// 金錢：每日結算與破產判定。純函式、可序列化。

export interface Wallet {
  cash: number
  /** 目前已連續幾天結算後現金為負 */
  debtDays: number
  bankrupt: boolean
}

export interface DailyFees {
  salary: number
  rent: number
  /** 行銷與維護費：開店時已先扣現金，這裡只用來算當天淨利 */
  promo?: number
}

export function newWallet(cash: number): Wallet {
  return { cash, debtDays: 0, bankrupt: false }
}

/** 當日固定支出。員工系統做好前，薪水 = 三個崗位各 1 人。 */
export function dailyFees(districtId: DistrictId): DailyFees {
  return { salary: STARTER_STAFF_COUNT * STARTER_WAGE, rent: DAILY_RENT[districtId] }
}

/** 淨利 = 營收 − 原料成本 − 薪水 − 租金 − 行銷與維護費。 */
export function netProfit(revenue: number, cost: number, fees: DailyFees): number {
  return revenue - cost - fees.salary - fees.rent - (fees.promo ?? 0)
}

/** 日結算入帳：現金加上淨利；結算後現金為負則欠款天數 +1，回到 0 以上歸零；連續到寬限天數即破產。 */
export function settleWallet(w: Wallet, net: number): Wallet {
  if (w.bankrupt) return w
  const cash = w.cash + net
  const debtDays = cash < 0 ? w.debtDays + 1 : 0
  return { cash, debtDays, bankrupt: debtDays >= GRACE_DAYS }
}

/** 還剩幾次結算的寬限（現金為負時才有意義）；已破產為 0。 */
export function graceLeft(w: Wallet): number {
  return w.bankrupt ? 0 : GRACE_DAYS - w.debtDays
}

/** 付款；現金不足回傳 undefined（現金為負時也不能花錢）。 */
export function pay(w: Wallet, price: number): Wallet | undefined {
  if (w.bankrupt || price < 0 || w.cash < price) return undefined
  return { ...w, cash: w.cash - price }
}
