import { CLOSE_HOUR, MAX_FRAME_REAL_SEC, OPEN_HOUR, SPEED_GAME_SEC, SUNSET_HOUR, TICK_SEC } from '../data/business'
import { hourOf } from './day'

export type Speed = 'paused' | 'normal' | 'fast'

/** 營業中的夜晚：該月入夜後到打烊。 */
export function isNight(month: number, hour: number): boolean {
  return hour >= (SUNSET_HOUR[month] ?? 18) && hour < CLOSE_HOUR
}

/**
 * 實際速度：不在營業畫面（調配、商店等）或玩家暫停 → 暫停；夜晚 → 快速；其餘照玩家設定。
 * 玩家設定不會被改動，天亮（隔天開店）自然恢復。
 */
export function effectiveSpeed(user: Speed, opts: { active: boolean; month: number; hour: number }): Speed {
  if (!opts.active || user === 'paused') return 'paused'
  return isNight(opts.month, opts.hour) ? 'fast' : user
}

/** 把現實經過的秒數換成要跑的步數；餘數（遊戲秒）留到下一幀。 */
export function stepsFor(carry: number, realSec: number, speed: Speed): { steps: number; carry: number } {
  if (speed === 'paused') return { steps: 0, carry: 0 }
  const game = carry + Math.min(realSec, MAX_FRAME_REAL_SEC) * SPEED_GAME_SEC[speed]
  const steps = Math.floor(game / TICK_SEC)
  return { steps, carry: game - steps * TICK_SEC }
}

/** 營業秒數 → "HH:MM" */
export function formatClock(sec: number): string {
  const total = OPEN_HOUR * 60 + Math.floor(Math.max(0, sec) / 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export { hourOf }
