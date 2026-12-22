import { DISTRICT_IDS, type DistrictId } from '../data/districts'
import { GRAND_ORIGINAL, GRAND_REWARD, GRAND_THEME_SCORE, type GrandRound } from '../data/grand'
import { NO_REWARD, type Reward } from '../data/honors'
import { CREATIVE_MIN_INGREDIENT_DIFF } from '../data/business'
import { tasteComment } from './comments'
import { minClassicDiff, rareGreatCombos } from './creative'
import { drinkCategory } from './drinks'
import { stampText, unlockAchievements, type HonorState, type Stamp } from './honors'
import { toRecipe, type MixState } from './mixing'
import type { DayRecord } from './report'
import { matchClassic } from './recipes'
import { drinkStats, scoreRecipe, type Rng, type Taster } from './scoring'

// 飲料大賽：開放條件、評分、名次、紀錄。與 React 無關。
// 只看飲料本身（口味、搭配、主題、原創），不看價格與天氣；同一杯配方每次分數相同。

export const grandOpen = (cleared: readonly DistrictId[]): boolean => DISTRICT_IDS.every((d) => cleared.includes(d))

/** 同一配方只能出賽一次：只看茶底、作法與材料（改份量、甜度、冰熱仍算同一杯）。 */
export const recipeKey = (mix: MixState): string => [mix.baseTeaId, mix.methodId, ...mix.ingredients.map((i) => i.id).sort()].join('|')

export function themeFit(round: GrandRound, mix: MixState): boolean {
  const t = round.theme
  if (t.kind === 'temperature') return mix.temperature === t.temperature
  if (t.kind === 'tea') return ['tea', 'milk_tea'].includes(drinkCategory(mix))
  return true
}

export function originality(mix: MixState): number {
  const recipe = toRecipe(mix)
  if (matchClassic(recipe)) return GRAND_ORIGINAL.classic
  if (minClassicDiff(recipe.ingredients.map((i) => i.id)) < CREATIVE_MIN_INGREDIENT_DIFF) return GRAND_ORIGINAL.near
  return rareGreatCombos(recipe) > 0 ? GRAND_ORIGINAL.rare : GRAND_ORIGINAL.far
}

export interface JudgeVerdict {
  name: string
  icon: string
  /** 0–100 */
  score: number
  comment: string
}

export interface RoundResult {
  roundId: string
  drinkName: string
  recipeKey: string
  judges: JudgeVerdict[]
  fit: boolean
  original: number
  /** 本回合得分（評審平均，0–100） */
  score: number
  rivals: Readonly<Record<DistrictId, number>>
}

const round1 = (v: number) => Math.round(v * 10) / 10
const mean = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / a.length

/** 一回合的評分。rng 只影響評語用字，不影響分數。 */
export function judgeRound(round: GrandRound, drink: { name: string; mix: MixState }, rng: Rng): RoundResult {
  const recipe = toRecipe(drink.mix)
  const stats = drinkStats(recipe)
  const fit = themeFit(round, drink.mix)
  const original = originality(drink.mix)
  const w = round.weights
  const theme = fit ? GRAND_THEME_SCORE.fit : GRAND_THEME_SCORE.miss
  const judges = round.judges.map((j): JudgeVerdict => {
    const r = scoreRecipe(recipe, j.prefs)
    const taster: Taster = { segmentId: j.voice, name: j.name, gender: 'female', prefs: j.prefs }
    const score = 10 * (w.taste * r.taste + w.pairing * r.pairing + w.theme * theme + w.original * original)
    return { name: j.name, icon: j.icon, score: round1(score), comment: tasteComment(stats, taster, r, rng) }
  })
  return {
    roundId: round.id,
    drinkName: drink.name,
    recipeKey: recipeKey(drink.mix),
    judges,
    fit,
    original,
    score: round1(mean(judges.map((j) => j.score))),
    rivals: round.rivals,
  }
}

export interface Standing {
  /** 'player' 或對手店所在地區 */
  id: 'player' | DistrictId
  total: number
}

/** 累計名次（高到低）；同分時對手排前面（要贏過才算贏）。 */
export function standings(results: readonly RoundResult[]): Standing[] {
  const total = (f: (r: RoundResult) => number) => round1(results.reduce((a, r) => a + f(r), 0))
  const list: Standing[] = [
    ...DISTRICT_IDS.map((id) => ({ id, total: total((r) => r.rivals[id]) })),
    { id: 'player' as const, total: total((r) => r.score) },
  ]
  return list.sort((a, b) => b.total - a.total)
}

export const grandWon = (results: readonly RoundResult[]): boolean => standings(results)[0].id === 'player'

/** 比完一次：記下次數與最佳成績；第一次奪冠發獎勵並達成成就。 */
export function recordGrand(prev: HonorState, results: readonly RoundResult[], stamp: Stamp): { honors: HonorState; reward: Reward; notes: string[] } {
  const g = prev.grand ?? { attempts: 0, wins: 0, bestTotal: 0 }
  const total = standings(results).find((s) => s.id === 'player')!.total
  const won = grandWon(results)
  const first = won && g.wins === 0
  const reward = first ? GRAND_REWARD : NO_REWARD
  let honors: HonorState = {
    ...prev,
    grand: {
      attempts: g.attempts + 1,
      wins: g.wins + (won ? 1 : 0),
      bestTotal: Math.max(g.bestTotal, total),
      ...(g.firstWin ? { firstWin: g.firstWin } : first ? { firstWin: stamp } : {}),
    },
  }
  const notes: string[] = []
  if (won) {
    const u = unlockAchievements(honors, ['grand_contest'], stamp)
    honors = u.honors
    notes.push(...u.notes)
    if (first) notes.push(`🏆 ${stampText(stamp)}奪下飲料大賽冠軍`)
  }
  return { honors, reward, notes }
}

/** 本輪回顧：換區前累計的數字加上目前這家店的紀錄（舊存檔換區前的天數沒有記錄，不計）。 */
export function retrospective(h: HonorState, history: readonly DayRecord[]) {
  return {
    days: (h.carried?.days ?? 0) + history.length,
    cups: (h.carried?.cups ?? 0) + history.reduce((a, r) => a + r.cups, 0),
    revenue: (h.carried?.revenue ?? 0) + history.reduce((a, r) => a + r.revenue, 0),
    rankFirst: h.boards.filter((b) => b.rank === 1).length,
    awards: h.results.filter((r) => r.won).length,
  }
}
