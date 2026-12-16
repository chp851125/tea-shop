import { describe, expect, it } from 'vitest'
import { COMMENT_KINDS, COMMENTS } from '../data/comments'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { BASE_TEAS, INGREDIENTS } from '../data/ingredients'
import { commentKind, tasteComment } from './comments'
import { drinkStats, makeTaster, pairingScore, tasteResult, type Recipe } from './scoring'

const stats = (sweet: number, sour: number, bitter: number, rich: number, aroma: number) => ({
  sweet,
  sour,
  bitter,
  rich,
  aroma,
})

const taster = (id: string) => {
  const seg = CUSTOMER_SEGMENTS.find((s) => s.id === id)!
  return { segmentId: id, name: seg.name, gender: 'male' as const, prefs: seg.prefs }
}

describe('評語資料檔', () => {
  it('每個客群、每種情況至少 2 句，且每句 30 字內', () => {
    for (const seg of CUSTOMER_SEGMENTS) {
      for (const kind of COMMENT_KINDS) {
        const lines = COMMENTS[seg.id]?.[kind]
        expect(lines?.length, `${seg.id}.${kind}`).toBeGreaterThanOrEqual(2)
        for (const line of lines) expect(line.length, `${seg.id}.${kind}：${line}`).toBeLessThanOrEqual(30)
      }
    }
  })

  it('沒有多餘的客群，且同一情況內不重複', () => {
    const ids = new Set(CUSTOMER_SEGMENTS.map((s) => s.id))
    for (const id of Object.keys(COMMENTS)) expect(ids.has(id), id).toBe(true)
    for (const id of ids) for (const k of COMMENT_KINDS) expect(new Set(COMMENTS[id][k]).size).toBe(COMMENTS[id][k].length)
  })

  it('不直接說出材料或茶底名稱', () => {
    const names = [...INGREDIENTS.map((i) => i.name), ...BASE_TEAS.map((t) => t.name)].filter((n) => n.length >= 2)
    for (const [id, byKind] of Object.entries(COMMENTS)) {
      for (const [kind, lines] of Object.entries(byKind)) {
        for (const line of lines) for (const n of names) expect(line.includes(n), `${id}.${kind}：${line} 含「${n}」`).toBe(false)
      }
    }
  })
})

describe('commentKind', () => {
  const t = taster('office_worker') // 3,2,4,4,6
  const result = (taste: number, pairing: number) => ({ taste, pairing, score: Math.round((taste + pairing) / 2) })

  it('高分稱讚', () => {
    expect(commentKind(stats(3, 2, 4, 4, 6), t, result(10, 10))).toBe('praise')
    expect(commentKind(stats(9, 9, 9, 9, 9), t, result(7, 9))).toBe('praise')
  })

  it('搭配太差（未達稱讚）說怪', () => {
    expect(commentKind(stats(3, 2, 4, 4, 6), t, result(7, 2))).toBe('odd')
  })

  it('取差距最大的一項，並分高低', () => {
    expect(commentKind(stats(9, 2, 4, 4, 6), t, result(5, 6))).toBe('sweetHi')
    expect(commentKind(stats(3, 2, 4, 4, 0), t, result(5, 6))).toBe('aromaLo')
    expect(commentKind(stats(3, 2, 4, 9, 6), t, result(5, 6))).toBe('richHi')
  })

  it('喜好為 null 的項目不計入', () => {
    const e = taster('engineer') // sour = null
    expect(commentKind(stats(4, 10, 5, 5, 4), e, result(5, 6))).not.toBe('sourHi')
  })
})

describe('tasteComment', () => {
  it('依亂數挑句，結果落在該客群該情況的句庫內', () => {
    const t = taster('kid')
    const s = stats(10, 1, 0, 4, 6)
    const r = { taste: 5, pairing: 6, score: 6 }
    const lines = COMMENTS.kid.sweetHi
    expect(lines).toContain(tasteComment(s, t, r, () => 0))
    expect(tasteComment(s, t, r, () => 0)).toBe(lines[0])
    expect(tasteComment(s, t, r, () => 0.999)).toBe(lines[lines.length - 1])
  })

  it('實際配方也能產出評語', () => {
    const recipe: Recipe = { baseTeaId: BASE_TEAS[0].id, ingredients: [], sugar: 'full' }
    const s = drinkStats(recipe)
    const t = makeTaster(CUSTOMER_SEGMENTS[0], () => 0.5)
    const text = tasteComment(s, t, tasteResult(s, pairingScore(recipe), t.prefs), Math.random)
    expect(text.length).toBeGreaterThan(0)
  })
})
