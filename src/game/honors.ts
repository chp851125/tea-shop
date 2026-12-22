import { ACHIEVEMENTS, type AchievementDef, type AchieveRule } from '../data/achievements'
import { EVENT_CASH_SCALE } from '../data/events'
import { START_DISTRICT, type DistrictId } from '../data/districts'
import {
  ANNUAL,
  ANNUAL_MIN_DAYS,
  ANNUAL_NAMES,
  CONTESTS,
  CREATIVE_AWARD,
  MONTH_FIRST_REWARD,
  MONTH_MIN_DAYS,
  NO_REWARD,
  RIVALS,
  ZERO_COMPLAINT_MIN_CUPS,
  ZERO_COMPLAINT_MIN_DAYS,
  type ContestDef,
  type Reward,
} from '../data/honors'
import { MONTH_TRAFFIC } from '../data/business'
import { MAX_LEVEL } from '../data/levels'
import { CLASSIC_RECIPES } from '../data/recipes'
import { STAFF_MAX_LEVEL } from '../data/staff'
import { DAYS_IN_MONTH } from './calendar'
import { checkCreative } from './creative'
import type { Drink } from './drinks'
import type { HiredStaff } from './interview'
import type { DayRecord } from './report'
import { nameOf } from './staff'

// 月排行、比賽、年度獎、成就。全是與 React 無關的純函式，狀態可序列化。
// 每天打烊後呼叫一次 settleDay：累計計數 → 月底結算排行 → 比賽與年度獎 → 判定成就。

// ---------- 狀態 ----------

/** 發生的時間：第幾個營業日與當天的月／日。 */
export interface Stamp {
  dayIndex: number
  month: number
  day: number
}

export interface MonthStat {
  revenue: number
  cups: number
  /** 平均評價 0–10 */
  avg: number
}

/** 一個月的排行（與對手店比；以營業額定名次）。 */
export interface MonthBoard {
  monthIndex: number
  month: number
  stamp: Stamp
  player: MonthStat
  rival: MonthStat
  rank: 1 | 2
  /** 在哪一區（舊存檔沒有 = 住宅區） */
  district?: DistrictId
  /** 當月客訴數；舊存檔沒有紀錄為 null */
  complaints: number | null
}

/** 比賽或年度獎的結果。 */
export interface ContestResult {
  kind: 'contest' | 'annual'
  /** CONTESTS 的 id，或 ANNUAL_NAMES 的鍵 */
  id: string
  /** 第幾個遊戲年（1 起算） */
  year: number
  stamp: Stamp
  /** 冠軍／得獎 */
  won: boolean
  playerScore?: number
  rivalScore?: number
  /** 結果說明（一行） */
  note: string
}

export interface HonorState {
  /** 已達成的成就 id → 達成時間 */
  unlocked: Record<string, Stamp>
  /** 月排行紀錄（舊的在前） */
  boards: MonthBoard[]
  /** 比賽與年度獎的歷屆結果 */
  results: ContestResult[]
  /** 目前連續幾個月排行第一，與歷史最長 */
  streak: number
  bestStreak: number
  /** 撐過的重大事件種類（事件 id） */
  majorKinds: string[]
  /** 已領過創意獎的飲料 id */
  creativeDrinks: string[]
  /** 累計零客訴月 */
  zeroMonths: number
  /** 已結算到第幾個遊戲月（monthIndex） */
  settledMonth: number
  /** 換區前累計賣出的杯數與營業額（換區後歷史紀錄重來，成就仍接著算；沒換過區沒有這欄） */
  carried?: { cups: number; revenue: number; days?: number }
  /** 文教區累計（成就用）：放學時段單日最多杯、考試週杯數、寒暑假營業額、銅板價單日最多杯 */
  school?: SchoolStats
  /** 工業區累計（成就用）：交接班單日最多杯、團購單日最多杯、最大一單、趕工期杯數 */
  factory?: FactoryStats
  /** 飲料大賽紀錄（沒參加過沒有這欄） */
  grand?: GrandRecord
}

export interface GrandRecord {
  attempts: number
  wins: number
  /** 四回合總分的最佳成績 */
  bestTotal: number
  firstWin?: Stamp
}

export interface FactoryStats {
  shiftBest: number
  bulkBest: number
  bigOrder: number
  overtimeCups: number
}

const NO_FACTORY: FactoryStats = { shiftBest: 0, bulkBest: 0, bigOrder: 0, overtimeCups: 0 }

function addFactoryDay(prev: FactoryStats, r: DayRecord): FactoryStats {
  return {
    shiftBest: Math.max(prev.shiftBest, r.rushCups ?? 0),
    bulkBest: Math.max(prev.bulkBest, r.bulkCups ?? 0),
    bigOrder: Math.max(prev.bigOrder, r.bigOrder ?? 0),
    overtimeCups: prev.overtimeCups + (r.factoryDay === 'overtime' ? r.cups : 0),
  }
}

export interface SchoolStats {
  rushBest: number
  examCups: number
  vacationRevenue: number
  coinBest: number
}

/** 銅板價：當天平均每杯售價不超過這個數 */
export const COIN_PRICE = 45

const NO_SCHOOL: SchoolStats = { rushBest: 0, examCups: 0, vacationRevenue: 0, coinBest: 0 }

function addSchoolDay(prev: SchoolStats, r: DayRecord): SchoolStats {
  const coin = r.cups > 0 && r.revenue / r.cups <= COIN_PRICE ? r.cups : 0
  return {
    rushBest: Math.max(prev.rushBest, r.rushCups ?? 0),
    examCups: prev.examCups + (r.dayType === 'exam' ? r.cups : 0),
    vacationRevenue: prev.vacationRevenue + (r.dayType === 'vacation' ? r.revenue : 0),
    coinBest: Math.max(prev.coinBest, coin),
  }
}

export function newHonors(): HonorState {
  return { unlocked: {}, boards: [], results: [], streak: 0, bestStreak: 0, majorKinds: [], creativeDrinks: [], zeroMonths: 0, settledMonth: 0 }
}

/** 舊存檔沒有這份資料：已經過完的月份不補算排行與比賽，只從接下來開始。 */
export function legacyHonors(history: readonly DayRecord[]): HonorState {
  const due = monthsDue(history, 0)
  return { ...newHonors(), settledMonth: due.length > 0 ? due[due.length - 1] : 0 }
}

// ---------- 對手店（由月份編號決定，不用存檔） ----------

/** 字串雜湊成 0–1 的固定亂數：同一個月、同一場比賽，對手的表現永遠一樣。 */
function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

const wobble = (key: string) => hash01(key) * 2 - 1
const round1 = (v: number) => Math.round(v * 10) / 10

/** 對手店某個遊戲月的表現。 */
export function rivalMonth(districtId: DistrictId, monthIndex: number, month: number): MonthStat {
  const r = RIVALS[districtId]
  const season = r.monthMult?.[month] ?? 1
  const base = Math.min(r.maxRevenue, r.baseRevenue * Math.pow(1 + r.growth, monthIndex - 1))
  const revenue = Math.round((base * (MONTH_TRAFFIC[month] ?? 1) * season * (1 + r.noise * wobble(`${districtId}:rev:${monthIndex}`))) / 100) * 100
  const avg = round1(Math.min(r.maxScore, r.baseScore + r.scoreGrowth * (monthIndex - 1)) + 0.3 * wobble(`${districtId}:avg:${monthIndex}`))
  return { revenue, cups: Math.round(revenue / r.avgPrice), avg }
}

/** 對手店某個遊戲月的口碑。 */
export function rivalReputation(districtId: DistrictId, monthIndex: number): number {
  const r = RIVALS[districtId]
  return Math.round(Math.min(r.maxRep, r.baseRep + r.repGrowth * (monthIndex - 1)))
}

/** 對手在某場比賽的分數。 */
export function rivalContestScore(def: ContestDef, year: number): number {
  const v = Math.min(def.rival.max, def.rival.base + def.rival.perYear * (year - 1)) + def.rival.noise * wobble(`${def.id}:${year}`)
  return round1(v)
}

// ---------- 小工具 ----------

export const yearOf = (monthIndex: number) => Math.floor((monthIndex - 1) / 12) + 1

export function scaleReward(r: Reward, level: number): Reward {
  const k = EVENT_CASH_SCALE[level] ?? 1
  return { cash: Math.round(r.cash * k), fame: Math.round(r.fame * k), rep: r.rep }
}

const addReward = (a: Reward, b: Reward): Reward => ({ cash: a.cash + b.cash, fame: a.fame + b.fame, rep: a.rep + b.rep })
export const isEmptyReward = (r: Reward) => r.cash === 0 && r.fame === 0 && r.rep === 0

export function rewardText(r: Reward): string {
  const parts: string[] = []
  if (r.cash) parts.push(`獎金 $${r.cash.toLocaleString('en-US')}`)
  if (r.fame) parts.push(`知名度 +${r.fame}`)
  if (r.rep) parts.push(`口碑 +${r.rep}`)
  return parts.join('、')
}

const stampOf = (r: DayRecord): Stamp => ({ dayIndex: r.dayIndex, month: r.month, day: r.day })
const sum = (recs: readonly DayRecord[], f: (r: DayRecord) => number) => recs.reduce((a, r) => a + f(r), 0)

/** 這些天的平均評價（依杯數加權）。 */
function avgOf(recs: readonly DayRecord[]): number {
  const cups = sum(recs, (r) => r.cups)
  return cups > 0 ? sum(recs, (r) => r.averageScore * r.cups) / cups : 0
}

/** 還沒結算、而且已經結束的遊戲月編號。最後一筆是該月最後一天，才算這個月結束。 */
function monthsDue(history: readonly DayRecord[], settled: number): number[] {
  const last = history[history.length - 1]
  if (!last) return []
  const upto = last.day >= DAYS_IN_MONTH[last.month - 1] ? last.monthIndex : last.monthIndex - 1
  const out: number[] = []
  for (let k = settled + 1; k <= upto; k++) out.push(k)
  return out
}

// ---------- 比賽 ----------

type Entry = { ok: true; score: number; note: string } | { ok: false; why: string }

/** 評比期間內的紀錄：最近 N 個遊戲月（N = 期間月數）裡，月份在期間內的天數。 */
function windowRecords(history: readonly DayRecord[], monthIndex: number, def: ContestDef): DayRecord[] {
  const len = def.months.length
  return history.filter((r) => r.monthIndex > monthIndex - len && r.monthIndex <= monthIndex && def.months.includes(r.month))
}

function entryScore(def: ContestDef, recs: readonly DayRecord[], drinks: readonly Drink[]): Entry {
  if (def.judge === 'creative') {
    let best: { name: string; avg: number } | undefined
    for (const d of drinks) {
      if (d.ratingCount <= 0 || !checkCreative(d).ok) continue
      const avg = d.ratingSum / d.ratingCount
      if (!best || avg > best.avg) best = { name: d.name, avg }
    }
    if (!best) return { ok: false, why: '沒有得過創意獎的飲料' }
    return { ok: true, score: round1(best.avg * 10), note: `參賽飲料「${best.name}」，平均 ${best.avg.toFixed(1)} 分` }
  }
  if (recs.length < def.minDays) return { ok: false, why: `評比期間只營業 ${recs.length} 天（要至少 ${def.minDays} 天）` }
  if (def.judge === 'ice' || def.judge === 'hot') {
    const cupsKey = def.judge === 'ice' ? 'iceCups' : 'hotCups'
    const scoreKey = def.judge === 'ice' ? 'iceScore' : 'hotScore'
    const cups = sum(recs, (r) => r[cupsKey] ?? 0)
    const label = def.judge === 'ice' ? '冰飲' : '熱飲'
    if (cups < (def.minCups ?? 0)) return { ok: false, why: `只賣出 ${cups} 杯${label}（要至少 ${def.minCups} 杯）` }
    const avg = sum(recs, (r) => r[scoreKey] ?? 0) / cups
    const bonus = Math.min(def.volumeCap ?? 0, cups / (def.volumeDiv ?? 1))
    return { ok: true, score: round1(avg * 10 + bonus), note: `${label} ${cups} 杯，平均 ${avg.toFixed(1)} 分` }
  }
  if (def.judge === 'hygiene') {
    const days = recs.filter((r) => r.clean !== undefined)
    if (days.length < def.minDays) return { ok: false, why: '評比期間沒有足夠的清潔度紀錄' }
    const avg = sum(days, (r) => r.clean ?? 0) / days.length
    return { ok: true, score: round1(avg), note: `期間平均清潔度 ${avg.toFixed(0)}` }
  }
  // service：放棄排隊率、客訴、平均評價
  const visitors = sum(recs, (r) => r.visitors)
  const cups = sum(recs, (r) => r.cups)
  if (visitors <= 0 || cups <= 0) return { ok: false, why: '評比期間沒有客人' }
  const abandonRate = sum(recs, (r) => r.abandoned) / visitors
  const complaints = sum(recs, (r) => r.complaints ?? 0)
  const avg = avgOf(recs)
  const score = 60 * (1 - Math.min(1, abandonRate * 2.5)) + avg * 4 - Math.min(15, (complaints / cups) * 100 * 1.5)
  return { ok: true, score: round1(Math.max(0, score)), note: `等太久離開 ${(abandonRate * 100).toFixed(0)}%、客訴 ${complaints} 件、平均 ${avg.toFixed(1)} 分` }
}

// ---------- 年度獎 ----------

interface Awarded {
  result?: ContestResult
  reward: Reward
  absent?: string
}

function settleAnnual(monthIndex: number, history: readonly DayRecord[], c: DayContext, stamp: Stamp): Awarded[] {
  const year = yearOf(monthIndex)
  const recs = history.filter((r) => r.monthIndex > monthIndex - 12 && r.monthIndex <= monthIndex)
  if (recs.length < ANNUAL_MIN_DAYS) {
    return [{ reward: NO_REWARD, absent: `年度獎：今年只營業 ${recs.length} 天（要至少 ${ANNUAL_MIN_DAYS} 天），沒有頒獎` }]
  }
  const out: Awarded[] = []
  const cups = sum(recs, (r) => r.cups)
  const avg = avgOf(recs)
  const make = (id: string, won: boolean, note: string, extra?: Partial<ContestResult>): ContestResult => ({ kind: 'annual', id, year, stamp, won, note, ...extra })

  // 人氣飲料獎
  const per = new Map<string, { name: string; cups: number }>()
  for (const r of recs) {
    for (const [id, d] of Object.entries(r.perDrink)) {
      const t = per.get(id) ?? { name: d.name, cups: 0 }
      t.name = c.drinks.find((x) => x.id === id)?.name ?? d.name
      t.cups += d.cups
      per.set(id, t)
    }
  }
  const top = [...per.values()].sort((a, b) => b.cups - a.cups)[0]
  if (top && top.cups >= ANNUAL.popular.minCups) {
    out.push({ result: make('popular', true, `「${top.name}」今年賣出 ${top.cups} 杯，是客人最愛`), reward: ANNUAL.popular.reward })
  } else out.push({ reward: NO_REWARD, absent: `人氣飲料獎：今年沒有飲料賣到 ${ANNUAL.popular.minCups} 杯` })

  // 最佳店員獎
  const star = [...c.staff].sort((a, b) => b.level - a.level || b.exp - a.exp)[0]
  if (star && star.level >= ANNUAL.bestStaff.minLevel) {
    out.push({ result: make('bestStaff', true, `${nameOf(star.id)}（熟練等級 ${star.level}）是今年最佳店員`), reward: ANNUAL.bestStaff.reward })
  } else out.push({ reward: NO_REWARD, absent: `最佳店員獎：沒有員工到熟練等級 ${ANNUAL.bestStaff.minLevel}` })

  // 雜誌推薦
  const m = ANNUAL.magazine
  if (avg >= m.minAvg && c.reputation >= m.minRep && c.fame >= m.minFame && cups >= m.minCups) {
    out.push({ result: make('magazine', true, `平均 ${avg.toFixed(1)} 分、口碑 ${Math.round(c.reputation)}，被美食雜誌選為推薦小店`), reward: m.reward })
  } else {
    out.push({ reward: NO_REWARD, absent: `雜誌推薦：要平均 ${m.minAvg} 分、口碑 ${m.minRep}、知名度 ${m.minFame}、賣 ${m.minCups} 杯（今年 ${avg.toFixed(1)} 分、口碑 ${Math.round(c.reputation)}、知名度 ${Math.round(c.fame)}、${cups} 杯）` })
  }

  // 年度最佳店鋪：與對手比營收、平均評價、年底口碑，贏兩項以上
  const months = [...new Set(recs.map((r) => r.monthIndex))]
  const rivals = months.map((k) => rivalMonth(c.districtId, k, recs.find((r) => r.monthIndex === k)!.month))
  const rivalRevenue = rivals.reduce((a, r) => a + r.revenue, 0)
  const rivalCups = rivals.reduce((a, r) => a + r.cups, 0)
  const rivalAvg = rivalCups > 0 ? rivals.reduce((a, r) => a + r.avg * r.cups, 0) / rivalCups : 0
  const rivalRep = rivalReputation(c.districtId, monthIndex)
  const revenue = sum(recs, (r) => r.revenue)
  const wins = [revenue > rivalRevenue, avg > rivalAvg, c.reputation > rivalRep]
  const n = wins.filter(Boolean).length
  const won = n >= 2
  out.push({
    result: make('bestShop', won, `${ANNUAL_NAMES.bestShop.name}：營收 ${wins[0] ? '勝' : '敗'}、評價 ${wins[1] ? '勝' : '敗'}、口碑 ${wins[2] ? '勝' : '敗'}（對手店「${RIVALS[c.districtId].name}」營收 $${rivalRevenue.toLocaleString('en-US')}、${rivalAvg.toFixed(1)} 分、口碑 ${rivalRep}）`, {
      playerScore: n,
      rivalScore: 3 - n,
    }),
    reward: won ? ANNUAL.bestShop.reward : NO_REWARD,
  })
  return out
}

// ---------- 每天打烊的結算 ----------

export interface DayContext {
  districtId: DistrictId
  /** 之前通關過的地區（目前這區到 LV5 由 level 判斷） */
  cleared?: readonly DistrictId[]
  /** 已含今天的紀錄 */
  history: readonly DayRecord[]
  /** 已含今天評分的飲料 */
  drinks: readonly Drink[]
  staff: readonly HiredStaff[]
  level: number
  fame: number
  reputation: number
  /** 配方冊裡的經典配方數 */
  bookSize: number
  /** 今天真的發生（沒被擋下）的重大事件 id */
  majorHit?: string
}

/** 月結算的內容：月排行、比賽與年度獎的結果、這次沒參賽的原因、創意獎。 */
export interface HonorReport {
  /** 結算的是哪個月 */
  month: number
  boards: MonthBoard[]
  results: ContestResult[]
  /** 沒有參賽或沒得獎的說明 */
  absent: string[]
  /** 本次拿到的獎勵總和（已依等級放大） */
  reward: Reward
}

export interface DaySettle {
  honors: HonorState
  /** 一般通知（成就、創意獎、重大事件） */
  notes: string[]
  /** 本次所有獎勵的總和（已放大），由呼叫端入帳 */
  reward: Reward
  /** 有月結算內容時才有（顯示月結視窗） */
  report: HonorReport | null
}

const unique = (a: readonly string[], v: string) => (a.includes(v) ? [...a] : [...a, v])

/** 每天打烊後呼叫一次。回傳新狀態、通知、獎勵，月底另有月結內容。 */
export function settleDay(prev: HonorState, c: DayContext): DaySettle {
  const last = c.history[c.history.length - 1]
  if (!last) return { honors: prev, notes: [], reward: NO_REWARD, report: null }
  const stamp = stampOf(last)
  let h: HonorState = { ...prev }
  const notes: string[] = []
  let reward = NO_REWARD

  if (c.districtId === 'school' && last.dayType) h = { ...h, school: addSchoolDay(h.school ?? NO_SCHOOL, last) }
  if (c.districtId === 'industrial' && last.factoryDay) h = { ...h, factory: addFactoryDay(h.factory ?? NO_FACTORY, last) }

  // 撐過的重大事件
  if (c.majorHit && !h.majorKinds.includes(c.majorHit)) h = { ...h, majorKinds: unique(h.majorKinds, c.majorHit) }

  // 創意獎：單杯飲料達到條件，每杯領一次
  for (const d of c.drinks) {
    if (h.creativeDrinks.includes(d.id) || d.ratingCount <= 0 || !checkCreative(d).ok) continue
    h = { ...h, creativeDrinks: [...h.creativeDrinks, d.id] }
    const r = scaleReward(CREATIVE_AWARD, c.level)
    reward = addReward(reward, r)
    notes.push(`💡 創意獎！「${d.name}」同時滿足創意條件（${rewardText(r)}）`)
  }

  // 月底結算：排行、比賽、年度獎
  const report: HonorReport = { month: last.month, boards: [], results: [], absent: [], reward: NO_REWARD }
  for (const k of monthsDue(c.history, h.settledMonth)) {
    const recs = c.history.filter((r) => r.monthIndex === k)
    h = { ...h, settledMonth: k }
    if (recs.length === 0) continue
    const month = recs[recs.length - 1].month
    report.month = month
    const year = yearOf(k)
    const kStamp = stampOf(recs[recs.length - 1])

    // 月排行
    if (recs.length >= MONTH_MIN_DAYS) {
      const cups = sum(recs, (r) => r.cups)
      const player: MonthStat = { revenue: sum(recs, (r) => r.revenue), cups, avg: round1(avgOf(recs)) }
      const rival = rivalMonth(c.districtId, k, month)
      const rank: 1 | 2 = player.revenue > rival.revenue ? 1 : 2
      const known = recs.every((r) => r.complaints !== undefined)
      const complaints = known ? sum(recs, (r) => r.complaints ?? 0) : null
      const board: MonthBoard = { monthIndex: k, month, stamp: kStamp, player, rival, rank, complaints, district: c.districtId }
      h = { ...h, boards: [...h.boards, board] }
      report.boards.push(board)
      if (rank === 1) {
        const streak = h.streak + 1
        h = { ...h, streak, bestStreak: Math.max(h.bestStreak, streak) }
        const r = scaleReward(MONTH_FIRST_REWARD, c.level)
        reward = addReward(reward, r)
        report.reward = addReward(report.reward, r)
      } else h = { ...h, streak: 0 }
      if (known && complaints === 0 && recs.length >= ZERO_COMPLAINT_MIN_DAYS && cups >= ZERO_COMPLAINT_MIN_CUPS) h = { ...h, zeroMonths: h.zeroMonths + 1 }
    }

    // 比賽：最後一個評比月結束時結算
    for (const def of CONTESTS) {
      if (def.months[def.months.length - 1] !== month) continue
      const e = entryScore(def, windowRecords(c.history, k, def), c.drinks)
      if (!e.ok) {
        report.absent.push(`${def.name}：沒有參賽，${e.why}`)
        continue
      }
      const rivalScore = rivalContestScore(def, year)
      const won = e.score > rivalScore
      const r = scaleReward(won ? def.champion : def.runnerUp, c.level)
      reward = addReward(reward, r)
      report.reward = addReward(report.reward, r)
      const res: ContestResult = {
        kind: 'contest',
        id: def.id,
        year,
        stamp: kStamp,
        won,
        playerScore: e.score,
        rivalScore,
        note: `${e.note}；${won ? '冠軍' : '亞軍'}（對手店「${RIVALS[c.districtId].name}」${rivalScore} 分）`,
      }
      h = { ...h, results: [...h.results, res] }
      report.results.push(res)
    }

    // 年度獎：12 月底
    if (month === 12) {
      for (const a of settleAnnual(k, c.history, c, kStamp)) {
        if (a.absent) report.absent.push(a.absent)
        if (!a.result) continue
        const r = scaleReward(a.reward, c.level)
        reward = addReward(reward, r)
        report.reward = addReward(report.reward, r)
        h = { ...h, results: [...h.results, a.result] }
        report.results.push(a.result)
      }
    }
  }

  // 成就
  const snap = snapshotOf(h, c)
  const fresh = ACHIEVEMENTS.filter((a) => !a.locked && !h.unlocked[a.id] && ruleMet(a.rule, snap))
  if (fresh.length > 0) {
    h = { ...h, unlocked: { ...h.unlocked, ...Object.fromEntries(fresh.map((a) => [a.id, stamp])) } }
    for (const a of fresh) notes.push(`🏅 成就達成：${a.icon}「${a.name}」`)
  }
  const hasReport = report.boards.length > 0 || report.results.length > 0 || report.absent.length > 0
  return { honors: h, notes, reward, report: hasReport ? report : null }
}

// ---------- 成就判定 ----------

/** 直接達成指定成就（不在每天打烊時判定的那些）；已達成的不重複。 */
export function unlockAchievements(h: HonorState, ids: readonly string[], stamp: Stamp): { honors: HonorState; notes: string[] } {
  const fresh = ACHIEVEMENTS.filter((a) => ids.includes(a.id) && !h.unlocked[a.id])
  if (fresh.length === 0) return { honors: h, notes: [] }
  return {
    honors: { ...h, unlocked: { ...h.unlocked, ...Object.fromEntries(fresh.map((a) => [a.id, stamp])) } },
    notes: fresh.map((a) => `🏅 成就達成：${a.icon}「${a.name}」`),
  }
}

export interface Snapshot {
  totalCups: number
  totalRevenue: number
  fame: number
  reputation: number
  level: number
  recipes: number
  staffMax: number
  rankFirst: number
  bestStreak: number
  creative: number
  zeroMonths: number
  majorKinds: readonly string[]
  contestWins: ReadonlySet<string>
  bestShopWins: number
  /** 通關過（到過 LV5）的地區 */
  cleared: ReadonlySet<string>
  /** 拿過月排行第一的地區 */
  firstIn: ReadonlySet<string>
  school: SchoolStats
  factory: FactoryStats
  grandWins: number
}

export function snapshotOf(h: HonorState, c: Pick<DayContext, 'districtId' | 'cleared' | 'history' | 'staff' | 'level' | 'fame' | 'reputation' | 'bookSize'>): Snapshot {
  return {
    totalCups: (h.carried?.cups ?? 0) + sum(c.history, (r) => r.cups),
    totalRevenue: (h.carried?.revenue ?? 0) + sum(c.history, (r) => r.revenue),
    fame: c.fame,
    reputation: c.reputation,
    level: c.level,
    recipes: c.bookSize,
    staffMax: c.staff.filter((s) => s.level >= STAFF_MAX_LEVEL).length,
    rankFirst: h.boards.filter((b) => b.rank === 1).length,
    bestStreak: h.bestStreak,
    creative: h.creativeDrinks.length,
    zeroMonths: h.zeroMonths,
    majorKinds: h.majorKinds,
    contestWins: new Set(h.results.filter((r) => r.kind === 'contest' && r.won).map((r) => r.id)),
    bestShopWins: h.results.filter((r) => r.id === 'bestShop' && r.won).length,
    school: h.school ?? NO_SCHOOL,
    factory: h.factory ?? NO_FACTORY,
    grandWins: h.grand?.wins ?? 0,
    cleared: new Set([...(c.cleared ?? []), ...(c.level >= MAX_LEVEL ? [c.districtId] : [])]),
    firstIn: new Set(h.boards.filter((b) => b.rank === 1).map((b) => b.district ?? START_DISTRICT)),
  }
}


/** 規則目前的進度（目前值 / 目標）；沒有數字進度的規則回傳 null。 */
export function ruleProgress(rule: AchieveRule, s: Snapshot): { cur: number; target: number } | null {
  switch (rule.type) {
    case 'rankFirst': return { cur: s.rankFirst, target: rule.count }
    case 'rankStreak': return { cur: s.bestStreak, target: rule.count }
    case 'creative': return { cur: s.creative, target: rule.count }
    case 'totalCups': return { cur: s.totalCups, target: rule.count }
    case 'totalRevenue': return { cur: s.totalRevenue, target: rule.count }
    case 'reputation': return { cur: s.reputation, target: rule.value }
    case 'fame': return { cur: s.fame, target: rule.value }
    case 'recipes': return { cur: s.recipes, target: rule.count === 'all' ? CLASSIC_RECIPES.length : rule.count }
    case 'staffMax': return { cur: s.staffMax, target: rule.count }
    case 'zeroComplaint': return { cur: s.zeroMonths, target: rule.count }
    case 'majorKinds': return { cur: s.majorKinds.length, target: rule.count }
    case 'schoolStat': return { cur: s.school[rule.key], target: rule.count }
    case 'factoryStat': return { cur: s.factory[rule.key], target: rule.count }
    default: return null
  }
}

export function ruleMet(rule: AchieveRule, s: Snapshot): boolean {
  switch (rule.type) {
    case 'contestWin': return s.contestWins.has(rule.contest)
    case 'bestShopWin': return s.bestShopWins > 0
    case 'majorKind': return s.majorKinds.includes(rule.id)
    case 'districtMaster': return s.cleared.has(rule.district) && s.firstIn.has(rule.district)
    case 'grandContest': return s.grandWins > 0
    default: {
      const p = ruleProgress(rule, s)
      return p !== null && p.cur >= p.target
    }
  }
}

export const achievementCounts = (h: HonorState): { done: number; open: number } => {
  const open = ACHIEVEMENTS.filter((a) => !a.locked)
  return { done: open.filter((a) => h.unlocked[a.id]).length, open: open.length }
}

export const stampText = (s: Stamp) => `第 ${s.dayIndex} 天（${s.month}/${s.day}）`

export type { AchievementDef }
