import { SPEED_GAME_SEC, TICK_SEC } from '../data/business'
import { isNight } from '../game/clock'
import { hourOf, recruit, type DayState } from '../game/day'
import type { Rng } from '../game/scoring'

/**
 * 模擬玩家招攬：真人手速有限，每 paceSec 個現實秒說服一位路人（含連點與找下一個人），
 * 夜晚時間變快，能招攬的人就變少；店裡已有 maxQueue 人時先停手。每個 tick 呼叫一次。
 */
export function humanRecruiter(paceSec: number, maxQueue: number, rng: Rng) {
  let ready = 0
  return (s: DayState): void => {
    const speed = isNight(s.config.month, hourOf(Math.min(s.now, s.endSec - 1))) ? SPEED_GAME_SEC.fast : SPEED_GAME_SEC.normal
    ready = Math.min(1, ready + TICK_SEC / (paceSec * speed))
    if (ready < 1 || s.passersby.length === 0 || s.queue.length + s.approaching.length >= maxQueue) return
    ready = 0
    recruit(s, s.passersby[Math.floor(rng() * s.passersby.length)].customer.id, rng)
  }
}
