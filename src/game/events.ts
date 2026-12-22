import { EVENTS, EVENT_CASH_SCALE, EVENT_QUIET_DAYS, INSURANCE_LOSS_MULT, type EventDef, type EventEffect } from '../data/events'
import type { DistrictId } from '../data/districts'
import { MAINTENANCE } from '../data/marketing'
import type { Weather } from '../data/weather'
import type { DayType } from '../data/school'
import type { FactoryDayType } from '../data/factory'
import type { DayConfig } from './day'
import { isStarter, type HiredStaff } from './interview'
import type { DayMods } from './marketing'
import type { Rng } from './scoring'
import { isAvailable, nameOf } from './staff'

// 隨機事件：每天換日時抽一件（最多一件），開店前顯示徵兆，開店時依維護項目決定發生或被擋下。
// 全是與 React 無關的純函式，狀態可序列化。

const EVENT_BY_ID = new Map(EVENTS.map((e) => [e.id, e]))
export const eventById = (id: string): EventDef | undefined => EVENT_BY_ID.get(id)
const MAINTENANCE_NAME = new Map(MAINTENANCE.map((m) => [m.id, m.name]))

/** 目前進行中（或今天剛抽到）的事件。 */
export interface TodayEvent {
  id: string
  /** 第一天、最後一天（日序 = 已打烊天數，含頭尾） */
  startDay: number
  endDay: number
  /** 擲好的亂數 0–1：小於「發生機率」才真的發生。先擲好存起來，玩家勾維護時才看得出機率變化，讀檔也不會重擲 */
  rand: number
}

export interface EventState {
  today: TodayEvent | null
  /** 各事件上次開始的日序（冷卻用） */
  last: Record<string, number>
}

export function newEvents(): EventState {
  return { today: null, last: {} }
}

export interface RollContext {
  /** 即將開始的那天的日序（= 已打烊天數） */
  day: number
  month: number
  weather: Weather
  level: number
  reputation: number
  /** 應徵來的員工人數 */
  hired: number
  districtId: DistrictId
  /** 那天的日型（有校曆的地區才有） */
  dayType?: DayType | FactoryDayType
}

function eligible(def: EventDef, c: RollContext, last: Record<string, number>): boolean {
  if (def.major && c.day < EVENT_QUIET_DAYS) return false
  const l = last[def.id]
  if (l !== undefined && c.day - l < def.cooldown) return false
  const k = def.condition
  if (!k) return true
  if (k.months && !k.months.includes(c.month)) return false
  if (k.weather && !k.weather.includes(c.weather)) return false
  if (k.districts && !k.districts.includes(c.districtId)) return false
  if (k.minLevel !== undefined && c.level < k.minLevel) return false
  if (k.minReputation !== undefined && c.reputation < k.minReputation) return false
  if (k.needsHired && c.hired <= 0) return false
  if (k.dayTypes && !(c.dayType && k.dayTypes.includes(c.dayType))) return false
  return true
}

export interface RollResult {
  state: EventState
  /** 今天新抽到的事件（延續中的舊事件不算） */
  fresh: EventDef | undefined
  /** 事件改過天氣（颱風）時的新天氣；沒改為原天氣 */
  weather: Weather
}

/** 換到新的一天：進行中的事件延續，結束了就清掉；沒事件時依機率抽一件。 */
export function rollEvent(state: EventState, c: RollContext, rng: Rng): RollResult {
  let today = state.today
  if (today && c.day > today.endDay) today = null
  if (today) {
    const w = eventById(today.id)?.effect.weather
    return { state: { ...state, today }, fresh: undefined, weather: w ?? c.weather }
  }
  // 隨機排序後依序擲機率，第一個擲中的發生（同一天最多一件）
  const pool = EVENTS.filter((d) => eligible(d, c, state.last)).map((d) => ({ d, k: rng() }))
  pool.sort((a, b) => a.k - b.k)
  for (const { d } of pool) {
    if (rng() < d.chance) {
      const len = d.days[0] + Math.floor(rng() * (d.days[1] - d.days[0] + 1))
      const t: TodayEvent = { id: d.id, startDay: c.day, endDay: c.day + len - 1, rand: rng() }
      return { state: { today: t, last: { ...state.last, [d.id]: c.day } }, fresh: d, weather: d.effect.weather ?? c.weather }
    }
  }
  return { state: { ...state, today: null }, fresh: undefined, weather: c.weather }
}

// ---------- 結果判定 ----------

export interface ResolveContext {
  day: number
  level: number
  cleanliness: number
  /** 今天選的維護 */
  maintenance: readonly string[]
}

/** 一次性的結果（只在事件第一天開店時發生）。現金已依等級放大、保險已扣。 */
export interface OnceEffect {
  cash: number
  rep: number
  fame: number
  clean: number
}

export interface Resolved {
  def: EventDef
  firstDay: boolean
  /** 還剩幾天（含今天） */
  daysLeft: number
  /** 真的發生了嗎（false = 被擋下） */
  hit: boolean
  /** 清潔度達標，套用的是好結果 */
  passed: boolean
  /** 發生機率（0–1，已含維護項目的降低；不用擲亂數的事件為 1） */
  chance: number
  /** 起作用的維護項目 id */
  guards: string[]
  effect: EventEffect
  once: OnceEffect
}

const MULT_FIELDS: readonly (readonly [keyof EventEffect, 'low' | 'high'])[] = [
  ['traffic', 'low'],
  ['patience', 'low'],
  ['bulk', 'low'],
  ['service', 'high'],
  ['cost', 'high'],
]
const ADD_FIELDS: readonly (readonly [keyof EventEffect, 'neg' | 'pos'])[] = [
  ['taste', 'neg'],
  ['join', 'neg'],
  ['recruit', 'neg'],
  ['leak', 'pos'],
]

/** 把效果中「對玩家不利」的部分乘上 k（k < 1 = 減輕）。 */
function soften(e: EventEffect, k: number): EventEffect {
  if (k === 1) return e
  const out: Record<string, unknown> = { ...e }
  for (const [f, side] of MULT_FIELDS) {
    const v = e[f] as number | undefined
    if (v !== undefined && (side === 'low' ? v < 1 : v > 1)) out[f] = 1 + (v - 1) * k
  }
  for (const [f, side] of ADD_FIELDS) {
    const v = e[f] as number | undefined
    if (v !== undefined && (side === 'neg' ? v < 0 : v > 0)) out[f] = v * k
  }
  for (const f of ['cash', 'rep', 'clean'] as const) {
    const v = e[f]
    if (v !== undefined && v < 0) out[f] = v * k
  }
  return out as EventEffect
}

/** 今天的事件結果；沒有事件回傳 null。 */
export function resolveToday(today: TodayEvent | null, c: ResolveContext): Resolved | null {
  if (!today) return null
  const def = eventById(today.id)
  if (!def || c.day < today.startDay || c.day > today.endDay) return null
  const passed = def.check !== undefined && c.cleanliness >= def.check.clean
  const base = passed && def.check ? def.check.pass : def.effect
  const picked = (def.guards ?? []).filter((g) => c.maintenance.includes(g.maintenance))
  let chance = 1
  let softK = 1
  if (!passed) {
    for (const g of picked) {
      chance *= g.chance ?? 1
      softK *= g.effect ?? 1
    }
  }
  const hit = passed || today.rand < chance
  const effect = hit ? soften(base, softK) : {}
  const firstDay = c.day === today.startDay
  const scale = EVENT_CASH_SCALE[c.level] ?? 1
  const insured = def.insurable === true && c.maintenance.includes('insurance')
  let cash = (effect.cash ?? 0) * scale
  if (cash < 0 && insured) cash *= INSURANCE_LOSS_MULT
  const once: OnceEffect = firstDay && hit ? { cash: Math.round(cash), rep: effect.rep ?? 0, fame: (effect.fame ?? 0) * scale, clean: effect.clean ?? 0 } : { cash: 0, rep: 0, fame: 0, clean: 0 }
  return {
    def,
    firstDay,
    daysLeft: today.endDay - c.day + 1,
    hit,
    passed,
    chance,
    guards: passed ? [] : picked.map((g) => g.maintenance),
    effect,
    once,
  }
}

// ---------- 套用到營業 ----------

/** 營業用的事件倍率；沒有事件為中性值。 */
export interface EventMods {
  traffic: number
  tempShift: number
  patience: number
  taste: number
  service: number
  leak: number
  join: number
  recruit: number
  cost: number
  bulk: number
  segment: Readonly<Record<string, number>>
}

export const NEUTRAL_EVENT: EventMods = { traffic: 1, tempShift: 0, patience: 1, taste: 0, service: 1, leak: 0, join: 0, recruit: 0, cost: 1, bulk: 1, segment: {} }

export function eventMods(r: Resolved | null): EventMods {
  if (!r || !r.hit) return NEUTRAL_EVENT
  const e = r.effect
  return {
    traffic: e.traffic ?? 1,
    tempShift: e.tempShift ?? 0,
    patience: e.patience ?? 1,
    taste: e.taste ?? 0,
    service: e.service ?? 1,
    leak: e.leak ?? 0,
    join: e.join ?? 0,
    recruit: e.recruit ?? 0,
    cost: e.cost ?? 1,
    bulk: e.bulk ?? 1,
    segment: e.segment ?? {},
  }
}

export type EventedMods = DayMods & Pick<DayConfig, 'tempShift' | 'costMult' | 'bulkMult'>

/** 事件疊上道具、設備、員工、行銷維護之後的營業加成。 */
export function applyEventMods(m: DayMods, e: EventMods): EventedMods {
  const segmentBoost: Record<string, number> = { ...(m.segmentBoost ?? {}) }
  for (const [k, v] of Object.entries(e.segment)) segmentBoost[k] = (segmentBoost[k] ?? 1) * v
  return {
    ...m,
    trafficMult: m.trafficMult * e.traffic,
    serviceSec: m.serviceSec * e.service,
    tasteBonus: m.tasteBonus + e.taste,
    leakChance: Math.min(1, Math.max(0, m.leakChance + e.leak)),
    joinBonus: m.joinBonus + e.join,
    recruitBonus: m.recruitBonus + e.recruit,
    patienceMult: (m.patienceMult ?? 1) * e.patience,
    segmentBoost,
    tempShift: e.tempShift,
    costMult: e.cost,
    bulkMult: e.bulk,
  }
}

// ---------- 顯示文字 ----------

export interface EventView {
  id: string
  icon: string
  name: string
  kind: EventDef['kind']
  /** 開店前要顯示的文字（徵兆，或進行中的說明） */
  text: string
  /** 第一天的徵兆（incoming），或多日事件進行中（ongoing） */
  status: 'incoming' | 'ongoing'
  /** 可擋的維護項目名稱與是否已選 */
  guards: { id: string; name: string; on: boolean }[]
  /** 目前維護設定下，事件真的發生的機率（1 = 一定發生；結果開店時才揭曉） */
  chance: number
}

/** 開店前要給玩家看的事件資訊：有徵兆的事件第一天顯示徵兆；進行中的多日事件顯示剩餘天數。沒有就是 null。 */
export function eventPreview(r: Resolved | null, maintenance: readonly string[]): EventView | null {
  if (!r) return null
  const d = r.def
  if (r.firstDay && !d.omen) return null
  const guards = (d.guards ?? []).map((g) => ({ id: g.maintenance, name: MAINTENANCE_NAME.get(g.maintenance) ?? g.maintenance, on: maintenance.includes(g.maintenance) }))
  if (d.insurable) guards.push({ id: 'insurance', name: MAINTENANCE_NAME.get('insurance') ?? '保險', on: maintenance.includes('insurance') })
  const text = r.firstDay ? (d.omen ?? '') : `${d.text}（還剩 ${r.daysLeft} 天）`
  return { id: d.id, icon: d.icon, name: d.name, kind: d.kind, text, status: r.firstDay ? 'incoming' : 'ongoing', guards, chance: r.chance }
}

const money = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString('en-US')}`

/** 一次性結果的摘要，例如「損失 $800、口碑 −5」。 */
export function onceText(o: OnceEffect): string {
  const parts: string[] = []
  if (o.cash < 0) parts.push(`損失 ${money(o.cash)}`)
  if (o.cash > 0) parts.push(`收入 ${money(o.cash)}`)
  if (o.rep !== 0) parts.push(`口碑 ${o.rep > 0 ? '+' : '−'}${Math.abs(Math.round(o.rep * 10) / 10)}`)
  if (o.fame !== 0) parts.push(`知名度 ${o.fame > 0 ? '+' : '−'}${Math.abs(Math.round(o.fame))}`)
  if (o.clean !== 0) parts.push(`清潔度 ${o.clean > 0 ? '+' : '−'}${Math.abs(Math.round(o.clean))}`)
  return parts.join('、')
}

/** 開店時的通知文字；員工事件（換日時已通知）沒有。 */
export function openingNotice(r: Resolved, maintenance: readonly string[]): string | undefined {
  const d = r.def
  if (d.effect.staff) return undefined
  if (!r.firstDay) return undefined
  if (!r.hit) {
    const names = (d.guards ?? []).filter((g) => maintenance.includes(g.maintenance)).map((g) => MAINTENANCE_NAME.get(g.maintenance) ?? g.maintenance)
    return `${d.icon} ${d.name}：有「${names.join('、')}」把關，這次沒有發生。`
  }
  const text = r.passed && d.check ? d.check.passText : d.text
  const sum = onceText(r.once)
  const insured = d.insurable && r.once.cash < 0 && maintenance.includes('insurance')
  return `${d.icon} ${d.name}：${text}${sum ? `（${sum}${insured ? '，保險已減輕損失' : ''}）` : ''}`
}

/** 日結算紀錄用的一行。 */
export function recordLine(r: Resolved): string | undefined {
  if (!r.firstDay && !r.hit) return undefined
  const d = r.def
  if (!r.hit) return `${d.icon} ${d.name}（被擋下）`
  const sum = onceText(r.once)
  return `${d.icon} ${d.name}${r.passed ? '（過關）' : ''}${sum ? `：${sum}` : ''}`
}

// ---------- 員工事件 ----------

/** 挖角：一位應徵來的員工離職；臨時請假：一位當天可上班的員工缺席（以「休養 1 天」處理）。 */
export function applyStaffEvent(staff: readonly HiredStaff[], kind: 'poach' | 'leave', rng: Rng): { staff: HiredStaff[]; text: string } {
  if (kind === 'poach') {
    const pool = staff.filter((m) => !isStarter(m.id))
    if (pool.length === 0) return { staff: [...staff], text: '' }
    const t = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
    return { staff: staff.filter((m) => m.id !== t.id), text: `🎣 員工被挖角：${nameOf(t.id)} 被對手挖走離職了（可以到招聘頁再面試）` }
  }
  const pool = staff.filter(isAvailable)
  if (pool.length === 0) return { staff: [...staff], text: '' }
  const t = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
  return { staff: staff.map((m) => (m.id === t.id ? { ...m, sickDays: Math.max(1, m.sickDays) } : m)), text: `🤒 員工臨時請假：${nameOf(t.id)} 今天沒辦法上班` }
}
