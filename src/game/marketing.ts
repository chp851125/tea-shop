import {
  CLEAN_BASE_DECAY,
  CLEAN_PER_VISITOR,
  HEAT_DECAY,
  MAINTENANCE,
  MARKETING,
  MAX_MARKETING,
  START_CLEANLINESS,
  type MaintenanceDef,
  type MarketingDef,
} from '../data/marketing'
import type { DistrictId } from '../data/districts'
import type { DayConfig } from './day'
import type { OperatingMods } from './upgrade'

// 行銷與維護：只能在開店前設定，開店時扣費，營業中鎖定。全是與 React 無關的純函式，狀態可序列化。

export interface Plan {
  /** 選了哪些行銷（最多 MAX_MARKETING 項）；每天沿用，直到玩家改掉 */
  marketing: string[]
  /** 選了哪些維護 */
  maintenance: string[]
  /** 各行銷的「用太常」熱度（打烊時更新） */
  heat: Record<string, number>
}

export function newPlan(): Plan {
  return { marketing: [], maintenance: [], heat: {} }
}

export { START_CLEANLINESS }

const MARKETING_BY_ID = new Map(MARKETING.map((m) => [m.id, m]))
const MAINTENANCE_BY_ID = new Map(MAINTENANCE.map((m) => [m.id, m]))
export const marketingById = (id: string): MarketingDef | undefined => MARKETING_BY_ID.get(id)
export const maintenanceById = (id: string): MaintenanceDef | undefined => MAINTENANCE_BY_ID.get(id)

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------- 設定 ----------

export type PlanResult = { ok: true; plan: Plan } | { ok: false; error: string }

/** 勾選或取消一項行銷；已選滿時不能再選。 */
export function toggleMarketing(plan: Plan, id: string): PlanResult {
  if (!MARKETING_BY_ID.has(id)) return { ok: false, error: '沒有這項行銷' }
  if (plan.marketing.includes(id)) return { ok: true, plan: { ...plan, marketing: plan.marketing.filter((x) => x !== id) } }
  if (plan.marketing.length >= MAX_MARKETING) return { ok: false, error: `行銷最多同時 ${MAX_MARKETING} 項，請先取消一項` }
  return { ok: true, plan: { ...plan, marketing: [...plan.marketing, id] } }
}

/** 勾選或取消一項維護；尚未接上遊戲規則的項目不能選。 */
export function toggleMaintenance(plan: Plan, id: string): PlanResult {
  const def = MAINTENANCE_BY_ID.get(id)
  if (!def) return { ok: false, error: '沒有這項維護' }
  if (plan.maintenance.includes(id)) return { ok: true, plan: { ...plan, maintenance: plan.maintenance.filter((x) => x !== id) } }
  if (!def.ready) return { ok: false, error: `「${def.name}」要等隨機事件加入後才有作用，暫時不能選` }
  return { ok: true, plan: { ...plan, maintenance: [...plan.maintenance, id] } }
}

/** 今天開店要扣的費用。 */
export function planCost(plan: Plan): number {
  const m = plan.marketing.reduce((a, id) => a + (MARKETING_BY_ID.get(id)?.cost ?? 0), 0)
  const k = plan.maintenance.reduce((a, id) => a + (MAINTENANCE_BY_ID.get(id)?.cost ?? 0), 0)
  return m + k
}

// ---------- 效果 ----------

/** 副作用強度 0–1：熱度超過門檻後，每多 1 點熱度加強 1 倍，達滿為止。 */
export function overuseStrength(heat: number, threshold: number): number {
  return clamp(heat - threshold, 0, 1)
}

export interface PlanEffects {
  /** 加到營業設定的部分 */
  joinBonus: number
  recruitBonus: number
  trafficMult: number
  tasteBonus: number
  priceMult: number
  /** 客人把原價看得更貴的比例（只在今天沒有降價時才有） */
  priceBias: number
  segmentBoost: Record<string, number>
  regularMult: number
  boredMult: number
  patienceMult: number
  /** 打烊時：知名度成長、口碑變化 */
  fameGain: number
  repDelta: number
  /** 打烊時：清潔度的固定變化（清潔維護的加成、行銷弄髒的扣分） */
  cleanDelta: number
}

/** 彙整今天選的行銷與維護，算出效果。heat 是開店前的熱度（過去幾天用了多少）。 */
export function planEffects(plan: Plan, districtId: DistrictId): PlanEffects {
  const fx: PlanEffects = {
    joinBonus: 0, recruitBonus: 0, trafficMult: 1, tasteBonus: 0, priceMult: 1, priceBias: 0, segmentBoost: {},
    regularMult: 1, boredMult: 1, patienceMult: 1, fameGain: 0, repDelta: 0, cleanDelta: 0,
  }
  let bias = 0
  for (const id of plan.marketing) {
    const m = MARKETING_BY_ID.get(id)
    if (!m) continue
    fx.fameGain += m.fame
    fx.joinBonus += m.join ?? 0
    fx.recruitBonus += m.recruit ?? 0
    fx.trafficMult *= m.traffic ?? 1
    fx.priceMult *= m.priceMult ?? 1
    fx.regularMult *= m.regularMult ?? 1
    fx.boredMult *= m.boredMult ?? 1
    fx.patienceMult *= m.patienceMult ?? 1
    fx.cleanDelta += m.cleanDelta ?? 0
    for (const [seg, v] of Object.entries(m.segmentBoost ?? {})) fx.segmentBoost[seg] = (fx.segmentBoost[seg] ?? 1) * v
  }
  // 副作用：不管今天有沒有選，只要熱度夠高就會發作（客人記得你常打折、宣傳車吵到鄰居）
  for (const m of MARKETING) {
    const o = m.overuse
    if (!o || (o.districts && !o.districts.includes(districtId))) continue
    const k = overuseStrength(plan.heat[m.id] ?? 0, o.heat)
    if (k <= 0) continue
    // 口碑扣分只在今天有選這項時才發作（沒選就沒有噪音）；原價偏貴則是熱度還沒退就持續
    if (o.repDelta && plan.marketing.includes(m.id)) fx.repDelta += o.repDelta * k
    if (o.priceBias) bias = Math.max(bias, o.priceBias * k)
  }
  fx.priceBias = fx.priceMult < 1 ? 0 : bias
  for (const id of plan.maintenance) {
    const m = MAINTENANCE_BY_ID.get(id)
    if (!m || !m.ready) continue
    fx.cleanDelta += m.cleanGain ?? 0
    fx.tasteBonus += m.tasteBonus ?? 0
    fx.patienceMult *= m.patienceMult ?? 1
  }
  return fx
}

/** 營業用的加成：道具與設備（OperatingMods）疊上行銷與維護。 */
export type DayMods = OperatingMods & Pick<DayConfig, 'priceMult' | 'priceBias' | 'segmentBoost' | 'regularMult' | 'boredMult' | 'patienceMult'>

export function mergeMods(op: OperatingMods, fx: PlanEffects): DayMods {
  return {
    ...op,
    joinBonus: op.joinBonus + fx.joinBonus,
    recruitBonus: op.recruitBonus + fx.recruitBonus,
    trafficMult: op.trafficMult * fx.trafficMult,
    tasteBonus: op.tasteBonus + fx.tasteBonus,
    priceMult: fx.priceMult,
    priceBias: fx.priceBias,
    segmentBoost: fx.segmentBoost,
    regularMult: fx.regularMult,
    boredMult: fx.boredMult,
    patienceMult: fx.patienceMult,
  }
}

// ---------- 打烊後 ----------

/** 打烊：每項行銷的熱度 = 熱度 × 衰減 +（今天有用 ? 1 : 0）；熱度很低的項目直接清掉。 */
export function nextHeat(plan: Plan): Plan {
  const heat: Record<string, number> = {}
  for (const m of MARKETING) {
    const h = (plan.heat[m.id] ?? 0) * HEAT_DECAY + (plan.marketing.includes(m.id) ? 1 : 0)
    if (h >= 0.05) heat[m.id] = h
  }
  return { ...plan, heat }
}

/** 打烊後的清潔度：客人越多越髒；清潔維護與行銷帶來固定增減。限 0–100。 */
export function nextCleanliness(cleanliness: number, visitors: number, fx: Pick<PlanEffects, 'cleanDelta'>): number {
  return clamp(cleanliness - CLEAN_BASE_DECAY - visitors * CLEAN_PER_VISITOR + fx.cleanDelta, 0, 100)
}

/** 打烊後的口碑：加上行銷副作用（只會往下），限 0–100。 */
export function applyRepDelta(reputation: number, fx: Pick<PlanEffects, 'repDelta'>): number {
  return clamp(reputation + fx.repDelta, 0, 100)
}
