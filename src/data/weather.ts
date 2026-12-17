export type Weather = 'sunny' | 'cloudy' | 'rainy'

export const WEATHER_NAMES: Readonly<Record<Weather, string>> = {
  sunny: '晴',
  cloudy: '陰',
  rainy: '雨',
}

/** 各月份平均氣溫（°C，台灣中部概略） */
export const MONTH_TEMP: Readonly<Record<number, number>> = {
  1: 16, 2: 17, 3: 19, 4: 23, 5: 26, 6: 28, 7: 30, 8: 30, 9: 28, 10: 25, 11: 21, 12: 17,
}

/** 天氣對氣溫的修正（°C） */
export const WEATHER_TEMP_SHIFT: Readonly<Record<Weather, number>> = { sunny: 2, cloudy: 0, rainy: -3 }

/** 一天中各小時對體感的修正（°C）：[起(含), 迄(不含), 修正] */
export const HOUR_TEMP_SHIFT: readonly (readonly [number, number, number])[] = [
  [0, 12, -1],
  [12, 16, 2],
  [16, 19, 0],
  [19, 24, -2],
]

/** 下雨機率（依月份：梅雨、颱風季偏高） */
export const RAIN_CHANCE: Readonly<Record<number, number>> = {
  1: 0.25, 2: 0.3, 3: 0.3, 4: 0.3, 5: 0.4, 6: 0.4, 7: 0.3, 8: 0.35, 9: 0.3, 10: 0.2, 11: 0.2, 12: 0.2,
}
/** 非雨天中，晴天占的比例 */
export const SUNNY_SHARE = 0.6

/** 天氣對路人流量的係數 */
export const WEATHER_TRAFFIC: Readonly<Record<Weather, number>> = { sunny: 1, cloudy: 0.95, rainy: 0.6 }
/** 天氣對專程客的係數（有目的的人較不受影響） */
export const WEATHER_DEST: Readonly<Record<Weather, number>> = { sunny: 1, cloudy: 1, rainy: 0.8 }
