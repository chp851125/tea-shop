import { START_CASH, START_FAME, START_REPUTATION } from '../data/business'
import { DEFAULT_SHOP_NAME, SHOP_NAME_MAX, TERMS, type TermId } from '../data/run'
import type { Weather } from '../data/weather'
import { MAX_LEVEL } from '../data/levels'
import { START_DISTRICT, type DistrictId } from '../data/districts'
import { DAYS_IN_MONTH } from './calendar'
import type { Drink } from './drinks'
import { newWallet, type Wallet } from './finance'
import type { Regular } from './day'
import type { DayRecord } from './report'
import { newShop, type ShopState } from './shop'
import { newPlan, START_CLEANLINESS, type Plan } from './marketing'
import { rollWeather } from './weather'
import { newTrend, type TrendState } from './trends'
import { newEvents, type EventState } from './events'
import type { Signature } from './signature'
import type { Rng } from './scoring'
import { starterStaff, type HiredStaff } from './interview'
import { newHonors, type HonorState } from './honors'

// 一局遊戲的狀態（可序列化）、開局、結束判定。與 React 無關。

export interface RunConfig {
  shopName: string
  /** 起始月份 1–12 */
  startMonth: number
  term: TermId
}

/** 一局遊戲的完整狀態。存檔 = 這份資料 + 版本號與存檔時間。 */
export interface GameData {
  config: RunConfig
  /** 目前開店的地區 */
  districtId: DistrictId
  /** 通關（到過 LV5）的地區 */
  cleared: DistrictId[]
  level: number
  fame: number
  reputation: number
  month: number
  date: { day: number; weekday: number }
  weather: Weather
  regulars: Regular[]
  nextRegularId: number
  /** 配方冊（已發現的經典配方 id） */
  book: string[]
  drinks: Drink[]
  nextDrinkId: number
  history: DayRecord[]
  wallet: Wallet
  shop: ShopState
  /** 清潔度 0–100 */
  cleanliness: number
  /** 行銷與維護的設定（每天沿用） */
  plan: Plan
  /** 流行風潮（預告與進行中） */
  trend: TrendState
  /** 隨機事件（今天進行中的事件與冷卻） */
  events: EventState
  /** 招牌飲料；沒指定為 null */
  signature: Signature | null
  /** 在職員工：開局的 3 位基本員工，加上錄取的人 */
  staff: HiredStaff[]
  /** 成就、月排行、比賽與年度獎的紀錄 */
  honors: HonorState
}

export function cleanShopName(name: string): string {
  return name.trim().slice(0, SHOP_NAME_MAX)
}

/** 店名檢查；合法回傳 undefined。 */
export function shopNameError(name: string): string | undefined {
  const n = name.trim()
  if (n.length === 0) return '請替小店取個名字'
  if (n.length > SHOP_NAME_MAX) return `店名最多 ${SHOP_NAME_MAX} 個字`
  return undefined
}

export function defaultConfig(): RunConfig {
  return { shopName: DEFAULT_SHOP_NAME, startMonth: 1, term: 'year' }
}

/** 開局：LV1、起始資金、從起始月份 1 日（星期一）開始。 */
export function newGame(config: RunConfig, rng: Rng, districtId: DistrictId = START_DISTRICT): GameData {
  const cfg = { ...config, shopName: cleanShopName(config.shopName) }
  return {
    config: cfg,
    districtId,
    cleared: [],
    level: 1,
    fame: START_FAME,
    reputation: START_REPUTATION,
    month: cfg.startMonth,
    date: { day: 1, weekday: 1 },
    weather: rollWeather(cfg.startMonth, rng),
    regulars: [],
    nextRegularId: 1,
    book: [],
    drinks: [],
    nextDrinkId: 1,
    history: [],
    wallet: newWallet(START_CASH),
    shop: newShop(1, rng, districtId),
    cleanliness: START_CLEANLINESS,
    plan: newPlan(),
    trend: newTrend(),
    events: newEvents(),
    signature: null,
    staff: starterStaff(),
    honors: newHonors(),
  }
}

/** 經營期限的總天數（從起始月份 1 日起算整數個月，不計閏年）；無限回傳 null。 */
export function deadlineDays(startMonth: number, term: TermId): number | null {
  const months = TERMS.find((t) => t.id === term)?.months
  if (months == null) return null
  let days = 0
  for (let i = 0; i < months; i++) days += DAYS_IN_MONTH[(startMonth - 1 + i) % 12]
  return days
}

/** 還剩幾天（已營業的天數 = 歷史筆數）；無限回傳 null，最少 0。 */
export function daysLeft(config: RunConfig, history: readonly DayRecord[]): number | null {
  const total = deadlineDays(config.startMonth, config.term)
  return total === null ? null : Math.max(0, total - history.length)
}

export type EndReason = 'bankrupt' | 'deadline'

/** 結束判定：破產；或期限到了仍未達 LV5（已達 LV5 就不受期限限制）。 */
export function endReason(g: Pick<GameData, 'config' | 'level' | 'history' | 'wallet'>): EndReason | undefined {
  if (g.wallet.bankrupt) return 'bankrupt'
  const left = daysLeft(g.config, g.history)
  if (left === 0 && g.level < MAX_LEVEL) return 'deadline'
  return undefined
}
