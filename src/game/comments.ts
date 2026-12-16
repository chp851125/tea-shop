import { COMMENTS, ODD_PAIRING_MAX, PRAISE_SCORE, type CommentKind } from '../data/comments'
import type { FlavorStats } from '../data/types'
import type { Rng, Taster, TasteResult } from './scoring'

const STAT_KEYS = ['sweet', 'sour', 'bitter', 'rich', 'aroma'] as const

/**
 * 評語情況：高分稱讚；搭配太差說「怪」；否則取飲料與該試飲員喜好差距最大的一項
 * （飲料高於喜好為 Hi，低於為 Lo；喜好為 null 的項目不計；差距相同取先出現者）。
 */
export function commentKind(stats: FlavorStats, taster: Taster, result: TasteResult): CommentKind {
  if (result.score >= PRAISE_SCORE) return 'praise'
  if (result.pairing <= ODD_PAIRING_MAX) return 'odd'
  let best: CommentKind = 'praise'
  let bestGap = -1
  for (const k of STAT_KEYS) {
    const want = taster.prefs[k]
    if (want === null) continue
    const diff = stats[k] - want
    if (Math.abs(diff) > bestGap) {
      bestGap = Math.abs(diff)
      best = `${k}${diff >= 0 ? 'Hi' : 'Lo'}` as CommentKind
    }
  }
  return best
}

/** 依客群與情況隨機挑一句評語。 */
export function tasteComment(stats: FlavorStats, taster: Taster, result: TasteResult, rng: Rng): string {
  const pool = COMMENTS[taster.segmentId]?.[commentKind(stats, taster, result)]
  if (!pool || pool.length === 0) throw new Error(`缺少評語：${taster.segmentId}`)
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
}
