// 地區資料：路人流量、時段分布、客群權重。租金在 economy.ts、對手店在 honors.ts。
// 商業區目前是簡易版（數值皆為草案）；專屬規則與限定材料之後再加。
// 文教區的校曆、各日型人流與零用錢在 school.ts；工業區的廠區行事曆與團購在 factory.ts。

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
  /** 有校曆：人流依上課日／考試週／假日／寒暑假改變（hourMult 會被日型覆蓋），學生有零用錢上限 */
  schoolCalendar?: boolean
  /** 有廠區行事曆：交接班尖峰、團購（hourMult 會被日型覆蓋） */
  factoryCalendar?: boolean
  /** 知名度帶來的專程客倍率（沒寫為 1） */
  fameDraw?: number
  /** 整區體感溫度加成（°C，沒寫為 0） */
  heatShift?: number
  /** 整區的價格敏感度倍率（沒寫為 1） */
  priceSensitivity?: number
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
    blurb: '學生多、零用錢有限；放學爆量又結伴來，考試週和寒暑假整條街都不一樣。',
    passersPerMinute: 0.1,
    schoolCalendar: true,
    priceSensitivity: 1.15,
    hourMult: { 10: 0.4, 11: 0.6, 12: 1.6, 13: 0.8, 14: 0.5, 15: 0.9, 16: 2.0, 17: 2.0, 18: 1.4, 19: 0.9, 20: 0.6, 21: 0.3 },
    segmentWeights: {
      kid: 7, high_schooler: 9, college_student: 7, exam_student: 5, varsity_player: 5, dance_club: 5, esports_kid: 5, teacher: 3, pickup_dad: 3,
      ant_man: 2, food_blogger: 1, office_worker: 1, housewife: 3, delivery_rider: 1,
    },
    segmentHourBoosts: {
      kid: [{ from: 15, to: 18, mult: 2 }],
      high_schooler: [{ from: 16, to: 20, mult: 2 }],
      varsity_player: [{ from: 17, to: 20, mult: 2 }],
      dance_club: [{ from: 17, to: 21, mult: 1.8 }],
      esports_kid: [{ from: 16, to: 22, mult: 1.6 }],
      teacher: [{ from: 12, to: 14, mult: 2.5 }],
      pickup_dad: [{ from: 16, to: 18, mult: 2.5 }],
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
    blurb: '交接班一到整批人湧進來，一個人常幫整組代買；廠區悶熱、口味要重。',
    passersPerMinute: 0.055,
    factoryCalendar: true,
    priceSensitivity: 0.9,
    heatShift: 3,
    fameDraw: 0.55,
    hourMult: { 10: 0.3, 11: 0.4, 12: 3.6, 13: 0.4, 14: 0.25, 15: 0.4, 16: 3.4, 17: 0.8, 18: 0.5, 19: 0.5, 20: 3.0, 21: 0.5 },
    segmentWeights: {
      forklift: 7, welder: 7, trucker: 5, line_lead: 5, qc: 6, canteen: 4,
      engineer: 5, delivery_rider: 3, office_worker: 2, ball_uncle: 2, ant_man: 2, new_dad: 2, college_student: 2,
    },
    segmentHourBoosts: {
      canteen: [{ from: 10, to: 12, mult: 2.5 }],
      trucker: [{ from: 13, to: 16, mult: 2 }],
      line_lead: [{ from: 16, to: 17, mult: 1.5 }],
      ball_uncle: [{ from: 17, to: 20, mult: 1.8 }],
    },
    hasRegulars: true,
  },
}

export const DISTRICT_IDS = Object.keys(DISTRICTS) as readonly DistrictId[]
