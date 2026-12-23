// 街景走路路線：全部是「依時間算位置」的純函式，與 React 無關。
import { GATES, QUEUE_GAP, QUEUE_PATH, STROLL_ROUTES, WALK_LINKS, WALK_NODES, type NodeId, type Point } from '../data/map'
import { pathLength, pointAt } from './path'

const NEXT = new Map<NodeId, NodeId[]>()
for (const [a, b] of WALK_LINKS) {
  NEXT.set(a, [...(NEXT.get(a) ?? []), b])
  NEXT.set(b, [...(NEXT.get(b) ?? []), a])
}

/** 兩個節點之間的路（含頭尾）。路網是樹狀，只有一條。 */
export function findRoute(from: NodeId, to: NodeId): NodeId[] {
  const walk = (at: NodeId, prev: NodeId | null): NodeId[] | null => {
    if (at === to) return [at]
    for (const n of NEXT.get(at) ?? []) {
      if (n === prev) continue
      const rest = walk(n, at)
      if (rest) return [at, ...rest]
    }
    return null
  }
  return walk(from, null) ?? [from]
}

/** 每個人走自己的一條線（−1 到 1），分散在整個廣場的寬度上。 */
const lane = (id: number) => ((id * 0.618034) % 1) * 2 - 1
const places = (nodes: readonly NodeId[], id: number) =>
  nodes.map((n): Point => {
    const { at, spread } = WALK_NODES[n]
    return [at[0] + spread[0] * lane(id), at[1] + spread[1] * lane(id)]
  })

export interface Spot {
  at: Point
  /** 正在往左走 */
  left: boolean
  /** 正在往畫面上方走（看得到背影） */
  up: boolean
}

/** 沿路線走到 progress（0–1）的位置與方向。 */
export function along(path: readonly Point[], progress: number): Spot {
  const d = Math.min(1, Math.max(0, progress)) * pathLength(path)
  const at = pointAt(path, d)
  const ahead = pointAt(path, d + 2)
  const behind = pointAt(path, d - 2)
  return { at, left: ahead[0] < behind[0], up: ahead[1] < behind[1] }
}

const strollNodes = (id: number) => {
  const [a, b] = STROLL_ROUTES[id % STROLL_ROUTES.length]
  return findRoute(a, b)
}

/** 路人：從畫面外走進來、沿人行道走到另一頭離開。 */
export function strollSpot(id: number, progress: number): Spot {
  return along(places(strollNodes(id), id), progress)
}

/** 走在半路的路人決定來店：從現在的位置沿人行道走到店門口。 */
export function strollToDoor(id: number, progress: number): Point[] {
  const nodes = strollNodes(id)
  const pts = places(nodes, id)
  const at = along(pts, progress).at
  let rest = Math.min(1, Math.max(0, progress)) * pathLength(pts)
  let i = 0
  while (i < pts.length - 2) {
    const len = pathLength([pts[i], pts[i + 1]])
    if (rest <= len) break
    rest -= len
    i++
  }
  const route = findRoute(nodes[i], 'door')
  // 門口在前方：從下一個節點接；在後方：折返到上一個節點
  return [at, ...places(route[1] === nodes[i + 1] ? route.slice(1) : route, id)]
}

const gateOf = (id: number) => GATES[(id * 7 + 1) % GATES.length]

/** 專程來的客人：從畫面邊緣走到店門口。 */
export function gateToDoor(id: number): Point[] {
  return places(findRoute(gateOf(id), 'door'), id)
}

/** 離開：從隊伍中的位置走出店門，沿人行道離開畫面。 */
export function leavePath(id: number, from: Point): Point[] {
  return [from, ...places(findRoute('door', gateOf(id + 1)), id)]
}

/** 隊伍第 i 位的位置（0 = 櫃檯）。 */
export const queueSpot = (i: number): Point => pointAt(QUEUE_PATH, i * QUEUE_GAP)
