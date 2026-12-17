import {
  TREND_ANNOUNCE_DAYS,
  TREND_CATEGORY_LEVEL,
  TREND_COOLDOWN_DAYS,
  TREND_DAILY_CHANCE,
  TREND_FIRST_QUIET_DAYS,
  TREND_MAX_DAYS,
  TREND_MIN_DAYS,
  TREND_NAMES,
} from '../data/trends'
import type { DrinkCategory } from './drinks'
import type { Rng } from './scoring'

// 流行風潮：某類飲料爆紅數週，開始前先預告。與 React 無關的純函式。
// 日序（day）= 已打烊的天數（= history.length），也就是「今天」的 0 起算編號。

export interface ActiveTrend {
  category: DrinkCategory
  /** 第一個爆紅日（含） */
  startDay: number
  /** 最後一個爆紅日（含） */
  endDay: number
}

export interface TrendState {
  /** 預告中或進行中的風潮；沒有為 null */
  active: ActiveTrend | null
  /** 這天之前不會出現新的預告 */
  quietUntil: number
}

export type TrendEvent = 'announce' | 'start' | 'end'

export function newTrend(): TrendState {
  return { active: null, quietUntil: TREND_FIRST_QUIET_DAYS }
}

export type TrendPhase = { kind: 'none' } | { kind: 'announced'; trend: ActiveTrend; daysToStart: number } | { kind: 'running'; trend: ActiveTrend; daysLeft: number }

export function trendPhase(state: TrendState, day: number): TrendPhase {
  const t = state.active
  if (!t || day > t.endDay) return { kind: 'none' }
  if (day < t.startDay) return { kind: 'announced', trend: t, daysToStart: t.startDay - day }
  return { kind: 'running', trend: t, daysLeft: t.endDay - day + 1 }
}

/** 今天正在爆紅的類別；沒有回傳 undefined。 */
export function runningTrend(state: TrendState, day: number): DrinkCategory | undefined {
  const p = trendPhase(state, day)
  return p.kind === 'running' ? p.trend.category : undefined
}

/**
 * 換到新的一天（day 為即將開始的那天）時推進風潮：結束舊的、抽出新的預告。
 * 回傳新狀態與當天發生的事件（預告 / 開始 / 結束；可能同時有結束與無，最多一個預告）。
 */
export function advanceTrend(state: TrendState, day: number, level: number, rng: Rng): { state: TrendState; events: { event: TrendEvent; category: DrinkCategory }[] } {
  const events: { event: TrendEvent; category: DrinkCategory }[] = []
  let next = state
  const old = state.active
  if (old && day > old.endDay) {
    events.push({ event: 'end', category: old.category })
    next = { active: null, quietUntil: day + TREND_COOLDOWN_DAYS }
  }
  if (!next.active && day >= next.quietUntil && rng() < TREND_DAILY_CHANCE) {
    const pool = (Object.keys(TREND_CATEGORY_LEVEL) as DrinkCategory[]).filter((c) => TREND_CATEGORY_LEVEL[c] <= level)
    const category = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
    const startDay = day + TREND_ANNOUNCE_DAYS
    const len = TREND_MIN_DAYS + Math.floor(rng() * (TREND_MAX_DAYS - TREND_MIN_DAYS + 1))
    next = { ...next, active: { category, startDay, endDay: startDay + len - 1 } }
    events.push({ event: 'announce', category })
  } else if (next.active && next.active.startDay === day) {
    events.push({ event: 'start', category: next.active.category })
  }
  return { state: next, events }
}

export function trendMessage(event: TrendEvent, category: DrinkCategory, t?: ActiveTrend): string {
  const name = TREND_NAMES[category]
  if (event === 'announce') return `風潮預告：${TREND_NAMES[category]}類即將爆紅（約 ${TREND_ANNOUNCE_DAYS} 天後開始，持續約 ${t ? t.endDay - t.startDay + 1 : '?'} 天），可以先備好相關飲料`
  if (event === 'start') return `流行風潮開始：${name}類爆紅！有上架這類飲料，人潮與銷量都會增加`
  return `流行風潮結束：${name}類熱潮退了`
}
