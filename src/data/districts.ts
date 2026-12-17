// 地區資料：路人流量、時段分布、客群權重。第一版只有住宅區。

export type DistrictId = 'residential'

export interface HourBoost {
  /** 起（含）、迄（不含）小時 */
  from: number
  to: number
  mult: number
}

export interface District {
  id: DistrictId
  name: string
  /** 每分鐘走過店門口的路人數（時段、月份、天氣係數之前） */
  passersPerMinute: number
  /** 各小時（10–21）的人流係數 */
  hourMult: Readonly<Record<number, number>>
  /** 客群基本權重（沒列出的客群權重 0，不會出現） */
  segmentWeights: Readonly<Record<string, number>>
  /** 客群的時段加成（沒列出視為 1） */
  segmentHourBoosts: Readonly<Record<string, readonly HourBoost[]>>
  /** 是否有熟客機制 */
  hasRegulars: boolean
}

export const DISTRICTS: Readonly<Record<DistrictId, District>> = {
  residential: {
    id: 'residential',
    name: '住宅區',
    passersPerMinute: 0.08,
    hourMult: { 10: 0.5, 11: 0.8, 12: 1.2, 13: 0.8, 14: 0.7, 15: 1.0, 16: 1.2, 17: 1.4, 18: 1.5, 19: 1.3, 20: 0.9, 21: 0.5 },
    segmentWeights: {
      kid: 6, high_schooler: 5, college_student: 3, office_worker: 4, engineer: 3, housewife: 8, expectant_mom: 2,
      grandpa: 4, grandma: 5, fitness_coach: 2, dieter: 2, delivery_rider: 2, night_nurse: 1, ball_uncle: 3,
      food_blogger: 1, ant_man: 1, house_husband: 3, new_dad: 2, yoga_auntie: 3,
    },
    segmentHourBoosts: {
      kid: [{ from: 15, to: 19, mult: 2 }],
      high_schooler: [{ from: 16, to: 21, mult: 2 }],
      office_worker: [{ from: 18, to: 22, mult: 2 }],
      engineer: [{ from: 18, to: 22, mult: 1.5 }],
      housewife: [{ from: 10, to: 15, mult: 1.8 }],
      grandpa: [{ from: 10, to: 12, mult: 1.6 }, { from: 16, to: 18, mult: 1.6 }],
      grandma: [{ from: 10, to: 12, mult: 1.6 }, { from: 16, to: 18, mult: 1.6 }],
      night_nurse: [{ from: 20, to: 22, mult: 2 }],
      ball_uncle: [{ from: 17, to: 20, mult: 1.8 }],
      delivery_rider: [{ from: 11, to: 14, mult: 1.8 }, { from: 17, to: 20, mult: 1.5 }],
      yoga_auntie: [{ from: 10, to: 12, mult: 1.6 }],
    },
    hasRegulars: true,
  },
}
