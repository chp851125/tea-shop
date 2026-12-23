// 趕路的行人：純粹讓街上熱鬧，依時間推算，不存狀態、不影響生意。與 React 無關。
import { HURRY_MAX, HURRY_MIN, HURRY_RATIO, HURRY_SEC, PASSERBY_LINGER_SEC } from '../data/business'
import { hourOf, passerRate, pickSegment, type DayState } from './day'

export interface Hurrier {
  /** 與客人編號錯開 */
  id: number
  segmentId: string
  /** 走到全程的幾成（0–1） */
  progress: number
}

const ID_BASE = 1_000_000

/** 由整數種子產生的亂數（同一個人每次算都一樣） */
function rngOf(seed: number) {
  let a = Math.imul(seed + 1, 0x9e3779b1)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 這一刻街上趕路的行人；人數跟著時段、天氣與地區的人流走。 */
export function hurriers(s: Pick<DayState, 'config' | 'district' | 'endSec'>, now: number): Hurrier[] {
  const out: Hurrier[] = []
  for (let i = 0; i < HURRY_MAX; i++) {
    // 每個位置輪流有人走過，彼此錯開
    const t = now / HURRY_SEC + i / HURRY_MAX
    const lap = Math.floor(t)
    const n = lap * HURRY_MAX + i
    const rng = rngOf(n + (s.config.day ?? 0) * 7919)
    const start = Math.min(s.endSec - 1, Math.max(0, (lap - i / HURRY_MAX) * HURRY_SEC))
    const hour = hourOf(start)
    const target = Math.max(HURRY_MIN, passerRate(s.config, s.district, hour) * PASSERBY_LINGER_SEC * HURRY_RATIO)
    if (rng() * HURRY_MAX >= target) continue
    out.push({ id: ID_BASE + n, segmentId: pickSegment(s.district, hour, rng, s.config.segmentBoost).id, progress: t - lap })
  }
  return out
}
