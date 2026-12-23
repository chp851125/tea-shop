// 街景地圖的座標（背景圖 1344×756 的像素）。四區背景是同一個街角構圖，共用一份。純資料。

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

/** 走路用的節點：人只會沿著人行道與斑馬線走 */
export const WALK_NODES = {
  // 畫面邊緣（出入口）
  west: [-30, 328],
  southWest: [440, 796],
  southEast: [1070, 802],
  east: [1380, 370],
  // 左側人行道
  w1: [52, 364],
  w2: [102, 366],
  w3: [152, 388],
  door: [250, 434],
  s1: [350, 484],
  s2: [445, 522],
  s3: [502, 552],
  s4: [560, 584],
  // 街角
  c1: [640, 652],
  c2: [745, 662],
  c3: [858, 640],
  // 右側人行道
  e1: [890, 612],
  e2: [960, 572],
  e3: [1022, 538],
  e4: [1090, 508],
  e5: [1182, 464],
  e6: [1236, 432],
  e7: [1304, 402],
} as const satisfies Record<string, Point>

export type NodeId = keyof typeof WALK_NODES

/** 相鄰的節點（樹狀，兩點之間只有一條路） */
export const WALK_LINKS: readonly (readonly [NodeId, NodeId])[] = [
  ['west', 'w1'], ['w1', 'w2'], ['w2', 'w3'], ['w3', 'door'], ['door', 's1'], ['s1', 's2'], ['s2', 's3'], ['s3', 's4'], ['s4', 'c1'],
  ['c1', 'southWest'], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'southEast'],
  ['c3', 'e1'], ['e1', 'e2'], ['e2', 'e3'], ['e3', 'e4'], ['e4', 'e5'], ['e5', 'e6'], ['e6', 'e7'], ['e7', 'east'],
]

/** 路人從哪裡走到哪裡（都從畫面外進來、走到畫面外） */
export const STROLL_ROUTES: readonly (readonly [NodeId, NodeId])[] = [
  ['east', 'west'], ['southWest', 'west'], ['west', 'east'], ['southEast', 'west'], ['west', 'southWest'], ['east', 'southWest'], ['west', 'southEast'],
]
/** 專程來的客人從哪裡進來、買完往哪裡走 */
export const GATES: readonly NodeId[] = ['west', 'southWest', 'east', 'southEast']

// ---------- 前景遮擋 ----------

/** 背景裡站在人行道上的東西：人走到後面（y 比 base 小）時要被擋住 */
export const OCCLUDERS: readonly { base: number; shape: readonly Point[] }[] = [
  // 行道樹
  { base: 546, shape: [[412, 389], [428, 395], [445, 406], [460, 430], [465, 458], [454, 482], [440, 492], [424, 494], [424, 552], [406, 552], [411, 492], [380, 488], [362, 468], [361, 442], [374, 412], [394, 402]] },
  // 電線桿、號誌桿
  { base: 372, shape: [[55, 165], [64, 165], [66, 369], [54, 369]] },
  { base: 652, shape: [[588, 490], [598, 490], [600, 652], [587, 652]] },
  { base: 652, shape: [[904, 526], [932, 526], [932, 574], [914, 574], [914, 652], [903, 652]] },
]
