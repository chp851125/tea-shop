import { describe, expect, it } from 'vitest'
import { DISTRICT_IDS } from '../data/districts'
import { GRAND_ROUNDS } from '../data/grand'
import { CLASSIC_RECIPES } from '../data/recipes'
import type { Portion, SugarLevel } from '../data/scoring'
import { grandOpen, grandWon, judgeRound, originality, recipeKey, recordGrand, retrospective, standings, type RoundResult } from './grand'
import { newHonors, snapshotOf, ruleMet } from './honors'
import type { MixState } from './mixing'
import { newGame, defaultConfig } from './run'
import { parseSave, toSave } from './save'

const rng = () => 0
const stamp = { dayIndex: 1, month: 1, day: 1 }
const mix = (baseTeaId: string, ids: string[], sugar: SugarLevel = 'none', temperature: 'ice' | 'hot' = 'ice', portion: Portion = 'normal'): MixState => ({
  baseTeaId,
  methodId: 'normal',
  sugar,
  temperature,
  ingredients: ids.map((id) => ({ id, portion })),
})
const classicMix = (i: number, temperature: 'ice' | 'hot'): MixState => {
  const c = CLASSIC_RECIPES[i]
  return mix(c.baseTeaId, [...c.ingredientIds], c.sugar, temperature)
}
const play = (mixes: MixState[]) => mixes.map((m, i) => judgeRound(GRAND_ROUNDS[i], { name: `d${i}`, mix: m }, rng))
const fake = (score: number): RoundResult[] => GRAND_ROUNDS.map((r) => ({ roundId: r.id, drinkName: 'x', recipeKey: r.id, judges: [], fit: true, original: 10, score, rivals: r.rivals }))

/** 校準用的好配方（每回合一杯、互不重複） */
const GOOD = [
  mix('green_tea', ['agar', 'dragon_fruit', 'plum']),
  mix('green_tea', ['agar', 'banana', 'plum'], 'none', 'hot'),
  mix('green_tea', ['jasmine', 'mung_bean', 'passion_fruit']),
  mix('green_tea', ['agar', 'papaya', 'plum']),
]

describe('飲料大賽', () => {
  it('四區都通關才開放', () => {
    expect(grandOpen(DISTRICT_IDS.slice(0, 3))).toBe(false)
    expect(grandOpen(DISTRICT_IDS)).toBe(true)
  })

  it('改份量或甜度仍算同一杯配方', () => {
    expect(recipeKey(mix('water', ['lemon', 'honey']))).toBe(recipeKey(mix('water', ['honey', 'lemon'], 'full', 'hot', 'more')))
  })

  it('主題不符會扣分', () => {
    const [ice] = play([GOOD[0]])
    const [hot] = play([{ ...GOOD[0], temperature: 'hot' }])
    expect(hot.fit).toBe(false)
    expect(hot.score).toBeLessThan(ice.score)
  })

  it('經典配方原創分最低；好的原創配方原創分高', () => {
    expect(originality(classicMix(0, 'ice'))).toBe(5)
    expect(originality(GOOD[0])).toBeGreaterThan(5)
  })

  it('只靠經典配方贏不了', () => {
    const results = play([classicMix(0, 'ice'), classicMix(1, 'hot'), classicMix(2, 'ice'), classicMix(3, 'ice')])
    expect(grandWon(results)).toBe(false)
  })

  it('好的原創配方可以奪冠', () => {
    expect(grandWon(play(GOOD))).toBe(true)
  })

  it('總分同分算沒贏', () => {
    const tie = fake(0).map((r, i) => ({ ...r, score: GRAND_ROUNDS[i].rivals.business }))
    expect(standings(tie).findIndex((s) => s.id === 'player')).toBeGreaterThan(0)
  })

  it('輸了只記次數；第一次贏發獎勵與成就，再贏不重複', () => {
    const lost = recordGrand(newHonors(), fake(10), stamp)
    expect(lost.honors.grand).toMatchObject({ attempts: 1, wins: 0 })
    expect(lost.reward.cash).toBe(0)
    expect(lost.honors.unlocked.grand_contest).toBeUndefined()
    const won = recordGrand(lost.honors, fake(99), stamp)
    expect(won.reward.cash).toBeGreaterThan(0)
    expect(won.honors.unlocked.grand_contest).toEqual(stamp)
    const again = recordGrand(won.honors, fake(99), { ...stamp, dayIndex: 9 })
    expect(again.reward.cash).toBe(0)
    expect(again.honors.grand).toMatchObject({ attempts: 3, wins: 2, firstWin: stamp })
    const snap = snapshotOf(again.honors, { districtId: 'residential', cleared: [], history: [], staff: [], level: 5, fame: 0, reputation: 0, bookSize: 0 })
    expect(ruleMet({ type: 'grandContest' }, snap)).toBe(true)
  })

  it('大賽紀錄可存讀；壞資料視為損毀', () => {
    const g = newGame(defaultConfig(), rng)
    const honors = recordGrand(g.honors, fake(99), stamp).honors
    expect(parseSave(toSave({ ...g, honors }, 1))?.honors.grand).toEqual(honors.grand)
    expect(parseSave(toSave({ ...g, honors: { ...honors, grand: { attempts: 'x' } as never } }, 1))).toBeUndefined()
  })

  it('回顧加上換區前的累計', () => {
    const r = retrospective({ ...newHonors(), carried: { cups: 10, revenue: 500, days: 30 } }, [])
    expect(r).toMatchObject({ days: 30, cups: 10, revenue: 500 })
  })
})
