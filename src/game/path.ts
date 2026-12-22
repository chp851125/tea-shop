// 折線上取點（街景的路人與排隊位置）。與 React 無關。
import type { Point } from '../data/map'

const segLen = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

export function pathLength(path: readonly Point[]): number {
  let total = 0
  for (let i = 1; i < path.length; i++) total += segLen(path[i - 1], path[i])
  return total
}

/** 沿折線走 distance 後的位置；超出兩端就停在端點。 */
export function pointAt(path: readonly Point[], distance: number): Point {
  let rest = Math.max(0, distance)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const b = path[i]
    const len = segLen(a, b)
    if (rest <= len) {
      const t = len === 0 ? 0 : rest / len
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    rest -= len
  }
  return path[path.length - 1]
}
