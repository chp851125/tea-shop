import { describe, expect, it } from 'vitest'
import { EMPLOYEES } from '../data/employees'
import { EXP_LEVEL_BASE, FATIGUE_MAX, STAFF_MAX_LEVEL, VACANT_SPEED } from '../data/staff'
import { DEFAULT_SERVICE_SEC } from '../data/business'
import { newHired, starterStaff, type HiredStaff } from './interview'
import { newShop } from './shop'
import {
  assignPost,
  crewMods,
  efficiency,
  expToNext,
  fatigueFactor,
  isStaffItem,
  needsTarget,
  planDuty,
  setOff,
  settleStaffDay,
  slotsFor,
  staffBuffs,
  useStaffItem,
  NEUTRAL_CREW,
} from './staff'
import { operatingMods } from './upgrade'

const seeded = (v: number) => () => v
const NEVER = seeded(0.999999)
const ALWAYS = seeded(0)

const base = () => starterStaff()
const set = (staff: HiredStaff[], id: string, patch: Partial<HiredStaff>) => staff.map((m) => (m.id === id ? { ...m, ...patch } : m))
/** 某位應徵員工在某崗位的效率最高者，方便挑出強弱不同的人 */
const best = (post: 'order' | 'shake' | 'pack') =>
  [...EMPLOYEES].sort((a, b) => efficiency(newHired(b.id, 1, 0), post) - efficiency(newHired(a.id, 1, 0), post))

describe('名額', () => {
  it('開局各 1；LV4 搖杯 2；LV5 點單 2；封裝一直是 1', () => {
    expect([slotsFor('order', 1), slotsFor('shake', 1), slotsFor('pack', 1)]).toEqual([1, 1, 1])
    expect([slotsFor('order', 4), slotsFor('shake', 4)]).toEqual([1, 2])
    expect([slotsFor('order', 5), slotsFor('shake', 5), slotsFor('pack', 5)]).toEqual([2, 2, 1])
  })
})

describe('效率', () => {
  it('開局基本員工效率剛好 1，出杯秒數與沒有員工系統時相同', () => {
    for (const m of base()) expect(efficiency(m, m.post!)).toBe(1)
    const shop = newShop(1, Math.random)
    const crew = crewMods(base(), planDuty(base(), 1), staffBuffs(shop))
    expect(crew).toEqual(NEUTRAL_CREW)
    expect(operatingMods(shop, crew).serviceSec).toBeCloseTo(DEFAULT_SERVICE_SEC)
  })
  it('能力越高、等級越高越快；疲勞超過 50 開始變慢', () => {
    const strong = newHired(best('shake')[0].id, 1, 0)
    const weak = newHired(best('shake').at(-1)!.id, 1, 0)
    expect(efficiency(strong, 'shake')).toBeGreaterThan(efficiency(weak, 'shake'))
    expect(efficiency({ ...strong, level: 5 }, 'shake')).toBeGreaterThan(efficiency(strong, 'shake'))
    expect(fatigueFactor(50)).toBe(1)
    expect(fatigueFactor(100)).toBeCloseTo(0.7)
    expect(efficiency({ ...strong, fatigue: 100 }, 'shake')).toBeLessThan(efficiency(strong, 'shake'))
  })
  it('換上強的搖杯員工：出杯變快、口味更穩', () => {
    const strong = newHired(best('shake')[0].id, 30, 0)
    const staff = assignPost([...base(), strong], strong.id, 'shake', 1)
    const crew = crewMods(staff, planDuty(staff, 1))
    expect(crew.postSpeed.shake).toBeGreaterThan(1)
    expect(crew.noiseMult).toBeLessThan(1)
    expect(operatingMods(newShop(1, Math.random), crew).serviceSec).toBeLessThan(DEFAULT_SERVICE_SEC)
  })
  it('魅力高的員工上班，招客魅力為正', () => {
    const charming = [...EMPLOYEES].sort((a, b) => b.stats.charm - a.stats.charm)[0]
    const staff = assignPost([...base(), newHired(charming.id, 30, 0)], charming.id, 'order', 1)
    expect(crewMods(staff, planDuty(staff, 1)).charm).toBeGreaterThan(0)
  })
})

describe('排班、替補與缺人', () => {
  it('派到崗位的人上班；沒派的替補不上班', () => {
    const staff = [...base(), newHired(EMPLOYEES[0].id, 30, 0)]
    const d = planDuty(staff, 1)
    expect(d.posts).toEqual({ order: ['starter_order'], shake: ['starter_shake'], pack: ['starter_pack'] })
    expect(d.covering).toEqual([])
  })
  it('派到的人生病或排休，替補頂上；沒有替補就缺人且大幅變慢但不停擺', () => {
    const sub = newHired(EMPLOYEES[0].id, 30, 0)
    const sick = set([...base(), sub], 'starter_shake', { sickDays: 2 })
    const d = planDuty(sick, 1)
    expect(d.posts.shake).toEqual([sub.id])
    expect(d.covering).toEqual([sub.id])
    const off = setOff([...base(), sub], 'starter_pack', true)
    expect(planDuty(off, 1).posts.pack).toEqual([sub.id])

    const none = set(base(), 'starter_shake', { sickDays: 2 })
    const dn = planDuty(none, 1)
    expect(dn.posts.shake).toEqual([])
    const crew = crewMods(none, dn)
    expect(crew.vacant).toEqual(['shake'])
    expect(crew.postSpeed.shake).toBeCloseTo(VACANT_SPEED)
    const sec = operatingMods(newShop(1, Math.random), crew).serviceSec
    expect(sec).toBeGreaterThan(DEFAULT_SERVICE_SEC * 1.5)
    expect(Number.isFinite(sec)).toBe(true)
  })
  it('替補挑這個崗位效率最高的人', () => {
    const [a, b] = [best('shake')[0], best('shake').at(-1)!]
    const staff = set([...base(), newHired(b.id, 10, 0), newHired(a.id, 10, 0)], 'starter_shake', { off: true })
    expect(planDuty(staff, 1).posts.shake).toEqual([a.id])
  })
  it('第 2 個名額：LV4 前只有 1 位搖杯上班，LV4 後 2 位同時動手但第 2 位只算 7 成', () => {
    const second = newHired(EMPLOYEES[1].id, 30, 0, 'shake')
    const staff = [...base(), second]
    expect(planDuty(staff, 3).posts.shake).toHaveLength(1)
    const d = planDuty(staff, 4)
    expect(d.posts.shake).toHaveLength(2)
    const e = efficiency(second, 'shake')
    expect(crewMods(staff, d).postSpeed.shake).toBeCloseTo(Math.max(e, 1) + 0.7 * Math.min(e, 1))
  })
  it('派班：名額滿了會擠掉最早派到的人，派到替補則解除崗位', () => {
    const x = newHired(EMPLOYEES[0].id, 30, 0)
    const staff = assignPost([...base(), x], x.id, 'shake', 1)
    expect(staff.find((m) => m.id === 'starter_shake')!.post).toBeNull()
    expect(staff.find((m) => m.id === x.id)!.post).toBe('shake')
    expect(assignPost(staff, x.id, null, 1).find((m) => m.id === x.id)!.post).toBeNull()
  })
})

describe('打烊結算：疲勞、經驗、生病', () => {
  const duty = planDuty(base(), 1)
  const settle = (staff: HiredStaff[], cups = 20, rng = NEVER, fatigueRate = 1) => settleStaffDay(staff, planDuty(staff, 1), { cups, fatigueRate }, rng)

  it('上班累積疲勞與經驗；沒上班的人恢復疲勞、排休只管一天', () => {
    const sub = { ...newHired(EMPLOYEES[0].id, 30, 0), fatigue: 60 }
    const r = settle(setOff([...base(), sub], 'starter_order', true))
    const by = (id: string) => r.staff.find((m) => m.id === id)!
    expect(by('starter_shake').fatigue).toBeGreaterThan(0)
    expect(by('starter_shake').exp).toBeGreaterThan(0)
    expect(by('starter_order').off).toBe(false)
    // starter_order 排休，由替補頂上：替補累積疲勞，starter_order 沒有
    expect(by('starter_order').exp).toBe(0)
    expect(by(sub.id).fatigue).toBeGreaterThan(60)
    expect(by(sub.id).exp).toBeGreaterThan(0)
  })
  it('休息一天通常能恢復（疲勞 50 以內歸零）', () => {
    const tired = set(base(), 'starter_pack', { fatigue: 50, off: true })
    expect(settle(tired).staff.find((m) => m.id === 'starter_pack')!.fatigue).toBe(0)
  })
  it('疲勞速度倍率（道具）會減緩累積', () => {
    const normal = settle(base(), 20, NEVER, 1).staff[0].fatigue
    const slow = settle(base(), 20, NEVER, 0.7).staff[0].fatigue
    expect(slow).toBeLessThan(normal)
  })
  it('經驗滿了升級，等級越高所需經驗越多，滿級後不再累積', () => {
    expect(expToNext(1)).toBe(EXP_LEVEL_BASE)
    expect(expToNext(2)!).toBeGreaterThan(expToNext(1)!)
    expect(expToNext(STAFF_MAX_LEVEL)).toBeNull()
    const near = set(base(), 'starter_order', { exp: EXP_LEVEL_BASE - 1 })
    const r = settle(near)
    expect(r.staff[0].level).toBe(2)
    expect(r.events.some((e) => e.includes('升到熟練等級 2'))).toBe(true)
    const maxed = set(base(), 'starter_order', { level: STAFF_MAX_LEVEL })
    expect(settle(maxed).staff[0].exp).toBe(0)
  })
  it('過勞上班容易生病，生病幾天不能上班，期間休息、病好後可上班', () => {
    const tired = set(base(), 'starter_order', { fatigue: 95 })
    const sick = settle(tired, 20, ALWAYS).staff.find((m) => m.id === 'starter_order')!
    expect(sick.sickDays).toBeGreaterThanOrEqual(2)
    expect(settle(tired, 20, NEVER).staff[0].sickDays).toBe(0)
    // 不累的人不會生病（就算運氣再差）
    expect(settle(base(), 20, ALWAYS).staff.every((m) => m.sickDays === 0)).toBe(true)

    let staff = set(base(), 'starter_order', { sickDays: 2 })
    expect(planDuty(staff, 1).posts.order).toEqual([])
    staff = settle(staff).staff
    expect(staff[0].sickDays).toBe(1)
    const r = settle(staff)
    expect(r.staff[0].sickDays).toBe(0)
    expect(r.events.some((e) => e.includes('病好了'))).toBe(true)
    expect(planDuty(r.staff, 1).posts.order).toEqual(['starter_order'])
  })
  it('疲勞不會超過上下限', () => {
    const r = settle(set(base(), 'starter_order', { fatigue: FATIGUE_MAX }), 999)
    expect(r.staff[0].fatigue).toBeLessThanOrEqual(FATIGUE_MAX)
    expect(settle(base(), 0).staff.every((m) => m.fatigue >= 0)).toBe(true)
    void duty
  })
})

describe('道具效果', () => {
  const shopWith = (items: Record<string, number>, buffs: string[] = []) => ({ ...newShop(1, Math.random), items, buffs })

  it('提神飲：選一位員工消除疲勞並扣道具；沒疲勞不扣', () => {
    expect(isStaffItem('energy_drink')).toBe(true)
    expect(needsTarget('energy_drink')).toBe(true)
    expect(needsTarget('spa_ticket')).toBe(false)
    const staff = set(base(), 'starter_order', { fatigue: 80 })
    const shop = shopWith({ energy_drink: 1 })
    expect(useStaffItem(shop, staff, 'energy_drink').ok).toBe(false)
    expect(useStaffItem(shop, staff, 'energy_drink', 'starter_shake').ok).toBe(false)
    const r = useStaffItem(shop, staff, 'energy_drink', 'starter_order')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.staff.find((m) => m.id === 'starter_order')!.fatigue).toBe(0)
    expect(r.shop.items.energy_drink).toBe(0)
    expect(useStaffItem(r.shop, r.staff, 'energy_drink', 'starter_order').ok).toBe(false)
  })
  it('青草茶治病；護理包全體治病並減疲勞；泡腳券全體減 50 疲勞', () => {
    let staff = set(set(base(), 'starter_order', { sickDays: 3 }), 'starter_shake', { fatigue: 70 })
    const tea = useStaffItem(shopWith({ herbal_tea: 1 }), staff, 'herbal_tea', 'starter_order')
    expect(tea.ok && tea.staff[0].sickDays).toBe(0)
    const kit = useStaffItem(shopWith({ care_kit: 1 }), staff, 'care_kit')
    expect(kit.ok).toBe(true)
    if (kit.ok) {
      expect(kit.staff[0].sickDays).toBe(0)
      expect(kit.staff[1].fatigue).toBe(50)
    }
    staff = set(base(), 'starter_pack', { fatigue: 30 })
    const spa = useStaffItem(shopWith({ spa_ticket: 1 }), staff, 'spa_ticket')
    expect(spa.ok && spa.staff.find((m) => m.id === 'starter_pack')!.fatigue).toBe(0)
  })
  it('醒腦茶包（待生效）提高當天的效率；舒適圍裙（永久）讓疲勞變慢', () => {
    const none = staffBuffs(shopWith({}))
    const focus = staffBuffs(shopWith({}, ['focus_tea']))
    expect(focus.stats.dexterity).toBe(2)
    expect(efficiency(base()[1], 'shake', focus)).toBeGreaterThan(efficiency(base()[1], 'shake', none))
    expect(staffBuffs(shopWith({ soft_apron: 1 })).fatigueRate).toBeCloseTo(0.9)
    expect(staffBuffs(shopWith({}, ['herbal_patch'])).fatigueRate).toBeCloseTo(0.7)
  })
})
