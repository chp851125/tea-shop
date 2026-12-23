// 營業相關數值（皆為草案，可調整）。純資料，不含邏輯。

/** 營業時間：10:00–22:00 */
export const OPEN_HOUR = 10
export const CLOSE_HOUR = 22
/** 一個時間步長（遊戲內秒） */
export const TICK_SEC = 10

/** 開局資金（日後由存檔狀態取代） */
export const START_CASH = 10000

/** 時間速度：每個現實秒前進幾個遊戲秒。一般一天約 12 分鐘，快速約 2 分鐘。 */
export const SPEED_GAME_SEC: Readonly<Record<'normal' | 'fast', number>> = { normal: 60, fast: 360 }
/** 單一畫面幀最多推進的現實秒數（分頁切走再回來時不要一次快轉很多） */
export const MAX_FRAME_REAL_SEC = 0.25

/** 各月份入夜的小時（營業時間內，此時起視為夜晚，自動快速） */
export const SUNSET_HOUR: Readonly<Record<number, number>> = {
  1: 17, 2: 18, 3: 18, 4: 18, 5: 19, 6: 19, 7: 19, 8: 19, 9: 18, 10: 18, 11: 17, 12: 17,
}

/** 開局的知名度、口碑（日後由存檔狀態取代，這裡給模擬與預設用） */
export const START_FAME = 10
export const START_REPUTATION = 20

/** 出一杯所需秒數（開局三個崗位各 1 人）；日後由員工與設備決定 */
export const DEFAULT_SERVICE_SEC = 120
/** 客人看完菜單決定不買時，占用櫃檯的秒數 */
export const WALKAWAY_SEC = 30

// ---------- 路人與排隊 ----------

/** 路人走過街上（可被招攬）的秒數：每人不同，走得快或慢 */
export const PASSERBY_LINGER_SEC: readonly [number, number] = [3000, 5400]
/**
 * 街上人潮倍率：每個路過的人都能招攬，但路人自己排隊的機率除以同一倍數，
 * 所以不招攬的生意不變，多出來的客人要靠玩家自己去點。
 */
export const CROWD = 9
/** 開店時街上至少有幾位路人 */
export const CROWD_OPENING = 24
/** 街上同時最多幾位路人（畫面與手速的上限） */
export const CROWD_MAX = 90

/** 路人自己排隊的機率 = JOIN_BASE + JOIN_FAME_MAX × 知名度 /（知名度 + JOIN_FAME_HALF） */
export const JOIN_BASE = 0.08
export const JOIN_FAME_MAX = 0.5
export const JOIN_FAME_HALF = 300

/** 知名度帶來的「專程來店」客人：每天人數 = 知名度 × 此值（再乘月份與天氣係數） */
export const DEST_PER_FAME = 0.25

/** 耐心秒數 = (BASE + 口碑 × PER_REP) × (1 ± JITTER)；熟客再乘 REGULAR_PATIENCE_MULT */
export const PATIENCE_BASE_SEC = 600
export const PATIENCE_PER_REP = 6
export const PATIENCE_JITTER = 0.3
export const REGULAR_PATIENCE_MULT = 1.3

/** 客人決定來店後，從街上走到隊伍的秒數（畫面上看得到他走過來） */
export const WALK_IN_SEC = 480

// ---------- 招攬 ----------

/** 招攬成功率下限（開局不低於 40%）與上限 */
export const RECRUIT_MIN = 0.4
export const RECRUIT_MAX = 0.9
export const RECRUIT_BASE = 0.5
/** 知名度加成上限（以 知名度/(知名度+400) 計）、口碑加成上限（口碑 100 滿）、每點魅力加成 */
export const RECRUIT_FAME_MAX = 0.2
export const RECRUIT_FAME_HALF = 400
export const RECRUIT_REP_MAX = 0.1
export const RECRUIT_PER_CHARM = 0.02

/** 一位路人要點幾下才會給答案（最少、最多）；答應或拒絕要點到最後才知道 */
export const RECRUIT_CLICKS: readonly [number, number] = [2, 5]
/** 還在猶豫時說的話：答應或拒絕的人說的都一樣，看不出結果 */
export const RECRUIT_HESITATE: readonly string[] = ['嗯？', '什麼店？', '有賣什麼？', '我想想…', '這樣啊…', '新開的嗎？', '現在嗎？']

// ---------- 天氣、月份係數 ----------

/** 各月份的路人與專程客係數（1–12） */
export const MONTH_TRAFFIC: Readonly<Record<number, number>> = {
  1: 0.9, 2: 0.9, 3: 1, 4: 1, 5: 1, 6: 1.05, 7: 1.1, 8: 1.1, 9: 1, 10: 1, 11: 0.95, 12: 0.95,
}

// ---------- 評分 ----------

/** 單筆總評 = 四項加權平均 */
export const SCORE_WEIGHTS = { taste: 0.3, pairing: 0.25, temp: 0.2, price: 0.25 } as const

/** 價格分：價格 / 參考價（建議定價）的比值 → 分數，折線內插；比值 ≤ 第一點為 10 分。 */
export const PRICE_SCORE_POINTS: readonly (readonly [number, number])[] = [
  [1.0, 10],
  [1.2, 8.5],
  [1.5, 6],
  [2.0, 3],
  [2.5, 1],
  [3.0, 0],
]

/** 溫度分：體感溫度（°C）。冰飲 ≥ ICE_COMFORT 滿分，每低 1°C 扣 ICE_SLOPE；熱飲 ≤ HOT_COMFORT 滿分，每高 1°C 扣 HOT_SLOPE */
export const TEMP_SCORE = { iceComfort: 26, iceSlope: 0.8, hotComfort: 18, hotSlope: 0.9 } as const

/** 評語門檻：價格分、溫度分 ≤ 此值時，評語改說價格或溫度 */
export const COMMENT_LOW_SCORE = 4
/** 喝膩懲罰 ≥ 此值時，評語改說喝膩 */
export const COMMENT_BORED_PENALTY = 1.5

// ---------- 購買決策 ----------

/** 在多杯之間挑選：權重 = exp(CHOICE_SHARPNESS × 總評) */
export const CHOICE_SHARPNESS = 0.5
/** 購買機率 = clamp((總評 − BUY_FLOOR) / BUY_RANGE) × min(1, 價格分 / PRICE_FULL_SCORE) */
export const BUY_FLOOR = 3
export const BUY_RANGE = 4
export const PRICE_FULL_SCORE = 6

// ---------- 熟客與喝膩 ----------

/** 同一客人對同一杯：前 SATIETY_FREE 次不膩，之後每次多扣 SATIETY_STEP 分口味，最多扣 SATIETY_MAX */
export const SATIETY_FREE = 2
export const SATIETY_STEP = 1.5
export const SATIETY_MAX = 6
/** 每過一天，膩感衰減 */
export const SATIETY_DECAY_PER_DAY = 0.2

/** 客人買完、總評 ≥ 此值時，有機會成為熟客 */
export const REGULAR_JOIN_SCORE = 7
/** 成為熟客機率 = REGULAR_JOIN_P × (0.5 + 口碑/100) */
export const REGULAR_JOIN_P = 0.25
/** 熟客人數上限 = REGULAR_CAP_BASE + 口碑 × REGULAR_CAP_PER_REP */
export const REGULAR_CAP_BASE = 10
export const REGULAR_CAP_PER_REP = 0.5
/** 熟客每天來店機率 = REGULAR_VISIT_BASE × (0.6 + 0.4 × 滿意度/10)（熟客滿意度 = 近期總評的移動平均） */
export const REGULAR_VISIT_BASE = 0.3
/** 滿意度移動平均：新值權重 */
export const REGULAR_SATISFACTION_WEIGHT = 0.3
/** 熟客這次總評 < 此值，隔天有 REGULAR_CHURN_P 機率不再光顧 */
export const REGULAR_CHURN_SCORE = 4
export const REGULAR_CHURN_P = 0.5

// ---------- 創意獎 ----------

/** 與任一經典配方至少差幾樣材料（兩邊差集的總數） */
export const CREATIVE_MIN_INGREDIENT_DIFF = 2
/** 平均評價門檻，且至少要有這麼多筆評價才算數 */
export const CREATIVE_MIN_AVG = 8
export const CREATIVE_MIN_RATINGS = 10
/** 「少見的絕配組合」：該組合出現在不超過這麼多個經典配方裡 */
export const RARE_COMBO_MAX_CLASSICS = 1
