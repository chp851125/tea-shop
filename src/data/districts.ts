// 地區資料：路人流量、時段分布、客群權重。租金在 economy.ts、對手店在 honors.ts。
// 文教、商業、工業區目前是簡易版（數值皆為草案）；專屬規則與限定材料之後再加。

export type DistrictId = 'residential' | 'school' | 'business' | 'industrial'

export const START_DISTRICT: DistrictId = 'residential'

export interface HourBoost {
  /** 起（含）、迄（不含）小時 */
  from: number
  to: number
  mult: number
}

export interface District {
  id: DistrictId
  name: string
  icon: string
  /** 換區畫面的一句介紹 */
  blurb: string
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
    icon: '🏘️',
    blurb: '街坊鄰居多，熟客會記得你，也會喝膩。',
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
  school: {
    id: 'school',
    name: '文教區',
    icon: '🏫',
    blurb: '學生多、偏愛甜的，放學時間人潮爆量。',
    passersPerMinute: 0.09,
    hourMult: { 10: 0.4, 11: 0.6, 12: 1.6, 13: 0.8, 14: 0.5, 15: 0.9, 16: 2.0, 17: 2.0, 18: 1.4, 19: 0.9, 20: 0.6, 21: 0.3 },
    segmentWeights: { kid: 8, high_schooler: 12, college_student: 9, ant_man: 3, food_blogger: 2, engineer: 2, office_worker: 2, housewife: 3, delivery_rider: 2, dieter: 2 },
    segmentHourBoosts: {
      kid: [{ from: 15, to: 18, mult: 2 }],
      high_schooler: [{ from: 16, to: 20, mult: 2 }],
      office_worker: [{ from: 18, to: 22, mult: 2 }],
      delivery_rider: [{ from: 11, to: 14, mult: 1.8 }],
    },
    hasRegulars: true,
  },
  business: {
    id: 'business',
    name: '商業區',
    icon: '🏢',
    blurb: '上班族趕時間，中午和下班人最多；租金高。',
    passersPerMinute: 0.11,
    hourMult: { 10: 0.8, 11: 1.0, 12: 2.0, 13: 1.6, 14: 0.8, 15: 1.2, 16: 0.8, 17: 0.9, 18: 1.6, 19: 1.0, 20: 0.5, 21: 0.3 },
    segmentWeights: { office_worker: 14, engineer: 8, delivery_rider: 4, dieter: 4, fitness_coach: 2, food_blogger: 2, expectant_mom: 2, yoga_auntie: 2, new_dad: 2, college_student: 2 },
    segmentHourBoosts: {
      delivery_rider: [{ from: 11, to: 14, mult: 1.8 }, { from: 17, to: 20, mult: 1.5 }],
      fitness_coach: [{ from: 18, to: 22, mult: 1.8 }],
    },
    hasRegulars: true,
  },
  industrial: {
    id: 'industrial',
    name: '工業區',
    icon: '🏭',
    blurb: '跟著輪班走的尖峰，客人口味偏重。',
    passersPerMinute: 0.085,
    hourMult: { 10: 0.6, 11: 0.8, 12: 2.0, 13: 0.6, 14: 0.5, 15: 1.6, 16: 1.6, 17: 0.9, 18: 1.0, 19: 0.8, 20: 1.4, 21: 1.0 },
    segmentWeights: { engineer: 10, delivery_rider: 6, night_nurse: 4, ball_uncle: 6, ant_man: 3, new_dad: 4, office_worker: 3, grandpa: 3, college_student: 2 },
    segmentHourBoosts: {
      night_nurse: [{ from: 19, to: 22, mult: 2.5 }],
      ball_uncle: [{ from: 17, to: 20, mult: 1.8 }],
      grandpa: [{ from: 10, to: 12, mult: 1.6 }],
    },
    hasRegulars: true,
  },
}

export const DISTRICT_IDS = Object.keys(DISTRICTS) as readonly DistrictId[]
