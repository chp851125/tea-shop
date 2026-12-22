// 對手店、月排行、比賽與年度獎的資料（數值皆為草案，可調整）。純資料，不含邏輯。
// 日後新增比賽：在 CONTESTS 加一筆；新增地區的對手：在 RIVALS 加一筆。
import type { DistrictId } from './districts'

/** 獎勵：金額與知名度依店鋪等級放大（沿用 EVENT_CASH_SCALE），口碑不放大。 */
export interface Reward {
  cash: number
  fame: number
  rep: number
}

export const NO_REWARD: Reward = { cash: 0, fame: 0, rep: 0 }

// ---------- 對手店 ----------

export interface RivalDef {
  name: string
  owner: string
  icon: string
  blurb: string
  /** 第 1 個遊戲月的月營收，之後每月成長 growth（複利），上限 maxRevenue；再乘月份人流係數與雜訊 */
  baseRevenue: number
  growth: number
  maxRevenue: number
  /** 月營收的隨機浮動（±比例） */
  noise: number
  /** 平均評價（0–10）：起始、每月提升、上限，再加 ±0.3 的浮動 */
  baseScore: number
  scoreGrowth: number
  maxScore: number
  /** 平均單價（用來換算杯數） */
  avgPrice: number
  /** 口碑：起始、每個遊戲月提升、上限（年度最佳店鋪比較用） */
  baseRep: number
  repGrowth: number
  maxRep: number
  /** 各月份的營收倍率（沒列出為 1） */
  monthMult?: Readonly<Record<number, number>>
}

/** 各地區的對手店。 */
export const RIVALS: Readonly<Record<DistrictId, RivalDef>> = {
  residential: {
    name: '暖暖手作茶坊',
    owner: '蘭姨',
    icon: '🏮',
    blurb: '開在社區公園對面的老店，蘭姨記得每位街坊的口味，用老交情打底，慢慢但穩定地往上長。',
    baseRevenue: 36000,
    growth: 0.045,
    maxRevenue: 250000,
    noise: 0.12,
    baseScore: 6.6,
    scoreGrowth: 0.04,
    maxScore: 8.0,
    avgPrice: 45,
    baseRep: 50,
    repGrowth: 0.8,
    maxRep: 85,
  },
  school: {
    name: '放課鈴冰飲站',
    owner: '阿哲',
    icon: '🛎️',
    blurb: '校門口的年輕老闆阿哲，前熱舞社社長。大杯便宜、店裡放很大聲的音樂，開學季辦集點大戰，寒暑假就跑去追演唱會，生意跟著掉。',
    monthMult: { 1: 0.85, 2: 1.1, 7: 0.7, 8: 0.7, 9: 1.2 },
    baseRevenue: 38000, growth: 0.05, maxRevenue: 260000, noise: 0.16,
    baseScore: 6.4, scoreGrowth: 0.045, maxScore: 8.0,
    avgPrice: 40, baseRep: 48, repGrowth: 0.9, maxRep: 84,
  },
  business: {
    name: '秒取茶吧',
    owner: '程經理',
    icon: '⏱️',
    blurb: '辦公大樓一樓的連鎖式小店，出杯快、流程一絲不苟。',
    baseRevenue: 48000, growth: 0.045, maxRevenue: 300000, noise: 0.1,
    baseScore: 6.8, scoreGrowth: 0.04, maxScore: 8.2,
    avgPrice: 55, baseRep: 52, repGrowth: 0.8, maxRep: 86,
  },
  industrial: {
    name: '大桶伯茶攤',
    owner: '火伯',
    icon: '🛢️',
    blurb: '廠區大門旁做了三十年的茶攤，老闆火伯是退休的鍋爐工，嗓門大、料下得兇、用不鏽鋼大桶裝。認得每條產線的班長，熱天生意最旺，過年跟著工廠一起休。',
    monthMult: { 2: 0.7, 3: 1.1, 6: 1.15, 7: 1.15, 8: 1.15, 9: 1.1 },
    baseRevenue: 34000, growth: 0.045, maxRevenue: 240000, noise: 0.14,
    baseScore: 6.5, scoreGrowth: 0.04, maxScore: 7.9,
    avgPrice: 40, baseRep: 50, repGrowth: 0.8, maxRep: 84,
  },
}

// ---------- 月排行 ----------

/** 當月營業天數不到這個數，不排行（遊戲月被中途切換時的零碎月份） */
export const MONTH_MIN_DAYS = 14
/** 月排行第一的獎勵 */
export const MONTH_FIRST_REWARD: Reward = { cash: 600, fame: 8, rep: 1 }
/** 零客訴月：營業天數、杯數的下限 */
export const ZERO_COMPLAINT_MIN_DAYS = 20
export const ZERO_COMPLAINT_MIN_CUPS = 100
/** 客訴 = 總評低於此分的杯子（含漏杯扣分後），或當天發生客訴類事件 */
export const COMPLAINT_SCORE = 3

// ---------- 比賽 ----------

export type ContestJudge = 'ice' | 'hot' | 'creative' | 'service' | 'hygiene'

export interface ContestDef {
  id: string
  name: string
  icon: string
  /** 比賽說明（成就頁顯示） */
  desc: string
  /** 評比期間的月份（最後一個月的月底結算；跨年的如 12、1、2 依序排列） */
  months: readonly number[]
  judge: ContestJudge
  /** 參賽門檻：期間內至少營業幾天；冰／熱飲賽另需至少賣出幾杯該溫度的飲料 */
  minDays: number
  minCups?: number
  /** 分數 = 平均評價 × 10 + min(volumeCap, 杯數 ÷ volumeDiv)（只有冰／熱飲賽用得到） */
  volumeDiv?: number
  volumeCap?: number
  /** 對手的分數：起始、每過一個遊戲年提升、上限，再加 ±noise 的浮動 */
  rival: { base: number; perYear: number; max: number; noise: number }
  champion: Reward
  runnerUp: Reward
}

export const CONTESTS: readonly ContestDef[] = [
  {
    id: 'service', name: '服務評選', icon: '🛎️',
    desc: '比誰讓客人等得少、抱怨少、評價高。排隊放棄率越低越好，客訴要少。',
    months: [2, 3], judge: 'service', minDays: 20,
    rival: { base: 66, perYear: 3, max: 86, noise: 4 },
    champion: { cash: 1500, fame: 40, rep: 2 }, runnerUp: { cash: 300, fame: 10, rep: 0 },
  },
  {
    id: 'hygiene', name: '衛生評鑑', icon: '🧼',
    desc: '評鑑期間每天的清潔度平均。多花點錢在清潔與除蟲上。',
    months: [4, 5], judge: 'hygiene', minDays: 20,
    rival: { base: 70, perYear: 3, max: 90, noise: 4 },
    champion: { cash: 1500, fame: 30, rep: 3 }, runnerUp: { cash: 300, fame: 8, rep: 1 },
  },
  {
    id: 'summer_ice', name: '夏季冰飲賽', icon: '🧊',
    desc: '6–8 月賣出的冰飲，比平均評價與賣出杯數。至少賣出 100 杯冰飲才能參賽。',
    months: [6, 7, 8], judge: 'ice', minDays: 30, minCups: 100, volumeDiv: 60, volumeCap: 12,
    rival: { base: 68, perYear: 3, max: 90, noise: 4 },
    champion: { cash: 2000, fame: 50, rep: 2 }, runnerUp: { cash: 400, fame: 12, rep: 0 },
  },
  {
    id: 'creative', name: '創意飲料賽', icon: '💡',
    desc: '拿出你得過創意獎的飲料來比，看它的長期平均評價。要先有得過創意獎的飲料才能參賽。',
    months: [9, 10], judge: 'creative', minDays: 1,
    rival: { base: 74, perYear: 2, max: 88, noise: 4 },
    champion: { cash: 2000, fame: 40, rep: 3 }, runnerUp: { cash: 400, fame: 10, rep: 1 },
  },
  {
    id: 'winter_hot', name: '冬季熱飲賽', icon: '♨️',
    desc: '12–2 月賣出的熱飲，比平均評價與賣出杯數。至少賣出 100 杯熱飲才能參賽。',
    months: [12, 1, 2], judge: 'hot', minDays: 30, minCups: 100, volumeDiv: 60, volumeCap: 12,
    rival: { base: 68, perYear: 3, max: 90, noise: 4 },
    champion: { cash: 2000, fame: 50, rep: 2 }, runnerUp: { cash: 400, fame: 12, rep: 0 },
  },
]

// ---------- 年度獎（每年 12 月底，統計當年） ----------

/** 年度統計至少要營業這麼多天才會頒獎 */
export const ANNUAL_MIN_DAYS = 150

export const ANNUAL = {
  /** 人氣飲料獎：當年賣最多杯的飲料，至少賣出這麼多杯 */
  popular: { minCups: 200, reward: { cash: 800, fame: 40, rep: 1 } satisfies Reward },
  /** 最佳店員獎：熟練等級最高的員工（同級比經驗），至少要到這個等級 */
  bestStaff: { minLevel: 3, reward: { cash: 600, fame: 0, rep: 1 } satisfies Reward },
  /** 雜誌推薦：當年平均評價、年底口碑與知名度、杯數都要達標 */
  magazine: { minAvg: 7.5, minRep: 60, minFame: 150, minCups: 300, reward: { cash: 0, fame: 60, rep: 1 } satisfies Reward },
  /** 年度最佳店鋪：與對手比營收、平均評價、年底口碑三項，贏兩項以上 */
  bestShop: { reward: { cash: 3000, fame: 80, rep: 3 } satisfies Reward },
} as const

export const ANNUAL_NAMES = {
  popular: { name: '人氣飲料獎', icon: '🥤' },
  bestStaff: { name: '最佳店員獎', icon: '🧑‍🍳' },
  magazine: { name: '雜誌推薦', icon: '📖' },
  bestShop: { name: '年度最佳店鋪', icon: '🏆' },
} as const

export type AnnualId = keyof typeof ANNUAL_NAMES

/** 創意獎（單杯飲料達到創意條件時頒發，每杯只領一次） */
export const CREATIVE_AWARD: Reward = { cash: 500, fame: 20, rep: 0 }
