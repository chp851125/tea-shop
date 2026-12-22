import { describe, expect, it } from 'vitest'
import { MAP_H, MAP_W, QUEUE_GAP, QUEUE_PATH } from '../data/map'
import { pathLength, pointAt } from './path'

describe('折線取點', () => {
  it('依距離內插，超出兩端停在端點', () => {
    const p = [[0, 0], [10, 0], [10, 10]] as const
    expect(pathLength(p)).toBe(20)
    expect(pointAt(p, 5)).toEqual([5, 0])
    expect(pointAt(p, 15)).toEqual([10, 5])
    expect(pointAt(p, -1)).toEqual([0, 0])
    expect(pointAt(p, 99)).toEqual([10, 10])
  })

  it('排隊路線容得下畫面上最多的 20 人，且都在地圖內', () => {
    expect(pathLength(QUEUE_PATH)).toBeGreaterThanOrEqual(QUEUE_GAP * 19)
    for (let i = 0; i < 20; i++) {
      const [x, y] = pointAt(QUEUE_PATH, i * QUEUE_GAP)
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(MAP_W)
      expect(y).toBeLessThan(MAP_H)
    }
  })
})
