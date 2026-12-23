import { describe, expect, it } from 'vitest'
import { GATES, MAP_H, MAP_W, STROLL_ROUTES, WALK_NODES, type NodeId } from '../data/map'
import { findRoute, gateToDoor, leavePath, queueSpot, strollSpot, strollToDoor } from './walk'

const outside = ([x, y]: readonly [number, number]) => x < 0 || x > MAP_W || y < 0 || y > MAP_H

describe('街景走路路線', () => {
  it('每個節點都走得到店門口，出入口都在畫面外', () => {
    for (const n of Object.keys(WALK_NODES) as NodeId[]) expect(findRoute(n, 'door').at(-1)).toBe('door')
    for (const g of GATES) expect(outside(WALK_NODES[g].at)).toBe(true)
  })

  it('路人從畫面外進來、走到畫面外，中途不會瞬移', () => {
    for (let id = 1; id <= STROLL_ROUTES.length * 2; id++) {
      expect(outside(strollSpot(id, 0).at)).toBe(true)
      expect(outside(strollSpot(id, 1).at)).toBe(true)
      let prev = strollSpot(id, 0).at
      for (let i = 1; i <= 200; i++) {
        const { at } = strollSpot(id, i / 200)
        expect(Math.hypot(at[0] - prev[0], at[1] - prev[1])).toBeLessThan(12)
        prev = at
      }
    }
  })

  it('被招攬時從原地出發，走到店門口，不走回頭路', () => {
    for (let id = 1; id <= 14; id++) {
      for (const p of [0, 0.3, 0.6, 1]) {
        const path = strollToDoor(id, p)
        expect(path[0]).toEqual(strollSpot(id, p).at)
        expect(path.at(-1)).toEqual(gateToDoor(id).at(-1))
        // 每個節點最多經過一次
        expect(new Set(path.slice(1).map(String)).size).toBe(path.length - 1)
      }
    }
  })

  it('離開時從隊伍位置走到畫面外', () => {
    for (let id = 1; id <= 8; id++) {
      const path = leavePath(id, queueSpot(3))
      expect(path[0]).toEqual(queueSpot(3))
      expect(outside(path.at(-1)!)).toBe(true)
    }
  })
})
