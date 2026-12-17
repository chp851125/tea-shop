import { SHOP_ITEMS, type ItemEffect, type StaffStat } from '../data/economy'
import { STAFF_STATS } from '../data/employees'
import {
  CHARM_WEIGHT,
  EFFICIENCY_MAX,
  EFFICIENCY_MIN,
  EXP_CUP_CAP,
  EXP_LEVEL_BASE,
  EXP_LEVEL_STEP,
  EXP_PER_CUP,
  EXP_PER_DAY,
  FATIGUE_CUP_CAP,
  FATIGUE_MAX,
  FATIGUE_MAX_SLOW,
  FATIGUE_NIGHT_RECOVER,
  FATIGUE_PER_CUP,
  FATIGUE_PER_DAY,
  FATIGUE_REST_RECOVER,
  FATIGUE_SLOW_START,
  LEVEL_EFFICIENCY,
  NEUTRAL_SKILL,
  OVERWORK_FATIGUE,
  POSTS,
  POST_NAMES,
  POST_SLOTS,
  POST_STATS,
  QUALITY_MULT_MAX,
  QUALITY_MULT_MIN,
  SECOND_WORKER_WEIGHT,
  SICK_DAYS_MAX,
  SICK_DAYS_MIN,
  SICK_P_BASE,
  SICK_P_MAX,
  SICK_P_PER_POINT,
  SICK_P_TIRED,
  SKILL_EFFICIENCY,
  STARTERS,
  STARTER_STAT,
  STAFF_MAX_LEVEL,
  STAT_BUFF_CAP,
  TIRED_FATIGUE,
  VACANT_SPEED,
  type PostId,
} from '../data/staff'
import { employeeById, type HiredStaff } from './interview'
import type { Rng } from './scoring'
import { itemById, type ShopState } from './shop'

// 員工的崗位、效率、疲勞、生病與成長。純函式，與 React 無關。

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

type Stats = Readonly<Record<StaffStat, number>>

const STARTER_BY_ID = new Map(STARTERS.map((s) => [s.id, s]))
const STARTER_STATS: Stats = Object.fromEntries(STAFF_STATS.map((k) => [k, STARTER_STAT])) as Record<StaffStat, number>

/** 員工的名字與能力（基本員工或應徵來的員工）；查不到回傳 undefined。 */
export function profileOf(id: string): { name: string; stats: Stats } | undefined {
  const st = STARTER_BY_ID.get(id)
  if (st) return { name: st.name, stats: STARTER_STATS }
  const e = employeeById(id)
  return e ? { name: e.name, stats: e.stats } : undefined
}

export const nameOf = (id: string): string => profileOf(id)?.name ?? id

/** 某崗位在這個店鋪等級有幾個名額。 */
export function slotsFor(post: PostId, level: number): number {
  return POST_SLOTS[post].reduce((n, s) => (level >= s.level ? s.slots : n), 0)
}

/** 這個崗位看的兩項能力的平均。 */
export function postSkill(stats: Stats, post: PostId): number {
  const [a, b] = POST_STATS[post]
  return (stats[a] + stats[b]) / 2
}

// ---------- 道具帶來的加成 ----------

export interface StaffBuffs {
  /** 今天全體員工的能力加成（醒腦茶包等，下次開店生效） */
  stats: Partial<Record<StaffStat, number>>
  /** 疲勞累積速度倍率（永久道具疊加；暫時道具待生效時也算） */
  fatigueRate: number
}

export const NO_BUFFS: StaffBuffs = { stats: {}, fatigueRate: 1 }

/** 彙整永久道具（持有數 × 效果）與已使用、待生效的暫時道具。 */
export function staffBuffs(shop: ShopState): StaffBuffs {
  const b: StaffBuffs = { stats: {}, fatigueRate: 1 }
  const apply = (effects: readonly ItemEffect[], n: number) => {
    for (const e of effects) {
      if (e.type === 'fatigueRate') b.fatigueRate *= e.mult ** n
      else if (e.type === 'stat') {
        for (const k of STAFF_STATS) if (e.stats[k]) b.stats[k] = (b.stats[k] ?? 0) + e.stats[k]! * n
      }
    }
  }
  for (const it of SHOP_ITEMS) if (it.kind === 'permanent') apply(it.effects, shop.items[it.id] ?? 0)
  for (const id of shop.buffs) {
    const it = itemById(id)
    if (it) apply(it.effects, 1)
  }
  return b
}

/** 加上道具加成後的能力（上限 STAT_BUFF_CAP）。 */
export function effectiveStats(stats: Stats, buffs: StaffBuffs): Stats {
  const out = { ...stats }
  for (const k of STAFF_STATS) out[k] = Math.min(STAT_BUFF_CAP, stats[k] + (buffs.stats[k] ?? 0))
  return out
}

// ---------- 效率 ----------

/** 疲勞造成的效率倍率：50 以下不影響，到 100 時打 7 折。 */
export function fatigueFactor(fatigue: number): number {
  const over = clamp((fatigue - FATIGUE_SLOW_START) / (FATIGUE_MAX - FATIGUE_SLOW_START), 0, 1)
  return 1 - FATIGUE_MAX_SLOW * over
}

/** 這位員工在某崗位的效率：1 = 開局基本員工；能力、熟練等級、疲勞、道具都算進去。 */
export function efficiency(m: HiredStaff, post: PostId, buffs: StaffBuffs = NO_BUFFS): number {
  const p = profileOf(m.id)
  if (!p) return 0
  const skill = postSkill(effectiveStats(p.stats, buffs), post)
  const base = 1 + (skill - NEUTRAL_SKILL) * SKILL_EFFICIENCY + (m.level - 1) * LEVEL_EFFICIENCY
  return clamp(base, EFFICIENCY_MIN, EFFICIENCY_MAX) * fatigueFactor(m.fatigue)
}

// ---------- 排班：今天誰上班 ----------

/** 可以上班：沒生病、沒排休。 */
export const isAvailable = (m: HiredStaff): boolean => m.sickDays <= 0 && !m.off && profileOf(m.id) !== undefined

export interface Duty {
  /** 各崗位今天上班的人（員工 id） */
  posts: Record<PostId, string[]>
  /** 其中由替補（沒被派到這個崗位的人）頂上的 */
  covering: string[]
}

/**
 * 排班。每個崗位先由派到該崗位的人上班（最多名額數）；
 * 派到的人缺席（生病、排休）時，由其他有空的人頂替，選這個崗位效率最高的。
 * 崗位沒有派任何人時，也由替補頂上第 1 個名額；沒有替補就缺人。
 */
export function planDuty(staff: readonly HiredStaff[], level: number, buffs: StaffBuffs = NO_BUFFS): Duty {
  const avail = staff.filter(isAvailable)
  const used = new Set<string>()
  const posts: Record<PostId, string[]> = { order: [], shake: [], pack: [] }
  const covering: string[] = []
  for (const p of POSTS) {
    for (const m of avail) {
      if (m.post === p && posts[p].length < slotsFor(p, level)) {
        posts[p].push(m.id)
        used.add(m.id)
      }
    }
  }
  for (const p of POSTS) {
    const assigned = Math.min(slotsFor(p, level), staff.filter((m) => m.post === p).length)
    const target = Math.max(1, assigned)
    while (posts[p].length < target) {
      let best: HiredStaff | undefined
      for (const m of avail) if (!used.has(m.id) && (!best || efficiency(m, p, buffs) > efficiency(best, p, buffs))) best = m
      if (!best) break
      posts[p].push(best.id)
      used.add(best.id)
      covering.push(best.id)
    }
  }
  return { posts, covering }
}

export const onDuty = (d: Duty): Set<string> => new Set(POSTS.flatMap((p) => d.posts[p]))

// ---------- 營業時的效果 ----------

export interface CrewMods {
  /** 各崗位的速度倍率（1 = 開局基本員工；缺人 = 1/3） */
  postSpeed: Record<PostId, number>
  /** 沒有人的崗位 */
  vacant: PostId[]
  /** 加進招攬用魅力的值（上班員工平均魅力與 5 的差） */
  charm: number
  /** 口味浮動、漏杯機率的倍率（搖杯、封裝的人越強越小；缺人最大） */
  noiseMult: number
  leakMult: number
}

export const NEUTRAL_CREW: CrewMods = { postSpeed: { order: 1, shake: 1, pack: 1 }, vacant: [], charm: 0, noiseMult: 1, leakMult: 1 }

const WEIGHTS = [1, SECOND_WORKER_WEIGHT]

/** 由今天的排班算出營業效果。 */
export function crewMods(staff: readonly HiredStaff[], duty: Duty, buffs: StaffBuffs = NO_BUFFS): CrewMods {
  const byId = new Map(staff.map((m) => [m.id, m]))
  const postSpeed = { order: VACANT_SPEED, shake: VACANT_SPEED, pack: VACANT_SPEED }
  const avgEff: Record<PostId, number> = { order: 0, shake: 0, pack: 0 }
  const vacant: PostId[] = []
  for (const p of POSTS) {
    const effs = duty.posts[p]
      .map((id) => byId.get(id))
      .filter((m): m is HiredStaff => m !== undefined)
      .map((m) => efficiency(m, p, buffs))
      .sort((a, b) => b - a)
    if (effs.length === 0) {
      vacant.push(p)
      continue
    }
    postSpeed[p] = effs.reduce((s, e, i) => s + e * (WEIGHTS[i] ?? 0), 0)
    avgEff[p] = effs.reduce((s, e) => s + e, 0) / effs.length
  }
  const qual = (e: number) => (e <= 0 ? QUALITY_MULT_MAX : clamp(1 / e, QUALITY_MULT_MIN, QUALITY_MULT_MAX))
  const working = [...onDuty(duty)].map((id) => byId.get(id)).filter((m): m is HiredStaff => m !== undefined)
  const charms = working.map((m) => effectiveStats(profileOf(m.id)!.stats, buffs).charm)
  const charm = charms.length === 0 ? 0 : (charms.reduce((s, c) => s + c, 0) / charms.length - NEUTRAL_SKILL) * CHARM_WEIGHT
  return { postSpeed, vacant, charm, noiseMult: qual(avgEff.shake), leakMult: qual(avgEff.pack) }
}

// ---------- 打烊後：疲勞、經驗、生病 ----------

/** 升到下一級所需經驗；已滿級回傳 null。 */
export function expToNext(level: number): number | null {
  return level >= STAFF_MAX_LEVEL ? null : EXP_LEVEL_BASE + EXP_LEVEL_STEP * (level - 1)
}

export interface DaySettle {
  staff: HiredStaff[]
  /** 升級、生病、病癒的通知 */
  events: string[]
}

/**
 * 打烊結算：
 * - 上班的人：疲勞增加（再扣夜裡恢復）、獲得經驗（可升級）、疲勞高時可能過勞生病。
 * - 沒上班的人（排休、生病、沒被派到班）：疲勞大幅恢復。
 * - 生病的人：休息天數 −1，到 0 就病癒。
 * - 排休只管一天，結算後取消。
 */
export function settleStaffDay(staff: readonly HiredStaff[], duty: Duty, o: { cups: number; fatigueRate: number }, rng: Rng): DaySettle {
  const working = onDuty(duty)
  const events: string[] = []
  const out = staff.map((m): HiredStaff => {
    const name = nameOf(m.id)
    let { level, exp, fatigue, sickDays } = m
    if (working.has(m.id)) {
      fatigue = clamp(fatigue + (FATIGUE_PER_DAY + FATIGUE_PER_CUP * Math.min(o.cups, FATIGUE_CUP_CAP)) * o.fatigueRate - FATIGUE_NIGHT_RECOVER, 0, FATIGUE_MAX)
      exp += EXP_PER_DAY + EXP_PER_CUP * Math.min(o.cups, EXP_CUP_CAP)
      for (let need = expToNext(level); need !== null && exp >= need; need = expToNext(level)) {
        exp -= need
        level++
        events.push(`${name} 升到熟練等級 ${level}`)
      }
      if (level >= STAFF_MAX_LEVEL) exp = 0
      const p = fatigue >= OVERWORK_FATIGUE ? Math.min(SICK_P_MAX, SICK_P_BASE + (fatigue - OVERWORK_FATIGUE) * SICK_P_PER_POINT) : fatigue >= TIRED_FATIGUE ? SICK_P_TIRED : 0
      if (p > 0 && rng() < p) {
        sickDays = SICK_DAYS_MIN + Math.floor(rng() * (SICK_DAYS_MAX - SICK_DAYS_MIN + 1))
        events.push(`${name} 太累生病了，要休息 ${sickDays} 天`)
      }
    } else {
      fatigue = clamp(fatigue - FATIGUE_REST_RECOVER - FATIGUE_NIGHT_RECOVER, 0, FATIGUE_MAX)
      if (sickDays > 0) {
        sickDays--
        if (sickDays === 0) events.push(`${name} 病好了`)
      }
    }
    return { ...m, level, exp, fatigue, sickDays, off: false }
  })
  return { staff: out, events }
}

// ---------- 玩家的調度 ----------

/** 派到某崗位（post = null 為替補）。崗位名額已滿時，擠掉最早派到的人變成替補。 */
export function assignPost(staff: readonly HiredStaff[], id: string, post: PostId | null, level: number): HiredStaff[] {
  if (!staff.some((m) => m.id === id)) return [...staff]
  const next = staff.map((m) => (m.id === id ? { ...m, post } : m))
  if (post === null) return next
  const slots = Math.max(1, slotsFor(post, level))
  const others = next.filter((m) => m.post === post && m.id !== id)
  const bumped = new Set(others.slice(0, Math.max(0, others.length + 1 - slots)).map((m) => m.id))
  return next.map((m) => (bumped.has(m.id) ? { ...m, post: null } : m))
}

/** 排休（下一個營業日不上班）或取消排休。 */
export function setOff(staff: readonly HiredStaff[], id: string, off: boolean): HiredStaff[] {
  return staff.map((m) => (m.id === id ? { ...m, off } : m))
}

/** 在職員工目前的狀態。 */
export type Status = 'sick' | 'off' | 'tired' | 'ok'
export function statusOf(m: HiredStaff): Status {
  if (m.sickDays > 0) return 'sick'
  if (m.off) return 'off'
  return m.fatigue >= TIRED_FATIGUE ? 'tired' : 'ok'
}

/** 開店前的提醒：缺人的崗位、有人過勞。 */
export function staffWarnings(staff: readonly HiredStaff[], duty: Duty): string[] {
  const w: string[] = []
  for (const p of POSTS) if (duty.posts[p].length === 0) w.push(`「${POST_NAMES[p]}」沒有人上班，這個崗位會變得非常慢`)
  const tired = staff.filter((m) => m.sickDays <= 0 && m.fatigue >= OVERWORK_FATIGUE && onDuty(duty).has(m.id))
  if (tired.length > 0) w.push(`${tired.map((m) => nameOf(m.id)).join('、')} 已經過勞，繼續上班很容易生病`)
  return w
}

// ---------- 道具：消除疲勞、治病 ----------

/** 這項道具是否要在背包立刻對員工使用（消除疲勞、治病）。 */
export function isStaffItem(id: string): boolean {
  const it = itemById(id)
  return !!it && it.effects.some((e) => e.type === 'fatigue' || e.type === 'cure')
}

/** 這項道具需要選一位員工（有 target 為 one 的效果）。 */
export function needsTarget(id: string): boolean {
  const it = itemById(id)
  return !!it && it.effects.some((e) => (e.type === 'fatigue' || e.type === 'cure') && e.target === 'one')
}

export type StaffItemResult = { ok: true; shop: ShopState; staff: HiredStaff[]; message: string } | { ok: false; error: string }

/** 對員工使用道具：扣 1 個、立刻生效。需要對象的道具要給 targetId；沒有任何效果時不扣道具。 */
export function useStaffItem(shop: ShopState, staff: readonly HiredStaff[], itemId: string, targetId?: string): StaffItemResult {
  const it = itemById(itemId)
  if (!it || !isStaffItem(itemId)) return { ok: false, error: '這不是員工用的道具' }
  if ((shop.items[itemId] ?? 0) < 1) return { ok: false, error: '背包裡沒有這項道具' }
  if (needsTarget(itemId) && !staff.some((m) => m.id === targetId)) return { ok: false, error: '請先選一位員工' }
  let changed = false
  const next = staff.map((m): HiredStaff => {
    let r = m
    for (const e of it.effects) {
      if ((e.type !== 'fatigue' && e.type !== 'cure') || (e.target === 'one' && m.id !== targetId)) continue
      if (e.type === 'fatigue' && r.fatigue > 0) r = { ...r, fatigue: Math.max(0, r.fatigue - e.amount) }
      if (e.type === 'cure' && r.sickDays > 0) r = { ...r, sickDays: 0 }
    }
    if (r !== m) changed = true
    return r
  })
  if (!changed) return { ok: false, error: needsTarget(itemId) ? `${nameOf(targetId!)} 不需要這項道具` : '目前沒有人需要這項道具' }
  return {
    ok: true,
    staff: next,
    shop: { ...shop, items: { ...shop.items, [itemId]: shop.items[itemId] - 1 } },
    message: `已使用「${it.name}」`,
  }
}
