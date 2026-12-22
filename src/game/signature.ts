import { SIGNATURE_BONUS_MAX, SIGNATURE_BONUS_PER_CUP } from '../data/trends'
import { isOnSale, type Drink } from './drinks'

// 招牌飲料：可指定 1 杯，賣越多口碑加成越高（有上限）；更換後重新累積。

export interface Signature {
  drinkId: string
  /** 指定後累積賣出的杯數 */
  cups: number
}

/** 指定（或更換）招牌；選到目前的招牌不變，更換則杯數歸零；null 為取消。 */
export function setSignature(current: Signature | null, drinkId: string | null): Signature | null {
  if (drinkId === null) return null
  if (current?.drinkId === drinkId) return current
  return { drinkId, cups: 0 }
}

/** 招牌的口碑加成（口碑點數）：杯數越多越高，到上限為止。 */
export function signatureBonus(sig: Signature | null): number {
  return sig ? Math.min(SIGNATURE_BONUS_MAX, sig.cups * SIGNATURE_BONUS_PER_CUP) : 0
}

/** 打烊：把當天賣出的招牌杯數累進去。 */
export function addSignatureCups(sig: Signature | null, orders: readonly { drinkId: string; qty?: number }[]): Signature | null {
  if (!sig) return null
  const n = orders.reduce((a, o) => a + (o.drinkId === sig.drinkId ? (o.qty ?? 1) : 0), 0)
  return n === 0 ? sig : { ...sig, cups: sig.cups + n }
}

/** 今天實際生效的口碑加成：招牌要在架上（上架且在產季）才算。 */
export function effectiveSignatureBonus(sig: Signature | null, drinks: readonly Drink[], level: number, month: number): number {
  const d = sig && drinks.find((x) => x.id === sig.drinkId)
  return d && isOnSale(d, level, month) ? signatureBonus(sig) : 0
}
