// 整體平衡檢查用的整局模擬：照 App.tsx 的一天流程，用純函式把遊戲從開局玩到 LV5（或破產）。
// 三種打法：亂玩、普通、最佳化。只讀遊戲規則與資料檔，不改任何遊戲邏輯。
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { DISTRICTS, START_DISTRICT, type DistrictId } from '../data/districts'
import { EMPLOYEES } from '../data/employees'
import { BASE_TEAS, INGREDIENTS } from '../data/ingredients'
import { MAX_LEVEL } from '../data/levels'
import { MAX_MARKETING } from '../data/marketing'
import { MAX_STAFF } from '../data/recruit'
import { SUGAR_LEVELS, type Portion, type SugarLevel } from '../data/scoring'
import { CLASSIC_RECIPES } from '../data/recipes'
import { nextDate } from '../game/calendar'
import { cupsOf, finishDay, recruit, startDay, tick, type DayState, type Order } from '../game/day'
import { createDrink, isOnSale, listBlock, maxListed, recordRating, setListed, suggestedPrice, type Drink } from '../game/drinks'
import { applyEventMods, applyStaffEvent, eventMods, resolveToday, rollEvent } from '../game/events'
import { dailyFees, pay, settleWallet } from '../game/finance'
import { achievementCounts, settleDay } from '../game/honors'
import { hire, hiredCount } from '../game/interview'
import { applyRepDelta, mergeMods, nextCleanliness, nextHeat, planCost, planEffects, toggleMarketing, toggleMaintenance, type Plan } from '../game/marketing'
import { availableBaseTeas, availableMethods, cupCost, ingredientLock, maxIngredients, type MixState } from '../game/mixing'
import { appraise, budgetOf, buildMenu, buyProbability } from '../game/order'
import { eventDayType } from '../game/factory'
import { recipeKey } from '../game/recipes'
import { appendRecord, buildDayRecord, currentMonthRevenue } from '../game/report'
import { newGame, type GameData } from '../game/run'
import { drawTasters, scoreRecipe, type Rng } from '../game/scoring'
import { applySeason } from '../game/season'
import { districtSegments, buyEquipment, buyGoods, buyItem, consumeBuffs, rollStock, unlockedSet, useItem, visibleGoods, visibleItems } from '../game/shop'
import { addSignatureCups, effectiveSignatureBonus, setSignature } from '../game/signature'
import { assignPost, crewMods, planDuty, settleStaffDay, staffBuffs } from '../game/staff'
import { advanceTrend, runningTrend } from '../game/trends'
import { checkLevelUp, nextFame, nextReputation, operatingMods } from '../game/upgrade'
import { feelTemp, rollWeather } from '../game/weather'
import { POSTS } from '../data/staff'

export type StrategyId = 'chaos' | 'normal' | 'optimal'
export const STRATEGY_NAMES: Readonly<Record<StrategyId, string>> = { chaos: '亂玩', normal: '普通', optimal: '最佳化' }

// ---------- 亂數 ----------

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pickOne = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)]
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------- 結果 ----------

export interface DrinkTotals {
  name: string
  cups: number
  revenue: number
  profit: number
}

export interface GameResult {
  strategy: StrategyId
  seed: number
  startMonth: number
  /** 各等級達成時的營業天數（已營業天數）；沒達到沒有鍵 */
  levelDay: Record<number, number>
  endDay: number
  bankrupt: boolean
  reachedMax: boolean
  finalCash: number
  totalRevenue: number
  totalProfit: number
  peakDailyCups: number
  totalCups: number
  /** 以 配方＋冰熱 為鍵的銷售合計 */
  drinks: Record<string, DrinkTotals>
  /** 單一杯占整局毛利的最大比例 */
  topDrinkShare: number
  /** 各等級平均每日營收（到達該等級前的最後 14 天，除錯用） */
  achievements: number
  /** 結束時的狀態（除錯用） */
  final: { level: number; fame: number; reputation: number; cleanliness: number; monthRevenue: number; staff: number }
}

export interface SimOptions {
  strategy: StrategyId
  seed: number
  startMonth: number
  /** 模擬哪一區（預設住宅區） */
  district?: DistrictId
  /** 最多模擬幾天（到 LV5 就提早結束） */
  maxDays: number
  /** 每天打烊後呼叫（除錯、畫趨勢用） */
  onDay?: (info: { day: number; level: number; cups: number; revenue: number; visitors: number; abandoned: number; noBuy: number; fame: number; reputation: number; cleanliness: number; cash: number; listed: number; avg: number }) => void
}

// ---------- 打法參數 ----------

interface Profile {
  /** 每位路人被玩家點擊招攬的機率 */
  clickRate: number
  /** 現金低於「當日固定支出 × 此倍數 + 底」不亂花 */
  reserveDays: number
  /** 招牌、價格是否精算 */
  smart: boolean
}

const PROFILES: Readonly<Record<StrategyId, Profile>> = {
  chaos: { clickRate: 0.1, reserveDays: 0, smart: false },
  normal: { clickRate: 0.45, reserveDays: 8, smart: false },
  optimal: { clickRate: 0.9, reserveDays: 3, smart: true },
}

// ---------- 模擬狀態 ----------

interface Sim {
  g: GameData
  rng: Rng
  profile: Profile
  strategy: StrategyId
  /** 上次調整菜單的日序 */
  lastMenuDay: number
  /** 各種打法自己的記憶（例如已嘗試的配方數） */
  memo: { menuLevel: number; menuMonth: number; lastHire: number }
}

// 目前模擬那一區的客群（每局開始時設定）
let SEG_LIST: { seg: (typeof CUSTOMER_SEGMENTS)[number]; w: number }[] = []
let SEG_WEIGHT_SUM = 0

function useSegments(districtId: DistrictId) {
  const weights = DISTRICTS[districtId].segmentWeights
  SEG_LIST = districtSegments(districtId).map((seg) => ({ seg, w: weights[seg.id] }))
  SEG_WEIGHT_SUM = SEG_LIST.reduce((a, s) => a + s.w, 0)
}

// ---------- 配方候選 ----------

interface Pool {
  bases: string[]
  ingredients: string[]
  methods: string[]
  max: number
}

function poolOf(sim: Sim): Pool {
  const { g } = sim
  const un = unlockedSet(g.shop)
  return {
    bases: availableBaseTeas(g.level, un).map((t) => t.id),
    ingredients: INGREDIENTS.filter((i) => ingredientLock(i, g.level, g.month, un) === undefined).map((i) => i.id),
    methods: availableMethods(g.level, un).map((m) => m.id),
    max: maxIngredients(g.level),
  }
}

function seasonTemperature(month: number): 'ice' | 'hot' {
  return month >= 5 && month <= 10 ? 'ice' : month === 4 || month === 11 ? 'ice' : 'hot'
}

function randomMix(pool: Pool, rng: Rng, opts: { teaOnly: boolean; portions: boolean; month: number }): MixState {
  const bases = opts.teaOnly ? pool.bases.filter((b) => b !== 'water') : pool.bases
  const base = pickOne(bases.length > 0 ? bases : pool.bases, rng)
  const n = 1 + Math.floor(rng() * Math.min(3, pool.max))
  const ids = new Set<string>()
  for (let i = 0; i < n && pool.ingredients.length > 0; i++) ids.add(pickOne(pool.ingredients, rng))
  const method = rng() < 0.8 ? 'normal' : pickOne(pool.methods, rng)
  const portions: Portion[] = ['less', 'normal', 'more']
  const temperature = method === 'normal' ? seasonTemperature(opts.month) : 'ice'
  return {
    baseTeaId: base,
    ingredients: [...ids].map((id) => ({ id, portion: opts.portions ? pickOne(portions, rng) : 'normal' })),
    sugar: pickOne(SUGAR_LEVELS as readonly SugarLevel[], rng),
    methodId: method,
    temperature,
  }
}

function tempFeel(month: number) {
  // 下午的多雲天氣，代表一天的平均體感
  return feelTemp(month, 'cloudy', 15)
}

/** 這杯對「隨機一位上門客人」的期望毛利，以及對各客群的單杯價值（最佳化用）。 */
function mixValue(mix: MixState, price: number, month: number, level: number, districtId: DistrictId): { perSeg: number[]; mean: number; avgScore: number } {
  const drink: Drink = { id: 'tmp', name: 'tmp', mix, price, listed: true, ratingSum: 0, ratingCount: 0 }
  const entry = buildMenu([drink], level, month)[0]
  if (!entry) return { perSeg: SEG_LIST.map(() => 0), mean: 0, avgScore: 0 }
  const feel = tempFeel(month) + (DISTRICTS[districtId].heatShift ?? 0)
  const perSeg: number[] = []
  let mean = 0
  let score = 0
  let wsum = 0
  for (const { seg, w } of SEG_LIST) {
    if (entry.alcohol && seg.noAlcohol) {
      perSeg.push(0)
      continue
    }
    const a = appraise(entry, seg.id, seg.prefs, feel, 0, price, 0, { sensitivity: DISTRICTS[districtId].priceSensitivity, budget: budgetOf(districtId, seg.id) })
    const v = buyProbability(a) * (price - entry.cost)
    perSeg.push(v)
    mean += (v * w) / SEG_WEIGHT_SUM
    score += a.overall * w
    wsum += w
  }
  return { perSeg, mean, avgScore: wsum > 0 ? score / wsum : 0 }
}

const PRICE_MULTS = [1, 1.1, 1.2, 1.35, 1.5]

// ---------- 飲料操作 ----------

function describeMix(mix: MixState): string {
  const base = BASE_TEAS.find((t) => t.id === mix.baseTeaId)?.name ?? mix.baseTeaId
  const ings = mix.ingredients.map((i) => INGREDIENTS.find((x) => x.id === i.id)?.name ?? i.id).join('+')
  const m = mix.methodId === 'normal' ? '' : mix.methodId === 'blended' ? '冰沙' : '雪泡'
  return `${base}+${ings || '無'}${m}（${mix.temperature === 'ice' ? '冰' : '熱'}）`
}

/** 以 配方＋冰熱 為鍵（不含價格、份量），統計時合併同一杯。 */
export function drinkKey(mix: MixState): string {
  return `${recipeKey(mix.baseTeaId, mix.methodId, mix.sugar, mix.ingredients.map((i) => i.id))}|${mix.temperature}`
}

function addDrink(sim: Sim, mix: MixState, price: number): Drink | undefined {
  const g = sim.g
  const key = drinkKey(mix)
  if (g.drinks.some((d) => drinkKey(d.mix) === key)) return undefined
  const d = createDrink(`d${g.nextDrinkId++}`, describeMix(mix).slice(0, 12) + g.nextDrinkId, price, mix)
  g.drinks = [...g.drinks, d]
  return d
}

function list(sim: Sim, id: string, on: boolean) {
  const g = sim.g
  g.drinks = setListed(g.drinks, id, on, g.level, g.month)
}

const onSale = (sim: Sim) => sim.g.drinks.filter((d) => isOnSale(d, sim.g.level, sim.g.month))

// ---------- 打法：菜單 ----------

function chaosMenu(sim: Sim) {
  const { g, rng } = sim
  const pool = poolOf(sim)
  // 亂玩：不試喝、不看成本，隨機配、隨機定價
  while (onSale(sim).length < Math.min(maxListed(g.level), 2 + Math.floor(rng() * 3))) {
    const mix = randomMix(pool, rng, { teaOnly: false, portions: true, month: g.month })
    const cost = cupCost(mix, g.month)
    const price = Math.max(1, Math.round(suggestedPrice(cost) * (0.6 + rng() * 1.8)))
    const d = addDrink(sim, mix, price)
    if (d) list(sim, d.id, true)
    else break
  }
  // 偶爾亂改價
  if (rng() < 0.05) {
    const d = pickOne(onSale(sim), rng)
    if (d) g.drinks = g.drinks.map((x) => (x.id === d.id ? { ...x, price: Math.max(1, Math.round(suggestedPrice(cupCost(x.mix, g.month)) * (0.6 + rng() * 1.8))) } : x))
  }
}

/** 普通玩家：用調配頁的試喝（4 位試飲員）挑，定價用建議價；季節變了就換冰熱。 */
function normalMenu(sim: Sim) {
  const { g, rng } = sim
  const pool = poolOf(sim)
  const target = Math.min(maxListed(g.level), 3 + g.level)
  // 季節不合：換成另一個冰熱的同配方
  for (const d of onSale(sim)) {
    const want = seasonTemperature(g.month)
    if (d.mix.temperature !== want && d.mix.methodId === 'normal') {
      list(sim, d.id, false)
      const swapped = { ...d.mix, temperature: want }
      const nd = addDrink(sim, swapped, d.price)
      if (nd) list(sim, nd.id, true)
    }
  }
  // 太爛的下架
  for (const d of onSale(sim)) {
    if (d.ratingCount >= 40 && d.ratingSum / d.ratingCount < 5.2) list(sim, d.id, false)
  }
  let tries = 0
  while (onSale(sim).length < target && tries++ < 8) {
    // 試調 6 杯，每杯試喝 4 位，挑平均最高的；低於 6.5 重來
    let best: { mix: MixState; avg: number } | undefined
    for (let i = 0; i < 6; i++) {
      const mix = randomMix(pool, rng, { teaOnly: true, portions: false, month: g.month })
      const recipe = { baseTeaId: mix.baseTeaId, ingredients: mix.ingredients, sugar: mix.sugar, methodId: mix.methodId }
      const alc = mix.ingredients.some((x) => INGREDIENTS.find((y) => y.id === x.id)?.alcohol)
      const tasters = drawTasters(rng, alc, undefined, g.districtId)
      const avg = tasters.reduce((a, t) => a + scoreRecipe(recipe, t.prefs).score, 0) / tasters.length
      if (!best || avg > best.avg) best = { mix, avg }
    }
    if (best && best.avg >= 6.5) {
      const price = suggestedPrice(cupCost(best.mix, g.month))
      const d = addDrink(sim, best.mix, price)
      if (d && listBlock(g.drinks, d, g.level, g.month) === undefined) list(sim, d.id, true)
    }
  }
}

/** 最佳化：枚舉大量候選，用評分公式算出對各客群的期望毛利，貪心挑出互補的菜單，並找最佳價格。 */
function optimalMenu(sim: Sim) {
  const { g, rng } = sim
  const pool = poolOf(sim)
  const slots = maxListed(g.level)
  const temp = seasonTemperature(g.month)
  type Cand = { mix: MixState; price: number; perSeg: number[]; mean: number }
  const cands: Cand[] = []
  const consider = (mix0: MixState) => {
    const mix: MixState = { ...mix0, temperature: mix0.methodId === 'normal' ? temp : 'ice' }
    const cost = cupCost(mix, g.month)
    const ref = suggestedPrice(cost)
    let best: Cand | undefined
    for (const pm of PRICE_MULTS) {
      const price = Math.round(ref * pm)
      const v = mixValue(mix, price, g.month, g.level, g.districtId)
      if (!best || v.mean > best.mean) best = { mix, price, perSeg: v.perSeg, mean: v.mean }
    }
    if (best) cands.push(best)
  }
  // 經典配方：玩家靠評語與配方冊發現後，會直接用；最佳化視為全知
  for (const c of CLASSIC_RECIPES) {
    if (c.level > g.level) continue
    const method = c.methodId ?? 'normal'
    if (!pool.bases.includes(c.baseTeaId) || !pool.methods.includes(method)) continue
    if (!c.ingredientIds.every((id) => pool.ingredients.includes(id))) continue
    consider({ baseTeaId: c.baseTeaId, ingredients: c.ingredientIds.map((id) => ({ id, portion: 'normal' as Portion })), sugar: c.sugar, methodId: method, temperature: temp })
  }
  // 原創配方：大量隨機取樣
  for (let i = 0; i < 700; i++) consider(randomMix(pool, rng, { teaOnly: false, portions: true, month: g.month }))
  // 已有的飲料也列入候選（讓換季、換等級時能保留好的）
  for (const d of g.drinks) if (isOnSale(d, g.level, g.month) || d.mix.temperature === temp) {
    const mix = { ...d.mix, temperature: d.mix.methodId === 'normal' ? temp : 'ice' }
    const v = mixValue(mix, d.price, g.month, g.level, g.districtId)
    cands.push({ mix, price: d.price, perSeg: v.perSeg, mean: v.mean })
  }
  // 貪心：每次挑「讓各客群最佳單杯價值加總增加最多」的候選
  const bestSeg = SEG_LIST.map(() => 0)
  const chosen: Cand[] = []
  const used = new Set<string>()
  for (let slot = 0; slot < slots; slot++) {
    let top: Cand | undefined
    let topGain = 0.001
    for (const c of cands) {
      if (used.has(drinkKey(c.mix))) continue
      let gain = 0
      SEG_LIST.forEach(({ w }, i) => {
        gain += Math.max(0, c.perSeg[i] - bestSeg[i]) * w
      })
      if (gain > topGain) {
        topGain = gain
        top = c
      }
    }
    if (!top) break
    chosen.push(top)
    used.add(drinkKey(top.mix))
    top.perSeg.forEach((v, i) => (bestSeg[i] = Math.max(bestSeg[i], v)))
  }
  // 套用：不在選單內的下架，選單內的上架（沒有就新建）
  const keep = new Set(chosen.map((c) => drinkKey(c.mix)))
  for (const d of g.drinks) if (d.listed && !keep.has(drinkKey(d.mix))) list(sim, d.id, false)
  for (const c of chosen) {
    const existing = g.drinks.find((d) => drinkKey(d.mix) === drinkKey(c.mix))
    if (existing) {
      g.drinks = g.drinks.map((d) => (d.id === existing.id ? { ...d, price: c.price, mix: { ...d.mix, temperature: c.mix.temperature } } : d))
      list(sim, existing.id, true)
    } else {
      const d = addDrink(sim, c.mix, c.price)
      if (d) list(sim, d.id, true)
    }
  }
  // 招牌：選賣最多的上架飲料
  const best = [...g.drinks].filter((d) => isOnSale(d, g.level, g.month)).sort((a, b) => b.ratingCount - a.ratingCount)[0]
  if (best && g.signature?.drinkId !== best.id) g.signature = setSignature(g.signature, best.id)
}

// ---------- 打法：採購 ----------

function dailyFixed(sim: Sim): number {
  return dailyFees(sim.g.districtId, sim.g.staff).salary + dailyFees(sim.g.districtId, sim.g.staff).rent
}

function reserve(sim: Sim): number {
  return dailyFixed(sim) * sim.profile.reserveDays + 200
}

function shopping(sim: Sim) {
  const { g, rng, strategy } = sim
  const keep = reserve(sim)
  const budget = () => g.wallet.cash - keep
  if (strategy === 'chaos') {
    // 亂買：看到什麼買什麼（有現金就買），不留預備金
    for (const gd of visibleGoods(g.shop, g.level)) {
      if (rng() < 0.4 && g.wallet.cash >= gd.price) {
        const r = buyGoods(g.wallet, g.shop, g.level, gd.key)
        if (r.ok) ((g.wallet = r.wallet), (g.shop = r.shop))
      }
    }
    for (const id of ['mixer', 'shaker', 'sealer', 'register', 'uniform']) {
      if (rng() < 0.1) {
        const r = buyEquipment(g.wallet, g.shop, g.level, id)
        if (r.ok) ((g.wallet = r.wallet), (g.shop = r.shop))
      }
    }
    return
  }
  // 素材：普通玩家一天最多買一樣便宜的；最佳化會買最划算（便宜、等級高、能讓菜單更好）的幾樣
  const perDay = strategy === 'normal' ? 1 : 3
  for (let n = 0; n < perDay; n++) {
    const goods = visibleGoods(g.shop, g.level).filter((x) => x.price <= budget())
    if (goods.length === 0) break
    goods.sort((a, b) => a.price - b.price)
    // 普通玩家偏好材料，且不太在意季節
    const pick = strategy === 'normal' ? goods[Math.floor(rng() * Math.min(3, goods.length))] : goods[0]
    const r = buyGoods(g.wallet, g.shop, g.level, pick.key)
    if (r.ok) ((g.wallet = r.wallet), (g.shop = r.shop))
  }
  // 設備：依序購買下一階（最佳化：優先出杯速度與制服）
  const order = strategy === 'optimal' ? ['shaker', 'register', 'uniform', 'sealer', 'mixer'] : ['uniform', 'shaker', 'sealer', 'register', 'mixer']
  for (const id of order) {
    const r = buyEquipment({ ...g.wallet, cash: g.wallet.cash - keep }, g.shop, g.level, id)
    if (r.ok) {
      g.wallet = { ...g.wallet, cash: r.wallet.cash + keep }
      g.shop = r.shop
      break
    }
  }
  // 道具：最佳化會買招客、疲勞類便宜道具並使用
  if (strategy === 'optimal') {
    for (const it of visibleItems(g.shop, g.level)) {
      const useful = it.effects.some((e) => e.type === 'recruit' || e.type === 'traffic' || e.type === 'join')
      if (useful && it.price * 6 < Math.max(0, budget())) {
        const r = buyItem(g.wallet, g.shop, g.level, it.id)
        if (r.ok) {
          g.wallet = r.wallet
          g.shop = r.shop
          if (it.kind === 'temporary') {
            const u = useItem(g.shop, it.id)
            if (u.ok) g.shop = u.shop
          }
        }
      }
    }
  }
}

// ---------- 打法：行銷與維護 ----------

function planning(sim: Sim) {
  const { g, rng, strategy } = sim
  let plan: Plan = { ...g.plan, marketing: [], maintenance: [] }
  const tryMarket = (id: string) => {
    const r = toggleMarketing(plan, id)
    if (r.ok) plan = r.plan
  }
  const tryMaint = (id: string) => {
    const r = toggleMaintenance(plan, id)
    if (r.ok) plan = r.plan
  }
  const cash = g.wallet.cash
  const keep = reserve(sim)
  if (strategy === 'chaos') {
    const pool = ['flyer', 'stamp_card', 'half_price', 'discount', 'tasting_stall', 'mascot', 'signboard', 'online_ad', 'influencer', 'sponsor', 'truck']
    const n = Math.floor(rng() * (MAX_MARKETING + 1))
    for (let i = 0; i < n; i++) tryMarket(pickOne(pool, rng))
    if (rng() < 0.3) tryMaint(pickOne(['cleaning', 'fire', 'security', 'repair', 'water', 'pest', 'aircon', 'insurance'], rng))
  } else if (strategy === 'normal') {
    // 普通：便宜的看板＋傳單；有餘裕再換網路廣告；清潔度不夠才開清潔
    const rich = cash - keep
    if (rich > 4000) (tryMarket('online_ad'), tryMarket('signboard'))
    else if (rich > 800) (tryMarket('signboard'), tryMarket('flyer'))
    else if (rich > 300) tryMarket('flyer')
    const need = g.level < MAX_LEVEL ? [0, 40, 60, 75, 85][g.level] ?? 0 : 0
    if (g.cleanliness < need + 12 && rich > 200) tryMaint('cleaning')
    if (rich > 6000) tryMaint('insurance')
  } else {
    // 最佳化：每日預期毛利越高越敢花；挑知名度最划算的兩項，輪流避免副作用
    const rich = cash - keep
    const daily = g.history.length > 3 ? g.history.slice(-5).reduce((a, r) => a + r.profit, 0) / Math.min(5, g.history.length) : 0
    const budgetToday = Math.min(rich, Math.max(150, daily * 0.5))
    const order = ['online_ad', 'influencer', 'tasting_stall', 'signboard', 'flyer', 'mascot']
    for (const id of order) {
      const cost = { online_ad: 250, influencer: 600, tasting_stall: 120, signboard: 90, flyer: 60, mascot: 150 }[id] ?? 999
      if (plan.marketing.length < MAX_MARKETING && cost <= budgetToday - planCost(plan)) tryMarket(id)
    }
    const need = g.level < MAX_LEVEL ? [0, 40, 60, 75, 85][g.level] ?? 0 : 0
    if (g.cleanliness < need + 8 && rich > 100) tryMaint('cleaning')
    if (rich > 2000) (tryMaint('water'), tryMaint('aircon'))
    if (rich > 4000) tryMaint('insurance')
  }
  // 付不起就取消（營業頁會擋）
  while (planCost(plan) > g.wallet.cash && (plan.marketing.length > 0 || plan.maintenance.length > 0)) {
    if (plan.maintenance.length > 0) plan = { ...plan, maintenance: plan.maintenance.slice(0, -1) }
    else plan = { ...plan, marketing: plan.marketing.slice(0, -1) }
  }
  g.plan = plan
}

// ---------- 打法：員工 ----------

function staffing(sim: Sim) {
  const { g, strategy } = sim
  if (strategy === 'chaos') return
  const day = g.history.length
  const minLevel = strategy === 'normal' ? 3 : 2
  if (g.level < minLevel || day - sim.memo.lastHire < 10) return
  if (hiredCount(g.staff) >= (strategy === 'normal' ? 2 : MAX_STAFF)) return
  // 只在現金寬裕、日薪不到日毛利兩成時才聘
  const recent = g.history.slice(-7)
  const daily = recent.length > 0 ? recent.reduce((a, r) => a + r.profit, 0) / recent.length : 0
  const wageNow = dailyFees(g.districtId, g.staff).salary
  const taken = new Set(g.staff.map((s) => s.id))
  const options = EMPLOYEES.filter((e) => !taken.has(e.id)).sort((a, b) => {
    const s = (e: typeof a) => Math.max(...POSTS.map((p) => (p === 'order' ? (e.stats.eloquence + e.stats.affinity) / 2 : p === 'shake' ? (e.stats.dexterity + e.stats.strength) / 2 : (e.stats.intelligence + e.stats.dexterity) / 2))) / e.expectedWage
    return s(b) - s(a)
  })
  const cand = options[0]
  if (!cand) return
  const wage = cand.expectedWage
  if (daily < (wageNow + wage) * 3 || g.wallet.cash < wage * 20) return
  const r = hire(g.staff, cand.id, wage, day)
  if (!r.ok) return
  sim.memo.lastHire = day
  // 派到該員工最強的崗位
  const score = (p: (typeof POSTS)[number]) => (p === 'order' ? (cand.stats.eloquence + cand.stats.affinity) / 2 : p === 'shake' ? (cand.stats.dexterity + cand.stats.strength) / 2 : (cand.stats.intelligence + cand.stats.dexterity) / 2)
  const post = [...POSTS].sort((a, b) => score(b) - score(a))[0]
  g.staff = assignPost(r.staff, cand.id, post, g.level)
}

// ---------- 一天 ----------

export interface DayOutcome {
  orders: readonly Order[]
}

/** 開店前的準備（玩家在各頁面做的事）。 */
function prepare(sim: Sim) {
  const { g, strategy } = sim
  shopping(sim)
  staffing(sim)
  // 菜單：開局、升級、換月、或上架數量不夠時重整
  const day = g.history.length
  const stale = sim.memo.menuLevel !== g.level || sim.memo.menuMonth !== g.month || day - sim.lastMenuDay >= (strategy === 'optimal' ? 14 : 30) || onSale(sim).length === 0
  if (stale || onSale(sim).length < 2) {
    if (strategy === 'chaos') chaosMenu(sim)
    else if (strategy === 'normal') normalMenu(sim)
    else optimalMenu(sim)
    sim.memo.menuLevel = g.level
    sim.memo.menuMonth = g.month
    sim.lastMenuDay = day
  }
  if (strategy === 'normal' && !g.signature) {
    const first = onSale(sim)[0]
    if (first) g.signature = setSignature(g.signature, first.id)
  }
  planning(sim)
}

function playDay(sim: Sim): { record: ReturnType<typeof buildDayRecord>; orders: readonly Order[] } {
  const { g, rng, profile } = sim
  const effects = planEffects(g.plan, g.districtId)
  const buffs = staffBuffs(g.shop)
  const duty = planDuty(g.staff, g.level, buffs)
  const crew = crewMods(g.staff, duty, buffs)
  const day = g.history.length
  const resolved = resolveToday(g.events.today, { day, level: g.level, cleanliness: g.cleanliness, maintenance: g.plan.maintenance })
  const mods = applyEventMods(mergeMods(operatingMods(g.shop, crew), effects), eventMods(resolved))
  const promo = planCost(g.plan)
  const trendCat = runningTrend(g.trend, day)
  // 開店：扣行銷費、消耗道具、事件的一次性結果
  g.shop = consumeBuffs(g.shop)
  if (promo > 0) g.wallet = pay(g.wallet, promo) ?? g.wallet
  if (resolved) {
    const o = resolved.once
    if (o.cash !== 0) g.wallet = { ...g.wallet, cash: g.wallet.cash + o.cash }
    g.reputation = clamp(g.reputation + o.rep, 0, 100)
    g.fame = Math.max(0, g.fame + o.fame)
    g.cleanliness = clamp(g.cleanliness + o.clean, 0, 100)
  }
  const hit = resolved?.hit ? resolved.def : undefined
  const s: DayState = startDay(
    { districtId: g.districtId, month: g.month, day: g.date.day, weekday: g.date.weekday, weather: g.weather, level: g.level, fame: g.fame, reputation: g.reputation, drinks: g.drinks, regulars: g.regulars, nextRegularId: g.nextRegularId, trend: trendCat, ...mods },
    rng,
  )
  // 營業：玩家會點擊招攬路人
  const seen = new Set<number>()
  while (s.now < s.endSec) {
    tick(s, rng)
    for (const p of [...s.passersby]) {
      if (seen.has(p.customer.id)) continue
      seen.add(p.customer.id)
      if (rng() < profile.clickRate) recruit(s, p.customer.id, rng)
    }
  }
  tick(s, rng)
  const res = finishDay(s, rng)
  g.regulars = res.regulars
  g.nextRegularId = res.nextRegularId
  const fees = { ...dailyFees(g.districtId, g.staff), promo }
  const base = buildDayRecord(s, { month: g.month, day: g.date.day, weekday: g.date.weekday, weather: g.weather }, fees)
  const orders = s.orders

  // ---- 打烊（對照 App.applyDayOrders） ----
  const stamped = { ...base, clean: g.cleanliness, complaints: (base.complaints ?? 0) + (hit?.complaint ? 1 : 0) }
  const newHistory = appendRecord(g.history, stamped)
  g.history = newHistory
  g.wallet = settleWallet(g.wallet, base.net + promo)
  let newFame = nextFame(g.fame, base, effects.fameGain)
  g.signature = addSignatureCups(g.signature, orders)
  let newRep = applyRepDelta(nextReputation(g.reputation, base, effectiveSignatureBonus(g.signature, g.drinks, g.level, g.month)), effects)
  const newClean = nextCleanliness(g.cleanliness, base.visitors, effects)
  g.cleanliness = newClean
  g.plan = nextHeat(g.plan)
  const gate = (f: number, r: number) => checkLevelUp(g.level, { monthRevenue: currentMonthRevenue(newHistory), fame: f, reputation: r, cleanliness: newClean })
  const settled = settleStaffDay(g.staff, duty, { cups: cupsOf(orders), fatigueRate: buffs.fatigueRate }, rng)
  const newDrinks = g.drinks.map((d) => orders.filter((o) => o.drinkId === d.id).reduce((acc, o) => recordRating(acc, o.overall), d))
  const hs = settleDay(g.honors, {
    districtId: g.districtId,
    history: newHistory,
    drinks: newDrinks,
    staff: settled.staff,
    level: gate(newFame, newRep) ?? g.level,
    fame: newFame,
    reputation: newRep,
    bookSize: g.book.length,
    majorHit: hit?.major ? hit.id : undefined,
  })
  g.honors = hs.honors
  if (hs.reward.cash !== 0) g.wallet = { ...g.wallet, cash: g.wallet.cash + hs.reward.cash }
  newFame = Math.max(0, newFame + hs.reward.fame)
  newRep = clamp(newRep + hs.reward.rep, 0, 100)
  g.fame = newFame
  g.reputation = newRep
  const up = gate(newFame, newRep)
  if (up !== undefined) g.level = up
  g.staff = settled.staff
  const tr = advanceTrend(g.trend, newHistory.length, g.level, rng)
  g.trend = tr.state
  g.shop = { ...g.shop, stock: rollStock(g.shop.stock.day + 1, g.level, g.shop.unlocked, rng, g.districtId) }
  g.drinks = newDrinks
  return { record: base, orders }
}

/** 換日：日期、月份（季節）、天氣、事件。 */
function nextDay(sim: Sim) {
  const { g, rng } = sim
  const d = nextDate({ month: g.month, day: g.date.day, weekday: g.date.weekday })
  if (d.month !== g.month) {
    const r = applySeason(g.drinks, g.month, d.month)
    g.month = d.month
    if (r.delisted.length > 0) g.drinks = r.drinks
  }
  g.date = { day: d.day, weekday: d.weekday }
  const rolled = rollWeather(d.month, rng)
  const r = rollEvent(g.events, { day: g.history.length, month: d.month, weather: rolled, level: g.level, reputation: g.reputation, hired: hiredCount(g.staff), districtId: g.districtId, dayType: eventDayType(g.districtId, d) }, rng)
  let next = r.state
  const kind = r.fresh?.effect.staff
  if (kind) {
    const res = applyStaffEvent(g.staff, kind, rng)
    if (res.text) g.staff = res.staff
    else next = { ...next, today: null }
  }
  g.events = next
  g.weather = r.weather
}

// ---------- 整局 ----------

export function playGame(opts: SimOptions): GameResult {
  const rng = mulberry32(opts.seed)
  const g = newGame({ shopName: '模擬', startMonth: opts.startMonth, term: 'infinite' }, rng, opts.district ?? START_DISTRICT)
  useSegments(g.districtId)
  const sim: Sim = { g, rng, profile: PROFILES[opts.strategy], strategy: opts.strategy, lastMenuDay: -99, memo: { menuLevel: 0, menuMonth: 0, lastHire: -99 } }
  const levelDay: Record<number, number> = { 1: 0 }
  const drinks: Record<string, DrinkTotals> = {}
  let totalRevenue = 0
  let totalProfit = 0
  let peak = 0
  let totalCups = 0
  const mixOf = new Map<string, MixState>()
  let bankrupt = false
  for (let i = 0; i < opts.maxDays; i++) {
    const levelBefore = g.level
    prepare(sim)
    for (const d of g.drinks) mixOf.set(d.id, d.mix)
    const { record, orders } = playDay(sim)
    totalRevenue += record.revenue
    totalProfit += record.profit
    peak = Math.max(peak, record.cups)
    totalCups += record.cups
    for (const o of orders) {
      const mix = mixOf.get(o.drinkId)
      if (!mix) continue
      const k = drinkKey(mix)
      const t = (drinks[k] ??= { name: describeMix(mix), cups: 0, revenue: 0, profit: 0 })
      const n = o.qty ?? 1
      t.cups += n
      t.revenue += o.price * n
      t.profit += (o.price - o.cost) * n
    }
    opts.onDay?.({ day: g.history.length, level: g.level, cups: record.cups, revenue: record.revenue, visitors: record.visitors, abandoned: record.abandoned, noBuy: record.noBuy, fame: g.fame, reputation: g.reputation, cleanliness: g.cleanliness, cash: g.wallet.cash, listed: onSale(sim).length, avg: record.averageScore })
    if (g.level > levelBefore) levelDay[g.level] = g.history.length
    if (g.wallet.bankrupt) {
      bankrupt = true
      break
    }
    if (g.level >= MAX_LEVEL) break
    nextDay(sim)
  }
  const top = Object.values(drinks).reduce((m, d) => Math.max(m, d.profit), 0)
  const sumProfit = Object.values(drinks).reduce((a, d) => a + d.profit, 0)
  return {
    strategy: opts.strategy,
    seed: opts.seed,
    startMonth: opts.startMonth,
    levelDay,
    endDay: g.history.length,
    bankrupt,
    reachedMax: g.level >= MAX_LEVEL,
    finalCash: g.wallet.cash,
    totalRevenue,
    totalProfit,
    peakDailyCups: peak,
    totalCups,
    drinks,
    topDrinkShare: sumProfit > 0 ? top / sumProfit : 0,
    achievements: achievementCounts(g.honors).done,
    final: { level: g.level, fame: Math.round(g.fame), reputation: Math.round(g.reputation), cleanliness: Math.round(g.cleanliness), monthRevenue: currentMonthRevenue(g.history), staff: g.staff.length },
  }
}

// ---------- 彙整 ----------

const quantile = (sorted: number[], q: number) => (sorted.length === 0 ? NaN : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))])

export interface Summary {
  strategy: StrategyId
  games: number
  bankruptRate: number
  reachedRate: number
  /** 一年（以 365 天計）內到 LV5 的比例 */
  withinYearRate: number
  /** 各等級：到達的比例與天數的 p25/中位/p75 */
  levels: Record<number, { rate: number; p25: number; median: number; p75: number }>
  top10: { name: string; profit: number; cups: number; games: number }[]
  avgTopShare: number
  /** 最賺的單一杯，在多少比例的局裡有賣出 */
  topDrinkAdoption: number
  avgCash: number
  avgPeakCups: number
  /** 平均每杯售價 */
  avgPrice: number
}

export function summarizeGames(results: readonly GameResult[]): Summary {
  const n = results.length
  const levels: Summary['levels'] = {}
  for (let lv = 2; lv <= MAX_LEVEL; lv++) {
    const days = results.filter((r) => r.levelDay[lv] !== undefined).map((r) => r.levelDay[lv]).sort((a, b) => a - b)
    levels[lv] = { rate: days.length / n, p25: quantile(days, 0.25), median: quantile(days, 0.5), p75: quantile(days, 0.75) }
  }
  const agg = new Map<string, { name: string; profit: number; cups: number; games: number }>()
  for (const r of results) {
    for (const [k, d] of Object.entries(r.drinks)) {
      const a = agg.get(k) ?? { name: d.name, profit: 0, cups: 0, games: 0 }
      a.profit += d.profit
      a.cups += d.cups
      a.games++
      agg.set(k, a)
    }
  }
  const top10 = [...agg.values()].sort((a, b) => b.profit - a.profit).slice(0, 10)
  return {
    strategy: results[0].strategy,
    games: n,
    bankruptRate: results.filter((r) => r.bankrupt).length / n,
    reachedRate: results.filter((r) => r.reachedMax).length / n,
    withinYearRate: results.filter((r) => r.reachedMax && r.endDay <= 365).length / n,
    levels,
    top10,
    avgTopShare: results.reduce((a, r) => a + r.topDrinkShare, 0) / n,
    topDrinkAdoption: top10[0] ? top10[0].games / n : 0,
    avgCash: results.reduce((a, r) => a + r.finalCash, 0) / n,
    avgPeakCups: results.reduce((a, r) => a + r.peakDailyCups, 0) / n,
    avgPrice: results.reduce((a, r) => a + r.totalRevenue, 0) / Math.max(1, results.reduce((a, r) => a + r.totalCups, 0)),
  }
}

