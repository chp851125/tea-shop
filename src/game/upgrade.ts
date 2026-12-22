import { START_FAME } from '../data/business'
import { EQUIPMENT } from '../data/economy'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { MAX_LEVEL } from '../data/levels'
import { START_DISTRICT, type DistrictId } from '../data/districts'
import { inDistrict } from './mixing'
import {
  EQUIPMENT_EFFECTS,
  FAME_DECAY_RATE,
  FAME_PER_CUP,
  FAME_SOFT_CAP,
  LEVEL_STAFF_UNLOCK,
  REP_FULL_CUPS,
  REP_LOSS_PENALTY,
  REP_RATE,
  SERVICE_STEPS,
} from '../data/upgrade'
import { maxListed } from './drinks'
import { maxIngredients } from './mixing'
import type { DayConfig } from './day'
import { levelProgress, type DayRecord } from './report'
import { dayModifiers, type ShopState } from './shop'
import { NEUTRAL_CREW, type CrewMods } from './staff'

// 店鋪升級與設備效果：全是與 React 無關的純函式。

// ---------- 知名度、口碑 ----------

/** 打烊後的新知名度：賣出杯數與行銷（bonus）帶來成長，每天自然衰減（不低於開局值）。 */
export function nextFame(fame: number, r: Pick<DayRecord, 'cups'>, bonus = 0): number {
  const decayed = Math.max(START_FAME, fame * (1 - FAME_DECAY_RATE))
  return decayed + (r.cups * FAME_PER_CUP + bonus) * Math.max(0, 1 - fame / FAME_SOFT_CAP)
}

/** 打烊後的新口碑：朝「平均評價 × 10 − 流失率懲罰 + 招牌加成（bonus）」靠近；沒賣出時不變。限 0–100。 */
export function nextReputation(rep: number, r: Pick<DayRecord, 'cups' | 'averageScore' | 'visitors' | 'abandoned'>, bonus = 0): number {
  if (r.cups <= 0) return rep
  const lossRate = r.visitors > 0 ? Math.min(1, r.abandoned / r.visitors) : 0
  const target = Math.min(100, Math.max(0, r.averageScore * 10 - lossRate * REP_LOSS_PENALTY + bonus))
  const rate = REP_RATE * Math.min(1, r.cups / REP_FULL_CUPS)
  return Math.min(100, Math.max(0, rep + (target - rep) * rate))
}

// ---------- 升級判定 ----------

/** 依目前狀態判斷這次打烊是否升級（一次最多升一級）。回傳新等級；沒升級回傳 undefined。 */
export function checkLevelUp(
  level: number,
  state: { monthRevenue: number; fame: number; reputation: number; cleanliness: number | null },
): number | undefined {
  if (level >= MAX_LEVEL) return undefined
  return levelProgress(level, state).ready ? level + 1 : undefined
}

export interface UnlockGroup {
  label: string
  items: string[]
}

/** 升到某等級會解鎖的內容（茶底、材料、作法、調配與上架上限、設備階數、員工名額）。 */
export function levelUnlocks(level: number, districtId: DistrictId = START_DISTRICT): UnlockGroup[] {
  const groups: UnlockGroup[] = []
  const add = (label: string, items: string[]) => items.length > 0 && groups.push({ label, items })
  add('茶底（到商店購買）', BASE_TEAS.filter((t) => t.level === level).map((t) => t.name))
  add('材料（到商店購買）', INGREDIENTS.filter((i) => i.level === level && inDistrict(i, districtId)).map((i) => i.name))
  add('作法（到商店購買）', METHODS.filter((m) => m.level === level).map((m) => m.name))
  const limits: string[] = []
  if (maxIngredients(level) > maxIngredients(Math.max(1, level - 1))) limits.push(`每杯最多 ${maxIngredients(level)} 樣材料`)
  if (maxListed(level) > maxListed(Math.max(1, level - 1))) limits.push(`最多同時上架 ${maxListed(level)} 杯`)
  add('上限', limits)
  add(
    '設備可升級',
    EQUIPMENT.flatMap((e) => e.tiers.flatMap((t, i) => (i > 0 && t.level === level ? [`${e.name} 第 ${i + 1} 階`] : []))),
  )
  add('員工崗位名額', [...(LEVEL_STAFF_UNLOCK[level] ?? [])])
  return groups
}

// ---------- 設備效果 ----------

export interface EquipmentEffects {
  /** 出一杯的秒數（員工都是基本員工時） */
  serviceSec: number
  /** 出一杯的四段秒數：點單、搖杯、封膜、結帳 */
  steps: { order: number; shake: number; seal: number; checkout: number }
  /** 口味分的隨機浮動幅度（±分） */
  tasteNoise: number
  /** 口味分加成（口感） */
  tasteBonus: number
  /** 漏杯機率 */
  leakChance: number
  /** 招攬用的魅力 */
  charm: number
  /** 路人自己排隊的機率加成 */
  joinBonus: number
}

const at = (arr: readonly number[], tier: number) => arr[Math.min(arr.length, Math.max(1, tier)) - 1]

/** 由設備階數（沒列出 = 第 1 階）算出各項效果。 */
export function equipmentEffects(equipment: Readonly<Record<string, number>>): EquipmentEffects {
  const t = (id: string) => equipment[id] ?? 1
  const E = EQUIPMENT_EFFECTS
  const S = SERVICE_STEPS
  const steps = {
    order: S.order,
    shake: S.shake * at(E.shaker.shakeMult, t('shaker')),
    seal: S.seal * at(E.sealer.sealMult, t('sealer')),
    checkout: S.checkout * at(E.register.checkoutMult, t('register')),
  }
  return {
    serviceSec: steps.order + steps.shake + steps.seal + steps.checkout,
    steps,
    tasteNoise: at(E.mixer.tasteNoise, t('mixer')),
    tasteBonus: at(E.shaker.tasteBonus, t('shaker')),
    leakChance: at(E.sealer.leakChance, t('sealer')),
    charm: at(E.uniform.charm, t('uniform')),
    joinBonus: at(E.uniform.join, t('uniform')),
  }
}

/** 設備某一階的效果文字（商店顯示用）。 */
export function equipmentTierText(id: string, tier: number): string {
  const E = EQUIPMENT_EFFECTS
  const pct = (v: number) => `${Math.round(v * 100)}%`
  switch (id) {
    case 'mixer':
      return `口味浮動 ±${at(E.mixer.tasteNoise, tier)} 分`
    case 'shaker':
      return `搖杯耗時 ${pct(at(E.shaker.shakeMult, tier))}、口感 +${at(E.shaker.tasteBonus, tier)} 分`
    case 'sealer':
      return `封裝耗時 ${pct(at(E.sealer.sealMult, tier))}、漏杯機率 ${pct(at(E.sealer.leakChance, tier))}`
    case 'register':
      return `結帳耗時 ${pct(at(E.register.checkoutMult, tier))}`
    case 'uniform':
      return `魅力 +${at(E.uniform.charm, tier)}（招攬）、路人排隊意願 +${pct(at(E.uniform.join, tier))}`
    default:
      return ''
  }
}

/** 營業時套用的加成：道具（永久＋待生效）與設備效果合併。 */
export type OperatingMods = Required<Pick<DayConfig, 'recruitBonus' | 'joinBonus' | 'trafficMult' | 'serviceSec' | 'charm' | 'tasteNoise' | 'tasteBonus' | 'leakChance'>>

/** 員工（今天的排班）與設備、道具合併。沒給員工效果時，等於開局的基本員工。 */
export function operatingMods(shop: ShopState, crew: CrewMods = NEUTRAL_CREW): OperatingMods {
  const m = dayModifiers(shop)
  const e = equipmentEffects(shop.equipment)
  const sp = crew.postSpeed
  return {
    recruitBonus: m.recruitBonus,
    joinBonus: m.joinBonus + e.joinBonus,
    trafficMult: m.trafficMult,
    // 點單、搖杯、封裝收銀三個崗位各自除以速度；封膜與結帳都歸封裝收銀
    serviceSec: e.steps.order / sp.order + e.steps.shake / sp.shake + (e.steps.seal + e.steps.checkout) / sp.pack,
    charm: e.charm + crew.charm,
    tasteNoise: e.tasteNoise * crew.noiseMult,
    tasteBonus: e.tasteBonus,
    leakChance: Math.min(1, e.leakChance * crew.leakMult),
  }
}
