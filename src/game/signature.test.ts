import { describe, expect, it } from 'vitest'
import { SIGNATURE_BONUS_MAX, SIGNATURE_FULL_CUPS } from '../data/trends'
import { createDrink, type Drink } from './drinks'
import { DEFAULT_MIX } from './mixing'
import { nextReputation } from './upgrade'
import { addSignatureCups, effectiveSignatureBonus, setSignature, signatureBonus } from './signature'

const drink = (listed = true): Drink => ({ ...createDrink('d1', '招牌茶', 30, { ...DEFAULT_MIX, baseTeaId: 'black_tea', ingredients: [] }), listed })

describe('招牌飲料', () => {
  it('指定從 0 杯開始；選同一杯不重置；更換重新累積；可取消', () => {
    const a = setSignature(null, 'd1')
    expect(a).toEqual({ drinkId: 'd1', cups: 0 })
    const b = addSignatureCups(a, [{ drinkId: 'd1' }, { drinkId: 'd2' }, { drinkId: 'd1' }])
    expect(b?.cups).toBe(2)
    expect(setSignature(b, 'd1')).toBe(b)
    expect(setSignature(b, 'd2')).toEqual({ drinkId: 'd2', cups: 0 })
    expect(setSignature(b, null)).toBeNull()
  })
  it('只計招牌自己的杯數', () => {
    expect(addSignatureCups({ drinkId: 'd1', cups: 5 }, [{ drinkId: 'x' }])?.cups).toBe(5)
    expect(addSignatureCups(null, [{ drinkId: 'd1' }])).toBeNull()
  })
  it('加成隨杯數增加、有上限', () => {
    expect(signatureBonus(null)).toBe(0)
    expect(signatureBonus({ drinkId: 'd1', cups: 0 })).toBe(0)
    const half = signatureBonus({ drinkId: 'd1', cups: SIGNATURE_FULL_CUPS / 2 })
    expect(half).toBeCloseTo(SIGNATURE_BONUS_MAX / 2)
    expect(signatureBonus({ drinkId: 'd1', cups: SIGNATURE_FULL_CUPS * 10 })).toBe(SIGNATURE_BONUS_MAX)
  })
  it('招牌要在架上才有加成（下架、出季、已刪除都不算）', () => {
    const sig = { drinkId: 'd1', cups: 100 }
    expect(effectiveSignatureBonus(sig, [drink()], 1, 5)).toBeGreaterThan(0)
    expect(effectiveSignatureBonus(sig, [drink(false)], 1, 5)).toBe(0)
    expect(effectiveSignatureBonus(sig, [], 1, 5)).toBe(0)
  })
  it('加成會墊高口碑目標，且口碑不超過 100', () => {
    const r = { cups: 50, averageScore: 7, visitors: 60, abandoned: 0 }
    expect(nextReputation(40, r, 6)).toBeGreaterThan(nextReputation(40, r))
    expect(nextReputation(99, { ...r, averageScore: 10 }, 6)).toBeLessThanOrEqual(100)
  })
})
