import { LEVEL_REQUIREMENTS, MAX_LEVEL, TREND_DAYS } from '../data/levels'
import type { Weather } from '../data/weather'
import type { DayType } from '../data/school'
import type { FactoryDayType } from '../data/factory'
import { cupsOf, type DayState } from './day'
import { netProfit, type DailyFees } from './finance'
import { COMPLAINT_SCORE } from '../data/honors'

// 日結算與統計：皆為與 React 無關的純函式與可序列化資料。

export interface DrinkDayStat {
  name: string
  cups: number
  revenue: number
  /** 該杯各筆總評相加（算平均用） */
  scoreSum: number
}

/** 一天的結算紀錄。 */
export interface DayRecord {
  /** 第幾個營業日（1 起算） */
  dayIndex: number
  /** 第幾個遊戲月（月份變動時 +1；同月份跨年也視為不同月） */
  monthIndex: number
  month: number
  day: number
  weekday: number
  weather: Weather
  /** 進店客數（自己排隊、專程、熟客、被招攬；含沒買與等太久離開的） */
  visitors: number
  cups: number
  revenue: number
  cost: number
  /** 毛利 = 營收 − 原料成本 */
  profit: number
  /** 當日薪水、租金，與淨利（毛利 − 薪水 − 租金） */
  salary: number
  rent: number
  /** 行銷與維護費（開店時已扣現金；舊存檔沒有這欄 = 0），淨利已扣除 */
  promo?: number
  /** 當天發生的隨機事件（一行一件；舊存檔沒有） */
  events?: string[]
  net: number
  /** 客訴數：總評低於 COMPLAINT_SCORE 的杯子，加上當天的客訴類事件（舊存檔沒有這欄） */
  complaints?: number
  /** 文教區：當天日型、放學時段賣出的杯數（其他地區沒有） */
  dayType?: DayType
  rushCups?: number
  /** 工業區：當天廠區日型、團購賣出的杯數、最大一單的杯數（交接班杯數記在 rushCups） */
  factoryDay?: FactoryDayType
  bulkCups?: number
  bigOrder?: number
  /** 當天的清潔度（衛生評鑑用；舊存檔沒有這欄） */
  clean?: number
  /** 冰飲、熱飲各賣幾杯、總評加總（夏季冰飲賽、冬季熱飲賽用；舊存檔沒有這幾欄） */
  iceCups?: number
  iceScore?: number
  hotCups?: number
  hotScore?: number
  /** 毛利率 0–1；沒營收為 0 */
  margin: number
  /** 平均評價（0–10）；沒賣出為 0 */
  averageScore: number
  abandoned: number
  noBuy: number
  perDrink: Record<string, DrinkDayStat>
}

export type DayMeta = Pick<DayRecord, 'month' | 'day' | 'weekday' | 'weather'>

/** 由打烊後的一天產生紀錄（尚未編號）。 */
export function buildDayRecord(s: DayState, meta: DayMeta, fees: DailyFees = { salary: 0, rent: 0 }): Omit<DayRecord, 'dayIndex' | 'monthIndex'> {
  const perDrink: Record<string, DrinkDayStat> = {}
  let revenue = 0
  let cost = 0
  let scoreSum = 0
  let complaints = 0
  let iceCups = 0
  let iceScore = 0
  let hotCups = 0
  let hotScore = 0
  const temperature = new Map(s.menu.map((m) => [m.drink.id, m.temperature]))
  for (const o of s.orders) {
    const n = o.qty ?? 1
    if (o.overall < COMPLAINT_SCORE) complaints++
    if (temperature.get(o.drinkId) === 'hot') {
      hotCups += n
      hotScore += o.overall * n
    } else {
      iceCups += n
      iceScore += o.overall * n
    }
    revenue += o.price * n
    cost += o.cost * n
    scoreSum += o.overall * n
    const d = (perDrink[o.drinkId] ??= { name: o.drinkName, cups: 0, revenue: 0, scoreSum: 0 })
    d.name = o.drinkName
    d.cups += n
    d.revenue += o.price * n
    d.scoreSum += o.overall * n
  }
  const st = s.stats
  const cups = cupsOf(s.orders)
  const rushCups = cupsOf(s.orders.filter((o) => o.rush))
  return {
    ...meta,
    visitors: st.joinedWalk + st.joinedFame + st.joinedRegular + st.joinedRecruit,
    cups,
    revenue,
    cost,
    profit: revenue - cost,
    salary: fees.salary,
    rent: fees.rent,
    promo: fees.promo ?? 0,
    net: netProfit(revenue, cost, fees),
    complaints,
    ...(s.dayType ? { dayType: s.dayType, rushCups } : {}),
    ...(s.factoryDay ? { factoryDay: s.factoryDay, rushCups, bulkCups: cupsOf(s.orders.filter((o) => o.qty)), bigOrder: Math.max(0, ...s.orders.map((o) => o.qty ?? 1)) } : {}),
    iceCups,
    iceScore,
    hotCups,
    hotScore,
    margin: revenue > 0 ? (revenue - cost) / revenue : 0,
    averageScore: cups > 0 ? scoreSum / cups : 0,
    abandoned: st.abandoned,
    noBuy: st.noBuy,
    perDrink,
  }
}

/** 加進歷史並編號；月份與上一筆不同時，視為新的一個遊戲月。 */
export function appendRecord(history: readonly DayRecord[], rec: Omit<DayRecord, 'dayIndex' | 'monthIndex'>): DayRecord[] {
  const last = history[history.length - 1]
  const monthIndex = !last ? 1 : last.month === rec.month ? last.monthIndex : last.monthIndex + 1
  return [...history, { ...rec, dayIndex: (last?.dayIndex ?? 0) + 1, monthIndex }]
}

/** 當月營業額：與最後一筆同一遊戲月的營收加總。 */
export function currentMonthRevenue(history: readonly DayRecord[]): number {
  const last = history[history.length - 1]
  if (!last) return 0
  return history.filter((r) => r.monthIndex === last.monthIndex).reduce((a, r) => a + r.revenue, 0)
}

/** 銷量前三名（杯數相同時，營收高者在前）。 */
export function topDrinks(perDrink: Record<string, DrinkDayStat>, n = 3): (DrinkDayStat & { drinkId: string })[] {
  return Object.entries(perDrink)
    .map(([drinkId, d]) => ({ drinkId, ...d }))
    .sort((a, b) => b.cups - a.cups || b.revenue - a.revenue)
    .slice(0, n)
}

export interface ProgressItem {
  key: 'monthRevenue' | 'fame' | 'reputation' | 'cleanliness'
  label: string
  current: number
  target: number
  /** 達標；cleanliness 尚無系統時為 null（暫不計入） */
  done: boolean | null
}

export interface LevelProgress {
  /** 目標等級；已是最高等級為 null */
  nextLevel: number | null
  items: ProgressItem[]
  /** 所有可計算的項目都達標 */
  ready: boolean
}

/** 升級目標進度。清潔度系統尚未做，傳入 null 時該項標示為未計。 */
export function levelProgress(
  level: number,
  state: { monthRevenue: number; fame: number; reputation: number; cleanliness: number | null },
): LevelProgress {
  const next = level + 1
  const req = level >= MAX_LEVEL ? undefined : LEVEL_REQUIREMENTS[next]
  if (!req) return { nextLevel: null, items: [], ready: false }
  const items: ProgressItem[] = [
    { key: 'monthRevenue', label: '當月營業額', current: state.monthRevenue, target: req.monthRevenue, done: state.monthRevenue >= req.monthRevenue },
    { key: 'fame', label: '知名度', current: state.fame, target: req.fame, done: state.fame >= req.fame },
    { key: 'reputation', label: '口碑', current: state.reputation, target: req.reputation, done: state.reputation >= req.reputation },
  ]
  if (req.cleanliness !== null) {
    items.push({
      key: 'cleanliness',
      label: '清潔度',
      current: state.cleanliness ?? 0,
      target: req.cleanliness,
      done: state.cleanliness === null ? null : state.cleanliness >= req.cleanliness,
    })
  }
  return { nextLevel: next, items, ready: items.every((i) => i.done !== false) }
}

export interface TrendPoint {
  dayIndex: number
  label: string
  revenue: number
  /** 沒賣出的日子為 null（圖上斷線） */
  averageScore: number | null
}

/** 最近 days 天的營收與評價趨勢。 */
export function trend(history: readonly DayRecord[], days = TREND_DAYS): TrendPoint[] {
  return history.slice(-days).map((r) => ({
    dayIndex: r.dayIndex,
    label: `${r.month}/${r.day}`,
    revenue: r.revenue,
    averageScore: r.cups > 0 ? r.averageScore : null,
  }))
}

export interface DrinkSales {
  drinkId: string
  name: string
  cups: number
  revenue: number
  averageScore: number
}

/** 最近 days 天各飲料銷量（杯數多者在前）。 */
export function drinkSales(history: readonly DayRecord[], days = TREND_DAYS): DrinkSales[] {
  const acc = new Map<string, DrinkDayStat>()
  for (const r of history.slice(-days)) {
    for (const [id, d] of Object.entries(r.perDrink)) {
      const t = acc.get(id) ?? { name: d.name, cups: 0, revenue: 0, scoreSum: 0 }
      t.name = d.name
      t.cups += d.cups
      t.revenue += d.revenue
      t.scoreSum += d.scoreSum
      acc.set(id, t)
    }
  }
  return [...acc.entries()]
    .map(([drinkId, d]) => ({ drinkId, name: d.name, cups: d.cups, revenue: d.revenue, averageScore: d.cups > 0 ? d.scoreSum / d.cups : 0 }))
    .sort((a, b) => b.cups - a.cups || b.revenue - a.revenue)
}
