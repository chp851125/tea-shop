// 流行風潮與招牌飲料的數值（皆為草案，可調整）。純資料，不含邏輯。
import type { DrinkCategory } from '../game/drinks'

/** 各類飲料能成為風潮的最低店鋪等級（玩家還做不出來的類別不會爆紅） */
export const TREND_CATEGORY_LEVEL: Readonly<Record<DrinkCategory, number>> = {
  juice: 1,
  tea: 1,
  milk_tea: 2,
  other: 3,
  blended: 4,
  slush: 5,
}

/** 風潮名稱（預告與狀態列顯示） */
export const TREND_NAMES: Readonly<Record<DrinkCategory, string>> = {
  juice: '鮮榨果汁',
  tea: '清茶',
  milk_tea: '奶茶',
  other: '特調',
  blended: '冰沙',
  slush: '雪泡',
}

/** 開局後這麼多天內不會有風潮 */
export const TREND_FIRST_QUIET_DAYS = 10
/** 沒有風潮時，每天出現預告的機率（平均約 20 天一次） */
export const TREND_DAILY_CHANCE = 0.05
/** 預告到開始的天數 */
export const TREND_ANNOUNCE_DAYS = 5
/** 風潮持續天數（含頭尾）：2–4 週 */
export const TREND_MIN_DAYS = 14
export const TREND_MAX_DAYS = 28
/** 風潮結束後，至少隔幾天才會有下一次 */
export const TREND_COOLDOWN_DAYS = 10
/** 風潮期間，菜單有該類飲料時：人流倍率、客人挑飲料時該類的權重倍率 */
export const TREND_TRAFFIC_MULT = 1.3
export const TREND_CHOICE_MULT = 2.5

/** 招牌：每賣出一杯增加的口碑加成、加成上限（口碑點數；相當於賣滿 SIGNATURE_FULL_CUPS 杯） */
export const SIGNATURE_BONUS_PER_CUP = 0.02
export const SIGNATURE_BONUS_MAX = 6
export const SIGNATURE_FULL_CUPS = SIGNATURE_BONUS_MAX / SIGNATURE_BONUS_PER_CUP
