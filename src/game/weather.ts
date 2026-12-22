import { PRICE_SCORE_POINTS, TEMP_SCORE } from '../data/business'
import { HOUR_TEMP_SHIFT, MONTH_TEMP, RAIN_CHANCE, SUNNY_SHARE, WEATHER_TEMP_SHIFT, type Weather } from '../data/weather'
import type { Temperature } from './mixing'
import type { Rng } from './scoring'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** 依月份擲出當天天氣。 */
export function rollWeather(month: number, rng: Rng): Weather {
  if (rng() < (RAIN_CHANCE[month] ?? 0.3)) return 'rainy'
  return rng() < SUNNY_SHARE ? 'sunny' : 'cloudy'
}

/** 體感溫度（°C）：月均溫 + 天氣 + 時段 + 事件修正（寒流、熱浪等，預設 0）。 */
export function feelTemp(month: number, weather: Weather, hour: number, shift = 0): number {
  const hourShift = HOUR_TEMP_SHIFT.find(([from, to]) => hour >= from && hour < to)?.[2] ?? 0
  return (MONTH_TEMP[month] ?? 22) + WEATHER_TEMP_SHIFT[weather] + hourShift + shift
}

/** 溫度分（0–10）：冰飲怕冷、熱飲怕熱。 */
export function temperatureScore(temperature: Temperature, feel: number): number {
  const t = TEMP_SCORE
  const raw = temperature === 'ice' ? 10 - Math.max(0, t.iceComfort - feel) * t.iceSlope : 10 - Math.max(0, feel - t.hotComfort) * t.hotSlope
  return clamp(raw, 0, 10)
}

/** 價格分（0–10）：價格 / 參考價的比值走折線；sensitivity 越大，超出參考價的部分扣得越重。 */
export function priceScore(price: number, reference: number, sensitivity = 1): number {
  const raw = price / Math.max(1, reference)
  const ratio = raw <= 1 ? raw : 1 + (raw - 1) * sensitivity
  return interpolate(PRICE_SCORE_POINTS, ratio)
}

/** 折線內插：小於第一點取第一點的分數，大於最後一點取最後一點。 */
export function interpolate(pts: readonly (readonly [number, number])[], ratio: number): number {
  if (ratio <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i]
    if (ratio <= x1) {
      const [x0, y0] = pts[i - 1]
      return y0 + ((y1 - y0) * (ratio - x0)) / (x1 - x0)
    }
  }
  return pts[pts.length - 1][1]
}
