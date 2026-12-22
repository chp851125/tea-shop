// 街景地圖的座標（背景圖 1344×756 的像素）。四區背景是同一個街角構圖，共用一份。純資料。

export const MAP_W = 1344
export const MAP_H = 756

export type Point = readonly [number, number]

/** 店面圖的底部中心（左上方空地）與寬度 */
export const SHOP_SPOT = { x: 350, y: 392, width: 250 } as const

/** 店員站位（腳底） */
export const STAFF_SPOTS: readonly Point[] = [[478, 368], [524, 390], [570, 412]]

/** 排隊路線：第一點是櫃檯，之後沿空地出口接到人行道 */
export const QUEUE_PATH: readonly Point[] = [[372, 420], [285, 450], [248, 492], [360, 552], [500, 620], [615, 668], [720, 660], [900, 590]]
/** 隊伍中前後兩人的間距 */
export const QUEUE_GAP = 40

/** 路人走的人行道（單向；另一方向反著走） */
export const WALK_PATHS: readonly (readonly Point[])[] = [
  [[-30, 362], [150, 462], [360, 576], [560, 672], [662, 694], [830, 628], [1060, 538], [1374, 420]],
  [[-30, 340], [140, 440], [350, 552], [500, 626], [640, 670], [860, 590], [1100, 494], [1374, 390]],
]

/** 買完離開的路線（從櫃檯往左邊走出畫面） */
export const EXIT_PATH: readonly Point[] = [[372, 420], [285, 450], [225, 478], [100, 416], [-30, 350]]
