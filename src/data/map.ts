// 街景地圖的座標（背景圖 1344×756 的像素）。四區背景的空地與廣場位置相同，共用一份座標。純資料。

import type { DistrictId } from './districts'

export const MAP_W = 1344
export const MAP_H = 756

export type Point = readonly [number, number]

/** 地圖上的人的高度：比店門矮一截，街道才顯得寬、站得下人潮 */
export const PERSON_H = 42
/** 個別客群的身高倍率（沒列出為 1） */
export const PERSON_SCALE: Readonly<Record<string, number>> = { kid: 0.78 }

// ---------- 店面 ----------

/** 店面靠街角那一側的底角，五個等級都對齊這裡 */
export const SHOP_CORNER: Point = [432, 374]
/** 店面的前後順序：站在店前的人都要蓋在它上面 */
export const SHOP_Z = 300

export interface ShopShape {
  /** 斜角店面圖的寬高（圖上的像素）與放到地圖上的倍率 */
  w: number
  h: number
  scale: number
  /** 底角在圖上的位置 */
  corner: Point
  /** 垂直斜切：補足圖與背景街道的角度差 */
  shear: number
  /** 店名：中心 x、y、寬、高（圖上的像素）與斜率 */
  sign: readonly [number, number, number, number, number]
  /** 圖上沒有空白招牌，要另外襯一塊底板 */
  plate?: boolean
}

export const SHOP_SHAPES: readonly ShopShape[] = [
  { w: 208, h: 165, scale: 0.8, corner: [184, 163], shear: 0.24, sign: [124, 12, 112, 20, 0], plate: true },
  { w: 192, h: 211, scale: 0.8, corner: [129, 209], shear: 0.2, sign: [68, 46, 112, 20, 0.08], plate: true },
  { w: 261, h: 247, scale: 0.82, corner: [166, 243], shear: 0.2, sign: [76, 116, 112, 21, 0.21], plate: true },
  { w: 276, h: 268, scale: 0.84, corner: [182, 266], shear: 0.2, sign: [98, 88, 104, 30, 0.2] },
  { w: 280, h: 341, scale: 0.86, corner: [186, 339], shear: 0.2, sign: [92, 189, 100, 24, 0.2] },
]

/** 店員站位（腳底）：店面右前方 */
export const STAFF_SPOTS: readonly Point[] = [[446, 392], [466, 402], [486, 412]]

// ---------- 排隊 ----------

/** 排隊路線：第一點是櫃檯，沿店面前方來回折，整條都在空地裡 */
export const QUEUE_PATH: readonly Point[] = [[362, 362], [256, 312], [228, 326], [360, 386], [332, 400], [226, 352]]
/** 隊伍中前後兩人的間距 */
export const QUEUE_GAP = 19

// ---------- 走路路線 ----------

export interface WalkNode {
  /** 廣場上這一段的中線 */
  at: Point
  /** 人群往兩側散開的最大距離（x、y） */
  spread: Point
}

/** 走路用的節點：人沿著廣場走，散開後仍在地磚範圍內（四區的廣場範圍取交集） */
export const WALK_NODES = {
  // 畫面邊緣（出入口）
  west: { at: [-30, 485], spread: [0, 85] },
  southWest: { at: [340, 802], spread: [130, 0] },
  southEast: { at: [1010, 802], spread: [150, 0] },
  east: { at: [1380, 495], spread: [0, 55] },
  // 空地的開口
  door: { at: [265, 432], spread: [16, 4] },
  // 左側廣場
  w1: { at: [130, 520], spread: [0, 80] },
  w2: { at: [270, 562], spread: [0, 75] },
  w3: { at: [430, 620], spread: [0, 75] },
  // 街角
  c1: { at: [620, 650], spread: [0, 70] },
  c2: { at: [800, 668], spread: [0, 55] },
  // 右側廣場
  e1: { at: [960, 640], spread: [0, 58] },
  e2: { at: [1120, 582], spread: [0, 62] },
  e3: { at: [1240, 542], spread: [0, 58] },
} as const satisfies Record<string, WalkNode>

export type NodeId = keyof typeof WALK_NODES

/** 相鄰的節點（樹狀，兩點之間只有一條路） */
export const WALK_LINKS: readonly (readonly [NodeId, NodeId])[] = [
  ['west', 'w1'], ['w1', 'w2'], ['w2', 'door'], ['w2', 'w3'], ['w3', 'southWest'], ['w3', 'c1'], ['c1', 'c2'],
  ['c2', 'southEast'], ['c2', 'e1'], ['e1', 'e2'], ['e2', 'e3'], ['e3', 'east'],
]

/** 路人從哪裡走到哪裡（都從畫面外進來、走到畫面外） */
export const STROLL_ROUTES: readonly (readonly [NodeId, NodeId])[] = [
  ['east', 'west'], ['southWest', 'east'], ['west', 'east'], ['southEast', 'west'], ['west', 'southWest'], ['east', 'southWest'], ['west', 'southEast'],
]
/** 專程來的客人從哪裡進來、買完往哪裡走 */
export const GATES: readonly NodeId[] = ['west', 'southWest', 'east', 'southEast']

// ---------- 前景遮擋 ----------

/** 各區背景裡站在廣場上的東西：人走到後面（y 比 base 小）時要被擋住 */
export const OCCLUDERS: Readonly<Record<DistrictId, readonly { base: number; shape: readonly Point[] }[]>> = {
  residential: [
    // 路燈
    { base: 660, shape: [[66, 536], [84, 536], [80, 564], [83, 662], [67, 662], [71, 564]] },
    { base: 648, shape: [[902, 527], [920, 527], [915, 556], [919, 649], [903, 649], [907, 556]] },
    { base: 728, shape: [[1258, 645], [1266, 645], [1270, 730], [1254, 730]] },
    // 花台
    { base: 650, shape: [[0, 586], [22, 588], [52, 614], [57, 638], [28, 653], [0, 640]] },
    { base: 706, shape: [[1305, 672], [1344, 648], [1344, 712], [1305, 698]] },
  ],
  school: [
    { base: 510, shape: [[322, 475], [336, 475], [336, 511], [322, 511]] },
    { base: 479, shape: [[1253, 445], [1267, 445], [1267, 480], [1253, 480]] },
  ],
  business: [],
  industrial: [],
}
