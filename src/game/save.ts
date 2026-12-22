import { START_FAME, START_REPUTATION } from '../data/business'
import { DISTRICT_IDS, START_DISTRICT, type DistrictId } from '../data/districts'
import { SUGAR_LEVELS } from '../data/scoring'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { MAX_LEVEL } from '../data/levels'
import { SAVE_KEY, SAVE_SLOTS, SAVE_VERSION, SHOP_NAME_MAX, TERMS } from '../data/run'
import { WEATHER_NAMES } from '../data/weather'
import { MAINTENANCE, MARKETING, MAX_MARKETING, START_CLEANLINESS } from '../data/marketing'
import type { Plan } from './marketing'
import type { GameData } from './run'
import type { DayRecord } from './report'
import { newTrend } from './trends'
import { EVENTS } from '../data/events'
import { DAY_TYPES } from '../data/school'
import { FACTORY_DAYS } from '../data/factory'
import { newEvents } from './events'
import { TREND_CATEGORY_LEVEL } from '../data/trends'
import { MAX_STAFF } from '../data/recruit'
import { POSTS, STAFF_MAX_LEVEL, STARTERS, FATIGUE_MAX, type PostId } from '../data/staff'
import { hiredCount, newHired, starterStaff, type HiredStaff } from './interview'
import { expToNext, profileOf } from './staff'
import { legacyHonors, type HonorState } from './honors'
import { CONTESTS, ANNUAL_NAMES } from '../data/honors'
import { ACHIEVEMENTS } from '../data/achievements'

// 存檔：5 個存檔格放在同一個 localStorage key（SAVE_KEY）。
// 只有玩家按「儲存」才會寫入；讀到壞資料一律當作「損毀」處理，不丟例外。

export interface SaveData extends GameData {
  version: number
  /** 存檔時間（毫秒時間戳） */
  savedAt: number
}

/** 只用到 localStorage 的三個方法，方便測試時換成假的。 */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export type SlotView = { kind: 'empty' } | { kind: 'ok'; data: SaveData } | { kind: 'broken' }

export function toSave(game: GameData, now: number): SaveData {
  return { ...game, version: SAVE_VERSION, savedAt: now }
}

/** 存檔轉回遊戲狀態（去掉版本號與時間）。 */
export function fromSave(save: SaveData): GameData {
  const { version: _v, savedAt: _t, ...game } = save
  return game
}

// ---------- 驗證 ----------

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown, min: number, max: number): v is number => isNum(v) && Number.isInteger(v) && v >= min && v <= max
const isStr = (v: unknown): v is string => typeof v === 'string'
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr)
const isNumRecord = (v: unknown): boolean => isObj(v) && Object.values(v).every(isNum)

const isDistrict = (v: unknown): v is DistrictId => isStr(v) && (DISTRICT_IDS as readonly string[]).includes(v)

const BASE_IDS = new Set(BASE_TEAS.map((t) => t.id))
const INGREDIENT_IDS = new Set(INGREDIENTS.map((i) => i.id))
const METHOD_IDS = new Set(METHODS.map((m) => m.id))
const TASTE_KEYS = ['sweet', 'sour', 'bitter', 'rich', 'aroma']
const PORTIONS = ['less', 'normal', 'more']
const MARKETING_IDS = new Set(MARKETING.map((m) => m.id))
const MAINTENANCE_IDS = new Set(MAINTENANCE.map((m) => m.id))
const EVENT_IDS = new Set(EVENTS.map((e) => e.id))
const CONTEST_IDS = new Set([...CONTESTS.map((c) => c.id), ...Object.keys(ANNUAL_NAMES)])
const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id))
const DAY_NUM_FIELDS = ['visitors', 'cups', 'revenue', 'cost', 'profit', 'salary', 'rent', 'net', 'margin', 'averageScore', 'abandoned', 'noBuy']

function validDrink(d: unknown): boolean {
  if (!isObj(d) || !isStr(d.id) || !isStr(d.name) || !isNum(d.price) || typeof d.listed !== 'boolean') return false
  if (!isNum(d.ratingSum) || !isNum(d.ratingCount)) return false
  const m = d.mix
  if (!isObj(m) || !isStr(m.baseTeaId) || !BASE_IDS.has(m.baseTeaId)) return false
  if (!isStr(m.methodId) || !METHOD_IDS.has(m.methodId)) return false
  if (!isStr(m.sugar) || !(SUGAR_LEVELS as readonly string[]).includes(m.sugar)) return false
  if (m.temperature !== 'ice' && m.temperature !== 'hot') return false
  return (
    Array.isArray(m.ingredients) &&
    m.ingredients.every((i) => isObj(i) && isStr(i.id) && INGREDIENT_IDS.has(i.id) && isStr(i.portion) && PORTIONS.includes(i.portion))
  )
}

function validRecord(r: unknown): boolean {
  if (!isObj(r)) return false
  if (!isInt(r.dayIndex, 1, 1e6) || !isInt(r.monthIndex, 1, 1e6) || !isInt(r.month, 1, 12) || !isInt(r.day, 1, 31) || !isInt(r.weekday, 0, 6)) return false
  if (!isStr(r.weather) || !(r.weather in WEATHER_NAMES)) return false
  if (!DAY_NUM_FIELDS.every((k) => isNum(r[k]))) return false
  if (r.promo !== undefined && !isNum(r.promo)) return false
  // 後來加的統計欄位：舊存檔沒有，有的話要是數字
  if (['complaints', 'clean', 'iceCups', 'iceScore', 'hotCups', 'hotScore', 'rushCups', 'bulkCups', 'bigOrder'].some((k) => r[k] !== undefined && !isNum(r[k]))) return false
  if (r.events !== undefined && !isStrArr(r.events)) return false
  if (r.factoryDay !== undefined && !(isStr(r.factoryDay) && r.factoryDay in FACTORY_DAYS)) return false
  if (r.dayType !== undefined && !(isStr(r.dayType) && r.dayType in DAY_TYPES)) return false
  return isObj(r.perDrink) && Object.values(r.perDrink).every((d) => isObj(d) && isStr(d.name) && isNum(d.cups) && isNum(d.revenue) && isNum(d.scoreSum))
}

function validRegular(r: unknown): boolean {
  if (!isObj(r) || !isStr(r.id) || !isStr(r.segmentId) || !isStr(r.name) || !isStr(r.gender)) return false
  if (!isObj(r.prefs) || !TASTE_KEYS.every((k) => isNum((r.prefs as Obj)[k]))) return false
  return isNum(r.visits) && isNum(r.satisfaction) && isNumRecord(r.bored) && typeof r.unhappy === 'boolean'
}

function validShop(s: unknown): boolean {
  if (!isObj(s) || !isStrArr(s.unlocked) || !isStrArr(s.buffs)) return false
  if (!isNumRecord(s.items) || !isNumRecord(s.equipment)) return false
  if (!isObj(s.survey) || !Object.values(s.survey).every(isStrArr)) return false
  const st = s.stock
  return isObj(st) && isNum(st.day) && isStrArr(st.goods) && isStrArr(st.items)
}

function validPlan(p: unknown): p is Plan {
  if (!isObj(p) || !isStrArr(p.marketing) || !isStrArr(p.maintenance) || !isNumRecord(p.heat)) return false
  return (
    p.marketing.length <= MAX_MARKETING &&
    new Set(p.marketing).size === p.marketing.length &&
    p.marketing.every((id) => MARKETING_IDS.has(id)) &&
    new Set(p.maintenance).size === p.maintenance.length &&
    p.maintenance.every((id) => MAINTENANCE_IDS.has(id))
  )
}

function validTrend(t: unknown): boolean {
  if (!isObj(t) || !isNum(t.quietUntil)) return false
  if (t.active === null) return true
  const a = t.active
  return isObj(a) && isStr(a.category) && a.category in TREND_CATEGORY_LEVEL && isNum(a.startDay) && isNum(a.endDay) && a.endDay >= a.startDay
}

function validEvents(e: unknown): boolean {
  if (!isObj(e) || !isNumRecord(e.last)) return false
  if (e.today === null) return true
  const t = e.today
  return isObj(t) && isStr(t.id) && EVENT_IDS.has(t.id) && isNum(t.startDay) && isNum(t.endDay) && t.endDay >= t.startDay && isNum(t.rand) && t.rand >= 0 && t.rand <= 1
}

function validStamp(s: unknown): boolean {
  return isObj(s) && isInt(s.dayIndex, 1, 1e6) && isInt(s.month, 1, 12) && isInt(s.day, 1, 31)
}

function validStat(s: unknown): boolean {
  return isObj(s) && isNum(s.revenue) && isNum(s.cups) && isNum(s.avg)
}

function validBoard(b: unknown): boolean {
  if (isObj(b) && b.district !== undefined && !isDistrict(b.district)) return false
  if (!isObj(b) || !isInt(b.monthIndex, 1, 1e6) || !isInt(b.month, 1, 12) || !validStamp(b.stamp)) return false
  if (!validStat(b.player) || !validStat(b.rival) || (b.rank !== 1 && b.rank !== 2)) return false
  return b.complaints === null || isNum(b.complaints)
}

function validResult(r: unknown): boolean {
  if (!isObj(r) || (r.kind !== 'contest' && r.kind !== 'annual') || !isStr(r.id) || !CONTEST_IDS.has(r.id)) return false
  if (!isInt(r.year, 1, 1e6) || !validStamp(r.stamp) || typeof r.won !== 'boolean' || !isStr(r.note)) return false
  return (r.playerScore === undefined || isNum(r.playerScore)) && (r.rivalScore === undefined || isNum(r.rivalScore))
}

/** 成就與排行紀錄：未知的成就 id（日後版本移除的）直接忽略，不算壞檔。 */
function parseHonors(raw: unknown, history: DayRecord[]): HonorState | undefined {
  if (raw === undefined) return legacyHonors(history)
  if (!isObj(raw) || !isObj(raw.unlocked) || !Array.isArray(raw.boards) || !Array.isArray(raw.results)) return undefined
  if (!raw.boards.every(validBoard) || !raw.results.every(validResult)) return undefined
  if (!isInt(raw.streak, 0, 1e6) || !isInt(raw.bestStreak, 0, 1e6) || !isInt(raw.zeroMonths, 0, 1e6) || !isInt(raw.settledMonth, 0, 1e6)) return undefined
  if (!isStrArr(raw.majorKinds) || !isStrArr(raw.creativeDrinks)) return undefined
  const carried = raw.carried
  if (carried !== undefined && !(isObj(carried) && isNum(carried.cups) && isNum(carried.revenue) && (carried.days === undefined || isNum(carried.days)))) return undefined
  const grand = raw.grand
  if (grand !== undefined && !(isObj(grand) && isNum(grand.attempts) && isNum(grand.wins) && isNum(grand.bestTotal) && (grand.firstWin === undefined || validStamp(grand.firstWin)))) return undefined
  if (raw.school !== undefined && !isNumRecord(raw.school)) return undefined
  if (raw.factory !== undefined && !isNumRecord(raw.factory)) return undefined
  const unlocked: HonorState['unlocked'] = {}
  for (const [id, st] of Object.entries(raw.unlocked)) {
    if (!validStamp(st)) return undefined
    if (ACHIEVEMENT_IDS.has(id)) unlocked[id] = st as HonorState['unlocked'][string]
  }
  return { ...(raw as unknown as HonorState), unlocked }
}

function validSignature(s: unknown, drinks: readonly { id: string }[]): boolean {
  if (s === null) return true
  return isObj(s) && isStr(s.drinkId) && drinks.some((d) => d.id === s.drinkId) && isNum(s.cups) && s.cups >= 0
}

/**
 * 員工名冊：驗證並補齊欄位。回傳 undefined 代表壞資料。
 * 舊存檔的員工沒有崗位與狀態欄位：補成替補、1 級、不累；沒有基本員工的舊存檔補上開局的 3 位。
 */
function parseStaff(list: unknown): HiredStaff[] | undefined {
  if (!Array.isArray(list)) return undefined
  const ids = new Set<string>()
  const out: HiredStaff[] = []
  for (const h of list) {
    if (!isObj(h) || !isStr(h.id) || !profileOf(h.id) || ids.has(h.id)) return undefined
    if (!isInt(h.wage, 1, 1e6) || !isInt(h.hiredDay, 0, 1e6)) return undefined
    const post = h.post === undefined ? (STARTERS.find((s) => s.id === h.id)?.post ?? null) : h.post
    if (post !== null && !POSTS.includes(post as PostId)) return undefined
    const level = h.level === undefined ? 1 : h.level
    if (!isInt(level, 1, STAFF_MAX_LEVEL)) return undefined
    const exp = h.exp === undefined ? 0 : h.exp
    const need = expToNext(level)
    if (!isNum(exp) || exp < 0 || (need !== null ? exp >= need : exp !== 0)) return undefined
    const fatigue = h.fatigue === undefined ? 0 : h.fatigue
    if (!isNum(fatigue) || fatigue < 0 || fatigue > FATIGUE_MAX) return undefined
    const sickDays = h.sickDays === undefined ? 0 : h.sickDays
    if (!isInt(sickDays, 0, 99)) return undefined
    const off = h.off === undefined ? false : h.off
    if (typeof off !== 'boolean') return undefined
    ids.add(h.id)
    out.push({ ...newHired(h.id, h.wage as number, h.hiredDay as number, post as PostId | null), level, exp, fatigue, sickDays, off })
  }
  if (hiredCount(out) > MAX_STAFF) return undefined
  const missing = starterStaff().filter((s) => !ids.has(s.id))
  return [...missing, ...out]
}

/** 驗證一個存檔格的內容；通過回傳 SaveData，否則 undefined（不丟例外）。 */
export function parseSave(raw: unknown): SaveData | undefined {
  if (!isObj(raw) || raw.version !== SAVE_VERSION || !isNum(raw.savedAt)) return undefined
  const c = raw.config
  if (!isObj(c) || !isStr(c.shopName) || c.shopName.length === 0 || c.shopName.length > SHOP_NAME_MAX) return undefined
  if (!isInt(c.startMonth, 1, 12) || !isStr(c.term) || !TERMS.some((t) => t.id === c.term)) return undefined
  if (!isInt(raw.level, 1, MAX_LEVEL) || !isInt(raw.month, 1, 12)) return undefined
  const d = raw.date
  if (!isObj(d) || !isInt(d.day, 1, 31) || !isInt(d.weekday, 0, 6)) return undefined
  if (!isStr(raw.weather) || !(raw.weather in WEATHER_NAMES)) return undefined
  if (!Array.isArray(raw.regulars) || !raw.regulars.every(validRegular) || !isInt(raw.nextRegularId, 1, 1e9)) return undefined
  if (!isStrArr(raw.book)) return undefined
  if (!Array.isArray(raw.drinks) || !raw.drinks.every(validDrink) || !isInt(raw.nextDrinkId, 1, 1e9)) return undefined
  if (!Array.isArray(raw.history) || !raw.history.every(validRecord)) return undefined
  const w = raw.wallet
  if (!isObj(w) || !isNum(w.cash) || !isInt(w.debtDays, 0, 1e6) || typeof w.bankrupt !== 'boolean') return undefined
  if (!validShop(raw.shop)) return undefined
  // 知名度、口碑是後來加的欄位：舊存檔沒有就用開局值，不必升版本
  const fame = raw.fame === undefined ? START_FAME : raw.fame
  const reputation = raw.reputation === undefined ? START_REPUTATION : raw.reputation
  if (!isNum(fame) || fame < 0 || !isNum(reputation) || reputation < 0 || reputation > 100) return undefined
  // 清潔度、行銷維護設定也是後來加的欄位：舊存檔沒有就用開局值
  const cleanliness = raw.cleanliness === undefined ? START_CLEANLINESS : raw.cleanliness
  if (!isNum(cleanliness) || cleanliness < 0 || cleanliness > 100) return undefined
  const plan = raw.plan === undefined ? { marketing: [], maintenance: [], heat: {} } : raw.plan
  if (!validPlan(plan)) return undefined
  // 流行風潮、招牌也是後來加的欄位：舊存檔沒有就用開局值
  const trend = raw.trend === undefined ? newTrend() : raw.trend
  const signature = raw.signature === undefined ? null : raw.signature
  // 隨機事件也是後來加的欄位：舊存檔沒有就當作沒有事件
  const events = raw.events === undefined ? newEvents() : raw.events
  if (!validEvents(events)) return undefined
  // 員工名冊也是後來加的欄位：舊存檔沒有就只有開局的基本員工
  const staff = parseStaff(raw.staff === undefined ? [] : raw.staff)
  if (!staff) return undefined
  const honors = parseHonors(raw.honors, raw.history as DayRecord[])
  if (!honors) return undefined
  // 地區與通關紀錄是後來加的欄位：舊存檔都在住宅區，已到 LV5 的算通關
  const districtId = raw.districtId === undefined ? START_DISTRICT : raw.districtId
  if (!isDistrict(districtId)) return undefined
  const cleared = raw.cleared === undefined ? (raw.level >= MAX_LEVEL ? [districtId] : []) : raw.cleared
  if (!Array.isArray(cleared) || !cleared.every(isDistrict)) return undefined
  if (!validTrend(trend) || !validSignature(signature, raw.drinks as { id: string }[])) return undefined
  return { ...raw, districtId, cleared, fame, reputation, cleanliness, plan, trend, events, signature, staff, honors } as unknown as SaveData
}

// ---------- 讀寫 ----------

interface Store {
  /** 格式版本；高於目前版本代表存檔來自較新的遊戲，不可覆寫 */
  version: number
  slots: unknown[]
}

type StoreRead = { kind: 'none' } | { kind: 'ok'; store: Store } | { kind: 'broken' } | { kind: 'newer' }

function readStore(storage: StorageLike): StoreRead {
  let text: string | null
  try {
    text = storage.getItem(SAVE_KEY)
  } catch {
    return { kind: 'broken' }
  }
  if (text === null) return { kind: 'none' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { kind: 'broken' }
  }
  if (!isObj(raw) || !isNum(raw.version) || !Array.isArray(raw.slots)) return { kind: 'broken' }
  if (raw.version > SAVE_VERSION) return { kind: 'newer' }
  const slots = Array.from({ length: SAVE_SLOTS }, (_, i) => (raw.slots as unknown[])[i] ?? null)
  return { kind: 'ok', store: { version: raw.version, slots } }
}

export interface SlotsResult {
  slots: SlotView[]
  /** 整份存檔資料讀不出來（JSON 壞掉、格式不對，或來自較新版本） */
  problem?: 'broken' | 'newer'
}

/** 讀出 5 個存檔格。任何壞資料都只會讓該格顯示「損毀」，不會丟例外。 */
export function readSlots(storage: StorageLike): SlotsResult {
  const r = readStore(storage)
  const empty: SlotView[] = Array.from({ length: SAVE_SLOTS }, () => ({ kind: 'empty' }))
  if (r.kind === 'none') return { slots: empty }
  if (r.kind !== 'ok') return { slots: empty, problem: r.kind }
  const slots = r.store.slots.map((s): SlotView => {
    if (s === null) return { kind: 'empty' }
    const data = parseSave(s)
    return data ? { kind: 'ok', data } : { kind: 'broken' }
  })
  return { slots }
}

export type WriteResult = { ok: true } | { ok: false; error: string }

function persist(storage: StorageLike, slots: unknown[]): WriteResult {
  try {
    if (slots.every((s) => s === null)) storage.removeItem(SAVE_KEY)
    else storage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, slots }))
    return { ok: true }
  } catch {
    return { ok: false, error: '無法寫入瀏覽器儲存空間（可能已滿，或瀏覽器禁止儲存）' }
  }
}

function writableSlots(storage: StorageLike): { slots: unknown[] } | { error: string } {
  const r = readStore(storage)
  if (r.kind === 'newer') return { error: '存檔來自較新版本的遊戲，為避免覆蓋，無法寫入' }
  return { slots: r.kind === 'ok' ? r.store.slots : Array.from({ length: SAVE_SLOTS }, () => null) }
}

/** 寫入指定存檔格（0 起算）。其他格（包含損毀的）原樣保留。 */
export function writeSlot(storage: StorageLike, index: number, save: SaveData): WriteResult {
  if (!Number.isInteger(index) || index < 0 || index >= SAVE_SLOTS) return { ok: false, error: '沒有這個存檔格' }
  const w = writableSlots(storage)
  if ('error' in w) return { ok: false, error: w.error }
  w.slots[index] = save
  return persist(storage, w.slots)
}

/** 刪除指定存檔格；全部格子都空了就移除整個 key。 */
export function deleteSlot(storage: StorageLike, index: number): WriteResult {
  if (!Number.isInteger(index) || index < 0 || index >= SAVE_SLOTS) return { ok: false, error: '沒有這個存檔格' }
  const r = readStore(storage)
  if (r.kind === 'newer') return { ok: false, error: '存檔來自較新版本的遊戲，為避免覆蓋，無法刪除' }
  if (r.kind === 'broken') {
    // 整份資料已壞，沒有可保留的內容：直接清掉
    try {
      storage.removeItem(SAVE_KEY)
      return { ok: true }
    } catch {
      return { ok: false, error: '無法清除瀏覽器儲存空間' }
    }
  }
  if (r.kind === 'none') return { ok: true }
  r.store.slots[index] = null
  return persist(storage, r.store.slots)
}
