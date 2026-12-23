import {
  CLOSE_HOUR,
  CROWD,
  CROWD_MAX,
  CROWD_OPENING,
  DEFAULT_SERVICE_SEC,
  DEST_PER_FAME,
  JOIN_BASE,
  JOIN_FAME_HALF,
  JOIN_FAME_MAX,
  MONTH_TRAFFIC,
  OPEN_HOUR,
  PASSERBY_LINGER_SEC,
  PATIENCE_BASE_SEC,
  PATIENCE_JITTER,
  PATIENCE_PER_REP,
  RECRUIT_BASE,
  RECRUIT_CLICKS,
  RECRUIT_FAME_HALF,
  RECRUIT_FAME_MAX,
  RECRUIT_MAX,
  RECRUIT_MIN,
  RECRUIT_PER_CHARM,
  RECRUIT_REP_MAX,
  REGULAR_CAP_BASE,
  REGULAR_CAP_PER_REP,
  REGULAR_CHURN_P,
  REGULAR_CHURN_SCORE,
  REGULAR_JOIN_P,
  REGULAR_JOIN_SCORE,
  REGULAR_PATIENCE_MULT,
  REGULAR_SATISFACTION_WEIGHT,
  REGULAR_VISIT_BASE,
  SATIETY_DECAY_PER_DAY,
  TICK_SEC,
  WALKAWAY_SEC,
} from '../data/business'
import { CUSTOMER_SEGMENTS, type CustomerSegment, type Gender, type TastePrefs } from '../data/customers'
import { LEAK_PENALTY } from '../data/upgrade'
import { TREND_CHOICE_MULT, TREND_TRAFFIC_MULT } from '../data/trends'
import { DISTRICTS, type District, type DistrictId } from '../data/districts'
import { WEATHER_DEST, WEATHER_TRAFFIC, type Weather } from '../data/weather'
import { recordRating, type Drink, type DrinkCategory } from './drinks'
import { appraise, budgetOf, buildMenu, buyProbability, chooseIndex, orderComment, type MenuEntry } from './order'
import { DAY_TYPES, STUDENT_BUDGET, type DayType } from '../data/school'
import { dayTypeOf } from './school'
import { BULK_MIN_OVERALL, BULK_MIN_PRICE_SCORE, BULK_SEC_PER_EXTRA, FACTORY_DAYS, type FactoryDayType } from '../data/factory'
import { bulkQty, factoryDayOf } from './factory'
import { makeTaster, type Rng } from './scoring'
import { feelTemp } from './weather'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const SEGMENT_BY_ID = new Map(CUSTOMER_SEGMENTS.map((s) => [s.id, s]))

// ---------- 型別（皆為可序列化的純資料，日後直接存檔） ----------

/** 熟客：記得本店，喜好固定，對同一杯會喝膩。 */
export interface Regular {
  id: string
  segmentId: string
  name: string
  gender: Gender
  prefs: TastePrefs
  visits: number
  /** 滿意度：近期總評的移動平均（0–10） */
  satisfaction: number
  /** 各飲料的膩感累積（以飲料 id 為鍵），每天衰減 */
  bored: Record<string, number>
  /** 最近一次總評偏低，隔天可能不再光顧 */
  unhappy: boolean
}

export interface DayConfig {
  districtId: DistrictId
  month: number
  /** 幾號、星期幾：有校曆的地區用來決定日型；沒給就照平常日 */
  day?: number
  weekday?: number
  weather: Weather
  /** 店鋪等級（決定哪些飲料能賣） */
  level: number
  fame: number
  reputation: number
  drinks: readonly Drink[]
  regulars: readonly Regular[]
  /** 下一個熟客編號（回傳於 DayResult，供日後存檔延續） */
  nextRegularId: number
  /** 出一杯所需秒數；日後由員工與設備決定 */
  serviceSec?: number
  /** 事件造成的氣溫修正（寒流 −、熱浪 +） */
  tempShift?: number
  /** 事件造成的人流倍率 */
  trafficMult?: number
  /** 事件造成的原料成本倍率（原料漲價）；只影響當天每杯成本，不影響建議售價 */
  costMult?: number
  /** 招攬的魅力加成（員工魅力，日後接上） */
  charm?: number
  /** 道具：招攬成功率加成、路人自己排隊機率加成 */
  recruitBonus?: number
  joinBonus?: number
  /** 設備：口味分隨機浮動幅度（±分）、口感加成、漏杯機率；沒給就是 0（不浮動、不漏杯） */
  tasteNoise?: number
  tasteBonus?: number
  leakChance?: number
  /** 行銷：售價倍率（打折、半價）。只改當天售價，價目表不變 */
  priceMult?: number
  /** 行銷：客人把原價看得更貴的比例（常打折的副作用；只影響價格分，不改實際售價） */
  priceBias?: number
  /** 行銷：各客群出現權重倍率（沒列出為 1） */
  segmentBoost?: Readonly<Record<string, number>>
  /** 行銷：熟客上門機率倍率、熟客喝膩累積倍率 */
  regularMult?: number
  boredMult?: number
  /** 行銷與維護：客人耐心倍率 */
  patienceMult?: number
  /** 揪團機率倍率（事件；只有工業區有團購） */
  bulkMult?: number
  /** 客人決定來店後，走到隊伍所需的秒數（街景畫面用）；沒給就是馬上入隊 */
  walkInSec?: number
  /** 今天爆紅的飲料類別（流行風潮）：菜單有該類時人流變多，客人也更常挑該類 */
  trend?: DrinkCategory
}

export interface Customer {
  id: number
  segmentId: string
  name: string
  gender: Gender
  prefs: TastePrefs
  /** 耐心（秒） */
  patience: number
  arrivedAt: number
  source: 'walk' | 'fame' | 'recruit' | 'regular'
  regularId?: string
}

export interface Passerby {
  customer: Customer
  expiresAt: number
  /** 招攬中：已點幾下、要點幾下才給答案、答案（畫面上不能透露） */
  pitch?: { clicks: number; need: number; ok: boolean }
}

/** 正走向店裡、還沒開始排隊的客人；走到後才起算耐心。 */
export interface Approaching {
  customer: Customer
  startedAt: number
  until: number
}

export interface Order {
  at: number
  customerId: number
  segmentId: string
  name: string
  gender: Gender
  isRegular: boolean
  drinkId: string
  drinkName: string
  price: number
  cost: number
  /** 四項各 0–10（四捨五入） */
  taste: number
  pairing: number
  temp: number
  priceScore: number
  /** 總評（一位小數） */
  overall: number
  /** 封膜沒封好，漏杯（總評已扣分） */
  leaked?: boolean
  /** 放學或交接班時段賣出的 */
  rush?: boolean
  /** 團購杯數（1 杯不記）；price、cost 是單杯 */
  qty?: number
  comment: string
}

/** 客人離開的原因：等太久、看完菜單沒買。 */
export interface Leave {
  at: number
  customerId: number
  segmentId: string
  name: string
  reason: 'abandon' | 'noBuy'
  /** 離開時在隊伍中的位置（noBuy 為 0，在櫃檯） */
  queueIndex: number
}

/** 櫃檯正在服務的客人。 */
export interface Serving {
  customer: Customer
  startedAt: number
  until: number
  /** 有買才有訂單（可用 customerId 在 orders 找） */
  bought: boolean
}

export interface DayStats {
  /** 走過店門口的路人 */
  passersby: number
  /** 路人自己排隊、專程來店、熟客上門、被招攬 */
  joinedWalk: number
  joinedFame: number
  joinedRegular: number
  joinedRecruit: number
  recruitTried: number
  recruitSucceeded: number
  /** 等太久離開 */
  abandoned: number
  /** 看完菜單沒買 */
  noBuy: number
  /** 打烊時仍在排隊 */
  leftAtClose: number
}

export interface DayState {
  config: DayConfig
  district: District
  /** 今天的日型（只有有校曆的地區） */
  dayType?: DayType
  /** 今天的廠區日型（只有工業區） */
  factoryDay?: FactoryDayType
  menu: MenuEntry[]
  /** 目前時間（從 0 起算的營業秒數） */
  now: number
  /** 營業總秒數 */
  endSec: number
  nextCustomerId: number
  passersby: Passerby[]
  /** 正走向店裡的客人（依到達順序） */
  approaching: Approaching[]
  queue: Customer[]
  /** 櫃檯忙到何時 */
  busyUntil: number
  /** 櫃檯目前的客人（顯示用；結束服務後清空） */
  serving: Serving | null
  /** 離開紀錄（顯示表情用） */
  leaves: Leave[]
  orders: Order[]
  /** 今天預定上門的熟客：到點進隊 */
  scheduled: { at: number; regularId: string }[]
  /** 本日更新中的熟客（與 config.regulars 無共用物件） */
  regulars: Regular[]
  nextRegularId: number
  stats: DayStats
  serviceSec: number
  hourWeightSum: number
}

// ---------- 人流 ----------

export function hourOf(sec: number): number {
  return OPEN_HOUR + Math.floor(sec / 3600)
}

function hourMult(d: District, hour: number): number {
  return d.hourMult[hour] ?? 0
}

function hourWeightSum(d: District): number {
  let s = 0
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) s += hourMult(d, h)
  return s
}

/** 路人自己排隊的機率。 */
export function joinChance(fame: number, bonus = 0): number {
  return Math.min(1, JOIN_BASE + (JOIN_FAME_MAX * fame) / (fame + JOIN_FAME_HALF) + bonus)
}

/** 招攬成功率；開局（知名度、口碑都低）也不低於 RECRUIT_MIN。 */
export function recruitChance(fame: number, reputation: number, charm = 0, bonus = 0): number {
  const p =
    RECRUIT_BASE +
    (RECRUIT_FAME_MAX * fame) / (fame + RECRUIT_FAME_HALF) +
    RECRUIT_REP_MAX * clamp(reputation / 100, 0, 1) +
    RECRUIT_PER_CHARM * charm +
    bonus
  return clamp(p, RECRUIT_MIN, RECRUIT_MAX)
}

/** 每秒路人數。 */
export function passerRate(cfg: DayConfig, d: District, hour: number): number {
  const traffic = (MONTH_TRAFFIC[cfg.month] ?? 1) * WEATHER_TRAFFIC[cfg.weather] * (cfg.trafficMult ?? 1)
  return (d.passersPerMinute * CROWD * hourMult(d, hour) * traffic) / 60
}

/** 每秒專程客數（知名度帶來）。 */
export function destRate(cfg: DayConfig, d: District, hour: number, weightSum: number): number {
  const traffic = (MONTH_TRAFFIC[cfg.month] ?? 1) * WEATHER_DEST[cfg.weather] * (cfg.trafficMult ?? 1)
  return (cfg.fame * DEST_PER_FAME * (d.fameDraw ?? 1) * traffic * hourMult(d, hour)) / (weightSum * 3600)
}

function poisson(lambda: number, rng: Rng): number {
  if (lambda <= 0) return 0
  const limit = Math.exp(-lambda)
  let k = 0
  let p = 1
  do {
    k++
    p *= rng()
  } while (p > limit)
  return k - 1
}

/** 這位路人走完全程要多久。 */
function lingerOf(rng: Rng): number {
  const [lo, hi] = PASSERBY_LINGER_SEC
  return Math.round(lo + rng() * (hi - lo))
}

/** 依地區與時段抽出客群。 */
export function pickSegment(d: District, hour: number, rng: Rng, boosts?: Readonly<Record<string, number>>): CustomerSegment {
  const weights = CUSTOMER_SEGMENTS.map((s) => {
    const base = d.segmentWeights[s.id] ?? 0
    const boost = d.segmentHourBoosts[s.id]?.find((b) => hour >= b.from && hour < b.to)?.mult ?? 1
    return base * boost * (boosts?.[s.id] ?? 1)
  })
  let r = rng() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]
    if (r < 0) return CUSTOMER_SEGMENTS[i]
  }
  return CUSTOMER_SEGMENTS[CUSTOMER_SEGMENTS.length - 1]
}

function patienceOf(reputation: number, regular: boolean, rng: Rng, mult = 1): number {
  const base = PATIENCE_BASE_SEC + reputation * PATIENCE_PER_REP
  const jitter = 1 + (rng() * 2 - 1) * PATIENCE_JITTER
  return base * jitter * (regular ? REGULAR_PATIENCE_MULT : 1) * mult
}

/** 一筆或多筆訂單的總杯數。 */
export function cupsOf(orders: readonly Order[]): number {
  return orders.reduce((a, o) => a + (o.qty ?? 1), 0)
}

/** 現在是否在尖峰時段（放學、交接班）。groupChance 只有放學才有。 */
export function rushNow(s: DayState, hour: number): { patience: number; groupChance?: number; name?: string } | undefined {
  if (s.factoryDay) {
    const def = FACTORY_DAYS[s.factoryDay]
    const w = def.shifts.find((x) => hour >= x.from && hour < x.to)
    return w && { patience: def.shiftPatience, name: w.name }
  }
  const rush = s.dayType && DAY_TYPES[s.dayType].rush
  return rush && hour >= rush.from && hour < rush.to ? rush : undefined
}

/** 客人決定來店：走過來再入隊（沒設定走路時間就直接入隊）。 */
function comeIn(s: DayState, c: Customer): void {
  const sec = s.config.walkInSec ?? 0
  if (sec > 0) s.approaching.push({ customer: c, startedAt: s.now, until: s.now + sec })
  else s.queue.push({ ...c, arrivedAt: s.now })
}

/** 放學時段：學生常拉同學一起排。 */
function bringFriends(s: DayState, c: Customer, source: 'walk' | 'recruit', rng: Rng): void {
  const rush = rushNow(s, hourOf(Math.min(s.now, s.endSec - 1)))
  if (!rush?.groupChance || STUDENT_BUDGET[c.segmentId] === undefined || rng() >= rush.groupChance) return
  const seg = SEGMENT_BY_ID.get(c.segmentId)!
  const n = rng() < 0.35 ? 2 : 1
  for (let i = 0; i < n; i++) {
    comeIn(s, makeCustomer(s, seg, source, rng))
    if (source === 'walk') s.stats.joinedWalk++
    else s.stats.joinedRecruit++
  }
}

function makeCustomer(s: DayState, segment: CustomerSegment, source: Customer['source'], rng: Rng, regular?: Regular): Customer {
  const taster = makeTaster(segment, rng)
  return {
    id: s.nextCustomerId++,
    segmentId: segment.id,
    name: segment.name,
    gender: regular ? regular.gender : taster.gender,
    prefs: regular ? regular.prefs : taster.prefs,
    patience: patienceOf(s.config.reputation, regular !== undefined, rng, (s.config.patienceMult ?? 1) * (rushNow(s, hourOf(Math.min(s.now, s.endSec - 1)))?.patience ?? 1)),
    arrivedAt: s.now,
    source,
    regularId: regular?.id,
  }
}

// ---------- 開店 ----------

function scalePrices(drinks: readonly Drink[], mult: number): readonly Drink[] {
  return mult === 1 ? drinks : drinks.map((d) => ({ ...d, price: Math.max(1, Math.round(d.price * mult)) }))
}

/** 有校曆或廠區行事曆的地區：依日型換掉人流曲線，並調整人流、耐心、客群；地區的體感溫度也在這裡加上。 */
function applyCalendar(base: DayConfig): { config: DayConfig; district: District; dayType?: DayType; factoryDay?: FactoryDayType } {
  const district = DISTRICTS[base.districtId]
  const config = district.heatShift ? { ...base, tempShift: (base.tempShift ?? 0) + district.heatShift } : base
  if ((!district.schoolCalendar && !district.factoryCalendar) || config.day === undefined || config.weekday === undefined) return { config, district }
  const date = { month: config.month, day: config.day, weekday: config.weekday }
  const dayType = district.schoolCalendar ? dayTypeOf(date) : undefined
  const factoryDay = district.factoryCalendar ? factoryDayOf(date) : undefined
  const def = factoryDay ? FACTORY_DAYS[factoryDay] : DAY_TYPES[dayType!]
  const segmentBoost: Record<string, number> = { ...(config.segmentBoost ?? {}) }
  for (const [k, v] of Object.entries(def.segments)) segmentBoost[k] = (segmentBoost[k] ?? 1) * v
  return {
    dayType,
    factoryDay,
    district: { ...district, hourMult: def.hourMult },
    config: { ...config, trafficMult: (config.trafficMult ?? 1) * def.traffic, patienceMult: (config.patienceMult ?? 1) * def.patience, segmentBoost },
  }
}

export function startDay(base: DayConfig, rng: Rng): DayState {
  const { config, district, dayType, factoryDay } = applyCalendar(base)
  const weightSum = hourWeightSum(district)
  // 打折類行銷只改當天的售價（價目表與結算寫回的飲料不變）
  const costMult = config.costMult ?? 1
  const menu = buildMenu(scalePrices(config.drinks, config.priceMult ?? 1), config.level, config.month).map((m) => (costMult === 1 ? m : { ...m, cost: m.cost * costMult }))
  // 流行風潮：菜單有爆紅類別的飲料才有人潮加成
  const trendOn = config.trend !== undefined && menu.some((m) => m.category === config.trend)
  const state: DayState = {
    config: trendOn ? { ...config, trafficMult: (config.trafficMult ?? 1) * TREND_TRAFFIC_MULT } : config,
    district,
    ...(dayType ? { dayType } : {}),
    ...(factoryDay ? { factoryDay } : {}),
    menu,
    now: 0,
    endSec: (CLOSE_HOUR - OPEN_HOUR) * 3600,
    nextCustomerId: 1,
    passersby: [],
    approaching: [],
    queue: [],
    busyUntil: 0,
    serving: null,
    leaves: [],
    orders: [],
    scheduled: [],
    regulars: config.regulars.map((r) => ({ ...r, bored: { ...r.bored } })),
    nextRegularId: config.nextRegularId,
    stats: { passersby: 0, joinedWalk: 0, joinedFame: 0, joinedRegular: 0, joinedRecruit: 0, recruitTried: 0, recruitSucceeded: 0, abandoned: 0, noBuy: 0, leftAtClose: 0 },
    serviceSec: config.serviceSec ?? DEFAULT_SERVICE_SEC,
    hourWeightSum: weightSum,
  }
  // 開店時街上已經有人在走，一開門就能招攬
  const [fastest, slowest] = PASSERBY_LINGER_SEC
  const strolling = clamp(poisson((passerRate(state.config, district, OPEN_HOUR) * (fastest + slowest)) / 2, rng), CROWD_OPENING, CROWD_MAX)
  for (let i = 0; i < strolling; i++) {
    const customer = makeCustomer(state, pickSegment(district, OPEN_HOUR, rng, state.config.segmentBoost), 'walk', rng)
    const linger = lingerOf(rng)
    const arrivedAt = -Math.floor(rng() * linger)
    state.passersby.push({ customer: { ...customer, arrivedAt }, expiresAt: arrivedAt + linger })
    state.stats.passersby++
  }
  if (district.hasRegulars) {
    const weather = WEATHER_DEST[config.weather]
    for (const r of state.regulars) {
      const p = Math.min(1, REGULAR_VISIT_BASE * (0.6 + 0.4 * (r.satisfaction / 10)) * weather * (config.regularMult ?? 1))
      if (rng() < p) state.scheduled.push({ at: scheduleTime(district, weightSum, rng), regularId: r.id })
    }
    state.scheduled.sort((a, b) => a.at - b.at)
  }
  return state
}

/** 依各小時人流權重抽一個到店時刻（秒）。 */
function scheduleTime(d: District, weightSum: number, rng: Rng): number {
  let r = rng() * weightSum
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
    r -= hourMult(d, h)
    if (r < 0) return (h - OPEN_HOUR) * 3600 + Math.floor(rng() * 3600)
  }
  return (CLOSE_HOUR - OPEN_HOUR) * 3600 - 1
}

// ---------- 招攬 ----------

export type PitchResult = 'thinking' | 'yes' | 'no'

/** 玩家點一下路人：要連點幾下他才會給答案，中途看不出結果。找不到該路人回傳 undefined。 */
export function pitch(s: DayState, customerId: number, rng: Rng): PitchResult | undefined {
  const idx = s.passersby.findIndex((p) => p.customer.id === customerId)
  if (idx < 0) return undefined
  const p = s.passersby[idx]
  if (!p.pitch) {
    const [lo, hi] = RECRUIT_CLICKS
    const ok = rng() < recruitChance(s.config.fame, s.config.reputation, s.config.charm, s.config.recruitBonus)
    p.pitch = { clicks: 0, need: lo + Math.floor(rng() * (hi - lo + 1)), ok }
  }
  p.pitch.clicks++
  if (p.pitch.clicks < p.pitch.need) return 'thinking'
  const { customer, pitch: { ok } } = p
  s.passersby.splice(idx, 1)
  s.stats.recruitTried++
  if (ok) {
    s.stats.recruitSucceeded++
    s.stats.joinedRecruit++
    comeIn(s, { ...customer, source: 'recruit' })
    bringFriends(s, customer, 'recruit', rng)
  }
  return ok ? 'yes' : 'no'
}

/** 一路點到他給答案為止（模擬與測試用）；每位路人只有一次機會。回傳是否成功。 */
export function recruit(s: DayState, customerId: number, rng: Rng): boolean | undefined {
  let r = pitch(s, customerId, rng)
  while (r === 'thinking') r = pitch(s, customerId, rng)
  return r === undefined ? undefined : r === 'yes'
}

// ---------- 時間前進 ----------

/** 前進一個步長（TICK_SEC 秒）。就地更新 state 並回傳；UI 需自行觸發重繪。 */
export function tick(s: DayState, rng: Rng): DayState {
  const cfg = s.config
  const d = s.district
  s.now += TICK_SEC
  const hour = hourOf(Math.min(s.now, s.endSec - 1))
  const open = s.now <= s.endSec

  s.passersby = s.passersby.filter((p) => p.expiresAt > s.now)

  if (open) {
    // 路人
    const n = poisson(passerRate(cfg, d, hour) * TICK_SEC, rng)
    for (let i = 0; i < n; i++) {
      s.stats.passersby++
      const c = makeCustomer(s, pickSegment(d, hour, rng, cfg.segmentBoost), 'walk', rng)
      if (rng() < joinChance(cfg.fame, cfg.joinBonus) / CROWD) {
        s.stats.joinedWalk++
        comeIn(s, c)
        bringFriends(s, c, 'walk', rng)
      } else if (s.passersby.length < CROWD_MAX) {
        s.passersby.push({ customer: c, expiresAt: s.now + lingerOf(rng) })
      }
    }
    // 專程客
    const m = poisson(destRate(cfg, d, hour, s.hourWeightSum) * TICK_SEC, rng)
    for (let i = 0; i < m; i++) {
      s.stats.joinedFame++
      comeIn(s, makeCustomer(s, pickSegment(d, hour, rng, cfg.segmentBoost), 'fame', rng))
    }
    // 熟客
    while (s.scheduled.length > 0 && s.scheduled[0].at <= s.now) {
      const { regularId } = s.scheduled.shift()!
      const r = s.regulars.find((x) => x.id === regularId)
      const seg = r && SEGMENT_BY_ID.get(r.segmentId)
      if (r && seg) {
        s.stats.joinedRegular++
        comeIn(s, makeCustomer(s, seg, 'regular', rng, r))
      }
    }
  }

  // 走到店裡的人入隊，從這時起算耐心
  while (s.approaching.length > 0 && s.approaching[0].until <= s.now) s.queue.push({ ...s.approaching.shift()!.customer, arrivedAt: s.now })

  // 等太久離開（櫃檯正在服務的不算在隊伍內）
  const stay: Customer[] = []
  s.queue.forEach((c, i) => {
    if (s.now - c.arrivedAt > c.patience) {
      s.stats.abandoned++
      s.leaves.push({ at: s.now, customerId: c.id, segmentId: c.segmentId, name: c.name, reason: 'abandon', queueIndex: i })
    } else stay.push(c)
  })
  s.queue = stay

  if (s.serving && s.serving.until <= s.now) s.serving = null

  // 櫃檯
  if (open && s.queue.length > 0 && s.busyUntil <= s.now) {
    const c = s.queue.shift()!
    const ordersBefore = s.orders.length
    const sec = serve(s, c, hour, rng)
    s.busyUntil = s.now + sec
    const bought = s.orders.length > ordersBefore
    s.serving = { customer: c, startedAt: s.now, until: s.busyUntil, bought }
    if (!bought) s.leaves.push({ at: s.now, customerId: c.id, segmentId: c.segmentId, name: c.name, reason: 'noBuy', queueIndex: 0 })
  }

  if (!open) {
    s.stats.leftAtClose += s.queue.length + s.approaching.length
    s.approaching = []
    s.queue = []
    s.passersby = []
    s.serving = null
  }
  return s
}

/** 服務一位客人：挑飲料、決定買不買、算評分與評語。回傳占用櫃檯的秒數。 */
function serve(s: DayState, c: Customer, hour: number, rng: Rng): number {
  const cfg = s.config
  const regular = c.regularId ? s.regulars.find((r) => r.id === c.regularId) : undefined
  const seg = SEGMENT_BY_ID.get(c.segmentId)!
  const feel = feelTemp(cfg.month, cfg.weather, hour, cfg.tempShift ?? 0)

  const options = s.menu.filter((m) => !(m.alcohol && seg.noAlcohol))
  if (options.length === 0) {
    s.stats.noBuy++
    return WALKAWAY_SEC
  }
  const noise = cfg.tasteNoise ?? 0
  const appraisals = options.map((m) =>
    appraise(
      m,
      c.segmentId,
      c.prefs,
      feel,
      regular?.bored[m.drink.id] ?? 0,
      m.drink.price * (1 + (cfg.priceBias ?? 0)),
      (cfg.tasteBonus ?? 0) + (noise > 0 ? (rng() * 2 - 1) * noise : 0),
      { sensitivity: s.district.priceSensitivity, budget: budgetOf(cfg.districtId, c.segmentId, cfg.month, cfg.day) },
    ),
  )
  const idx = chooseIndex(
    appraisals.map((a) => a.overall),
    rng,
    cfg.trend ? options.map((m) => (m.category === cfg.trend ? TREND_CHOICE_MULT : 1)) : undefined,
  )!
  const entry = options[idx]
  const a0 = appraisals[idx]
  if (rng() >= buyProbability(a0)) {
    s.stats.noBuy++
    if (regular) regular.unhappy = a0.overall < REGULAR_CHURN_SCORE
    return WALKAWAY_SEC
  }
  // 買了之後才封膜：封膜沒封好就漏杯，整筆總評扣分
  const leaked = (cfg.leakChance ?? 0) > 0 && rng() < (cfg.leakChance ?? 0)
  const a = leaked ? { ...a0, overall: Math.max(0, a0.overall - LEAK_PENALTY) } : a0

  // 工業區團購：價格公道、夠好喝才會幫整組買
  let qty = 1
  if (s.factoryDay && a.price >= BULK_MIN_PRICE_SCORE && a.overall >= BULK_MIN_OVERALL) {
    const def = FACTORY_DAYS[s.factoryDay]
    const chance = (rushNow(s, hour) ? def.shiftBulk : def.otherBulk) * (cfg.bulkMult ?? 1)
    qty = bulkQty(c.segmentId, chance, cfg.reputation, rng)
  }

  const taster = { segmentId: c.segmentId, name: c.name, gender: c.gender, prefs: c.prefs }
  const order: Order = {
    at: s.now,
    customerId: c.id,
    segmentId: c.segmentId,
    name: c.name,
    gender: c.gender,
    isRegular: regular !== undefined,
    drinkId: entry.drink.id,
    drinkName: entry.drink.name,
    price: entry.drink.price,
    cost: entry.cost,
    taste: Math.round(a.taste),
    pairing: Math.round(a.pairing),
    temp: Math.round(a.temp),
    priceScore: Math.round(a.price),
    overall: Math.round(a.overall * 10) / 10,
    ...(leaked ? { leaked: true } : {}),
    ...(rushNow(s, hour) ? { rush: true } : {}),
    ...(qty > 1 ? { qty } : {}),
    comment: orderComment(entry, a, taster, rng, leaked),
  }
  s.orders.push(order)

  if (regular) {
    regular.visits++
    regular.bored[entry.drink.id] = (regular.bored[entry.drink.id] ?? 0) + (cfg.boredMult ?? 1)
    regular.satisfaction = regular.satisfaction * (1 - REGULAR_SATISFACTION_WEIGHT) + a.overall * REGULAR_SATISFACTION_WEIGHT
    regular.unhappy = a.overall < REGULAR_CHURN_SCORE
  } else if (s.district.hasRegulars) {
    maybeBecomeRegular(s, c, entry, a.overall, rng)
  }
  return s.serviceSec * (1 + (qty - 1) * BULK_SEC_PER_EXTRA)
}

function maybeBecomeRegular(s: DayState, c: Customer, entry: MenuEntry, overall: number, rng: Rng): void {
  const rep = s.config.reputation
  if (overall < REGULAR_JOIN_SCORE) return
  if (s.regulars.length >= REGULAR_CAP_BASE + rep * REGULAR_CAP_PER_REP) return
  if (rng() >= REGULAR_JOIN_P * (0.5 + rep / 100)) return
  s.regulars.push({
    id: `r${s.nextRegularId++}`,
    segmentId: c.segmentId,
    name: c.name,
    gender: c.gender,
    prefs: c.prefs,
    visits: 1,
    satisfaction: overall,
    bored: { [entry.drink.id]: 1 },
    unhappy: false,
  })
}

/** 跑到打烊。傳入 onTick 可在每步插入玩家動作（如招攬）。 */
export function runDay(s: DayState, rng: Rng, onTick?: (s: DayState) => void): DayState {
  while (s.now < s.endSec) {
    tick(s, rng)
    onTick?.(s)
  }
  tick(s, rng) // 打烊：清空隊伍
  return s
}

// ---------- 日結 ----------

export interface DaySummary {
  customers: number
  revenue: number
  cost: number
  profit: number
  /** 毛利率（0–1）；沒有營收為 0 */
  margin: number
  averageScore: number
  /** 銷量前三名：飲料 id、名稱、杯數 */
  top3: { drinkId: string; name: string; cups: number }[]
  perDrink: Record<string, number>
}

export function summarize(s: DayState): DaySummary {
  const revenue = s.orders.reduce((a, o) => a + o.price * (o.qty ?? 1), 0)
  const cost = s.orders.reduce((a, o) => a + o.cost * (o.qty ?? 1), 0)
  const perDrink: Record<string, number> = {}
  const names: Record<string, string> = {}
  for (const o of s.orders) {
    perDrink[o.drinkId] = (perDrink[o.drinkId] ?? 0) + (o.qty ?? 1)
    names[o.drinkId] = o.drinkName
  }
  const top3 = Object.entries(perDrink)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([drinkId, cups]) => ({ drinkId, name: names[drinkId], cups }))
  return {
    customers: s.orders.length,
    revenue,
    cost,
    profit: revenue - cost,
    margin: revenue > 0 ? (revenue - cost) / revenue : 0,
    averageScore: s.orders.length > 0 ? s.orders.reduce((a, o) => a + o.overall * (o.qty ?? 1), 0) / cupsOf(s.orders) : 0,
    top3,
    perDrink,
  }
}

export interface DayResult {
  summary: DaySummary
  /** 寫入評價後的飲料清單 */
  drinks: Drink[]
  /** 隔天的熟客（膩感衰減、不滿的熟客可能流失） */
  regulars: Regular[]
  nextRegularId: number
}

/** 結束一天：把評分寫回飲料，更新熟客。 */
export function finishDay(s: DayState, rng: Rng): DayResult {
  const rated = new Map<string, Drink>(s.config.drinks.map((d) => [d.id, d]))
  for (const o of s.orders) rated.set(o.drinkId, recordRating(rated.get(o.drinkId)!, o.overall))
  const regulars: Regular[] = []
  for (const r of s.regulars) {
    if (r.unhappy && rng() < REGULAR_CHURN_P) continue
    const bored: Record<string, number> = {}
    for (const [id, v] of Object.entries(r.bored)) {
      const nv = v - SATIETY_DECAY_PER_DAY
      if (nv > 0) bored[id] = nv
    }
    regulars.push({ ...r, bored, unhappy: false })
  }
  return {
    summary: summarize(s),
    drinks: s.config.drinks.map((d) => rated.get(d.id)!),
    regulars,
    nextRegularId: s.nextRegularId,
  }
}
