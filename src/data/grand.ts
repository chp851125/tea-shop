// 飲料大賽：回合、主題、評審、對手分數與獎勵（數值皆為草案，可調整）。純資料，不含邏輯。
import type { TastePrefs } from './customers'
import type { DistrictId } from './districts'
import type { Reward } from './honors'

export type GrandTheme =
  | { kind: 'temperature'; temperature: 'ice' | 'hot' }
  | { kind: 'tea' }
  | { kind: 'free' }

export interface GrandJudge {
  name: string
  icon: string
  /** 評語口吻借用的客群 id（data/comments.ts） */
  voice: string
  /** 喜好（不顯示給玩家，靠 hint 與評語推敲） */
  prefs: TastePrefs
  hint: string
}

export interface GrandWeights {
  taste: number
  pairing: number
  theme: number
  original: number
}

export interface GrandRound {
  id: string
  name: string
  icon: string
  theme: GrandTheme
  themeText: string
  weights: GrandWeights
  judges: readonly GrandJudge[]
  /** 四家對手店在這一回合的分數（0–100） */
  rivals: Readonly<Record<DistrictId, number>>
}

const p = (sweet: number, sour: number, bitter: number, rich: number, aroma: number): TastePrefs => ({ sweet, sour, bitter, rich, aroma })

const NORMAL_WEIGHTS: GrandWeights = { taste: 0.35, pairing: 0.35, theme: 0.1, original: 0.2 }

export const GRAND_ROUNDS: readonly GrandRound[] = [
  {
    id: 'summer', name: '夏夜解渴', icon: '🧊',
    theme: { kind: 'temperature', temperature: 'ice' }, themeText: '要冰的',
    weights: NORMAL_WEIGHTS,
    judges: [
      { name: '里長伯', icon: '👴', voice: 'grandpa', prefs: p(3, 3, 3, 3, 6), hint: '不愛太甜，喝的是一口清香' },
      { name: '媽媽會長', icon: '👩', voice: 'housewife', prefs: p(5, 5, 1, 3, 5), hint: '酸酸甜甜、清爽不膩最好' },
    ],
    rivals: { residential: 91, school: 88, business: 87, industrial: 86 },
  },
  {
    id: 'exam', name: '考前暖心', icon: '♨️',
    theme: { kind: 'temperature', temperature: 'hot' }, themeText: '要熱的',
    weights: NORMAL_WEIGHTS,
    judges: [
      { name: '老校長', icon: '🧓', voice: 'teacher', prefs: p(3, 1, 4, 4, 6), hint: '講究回甘，甜了會皺眉' },
      { name: '熱食部阿姨', icon: '👵', voice: 'grandma', prefs: p(6, 1, 1, 6, 5), hint: '孩子要暖要飽，甜一點、實在一點' },
    ],
    rivals: { residential: 88, school: 91, business: 86, industrial: 87 },
  },
  {
    id: 'meeting', name: '茶香本味', icon: '🍵',
    theme: { kind: 'tea' }, themeText: '要是茶類或奶茶類',
    weights: NORMAL_WEIGHTS,
    judges: [
      { name: '美食雜誌總編', icon: '🧐', voice: 'food_blogger', prefs: p(4, 2, 3, 5, 8), hint: '香氣要有記憶點' },
      { name: '飯店主廚', icon: '👨‍🍳', voice: 'office_worker', prefs: p(3, 1, 5, 5, 6), hint: '茶味要站得住，別被配料蓋掉' },
    ],
    rivals: { residential: 87, school: 86, business: 92, industrial: 86 },
  },
  {
    id: 'final', name: '決賽・自由創作', icon: '💡',
    theme: { kind: 'free' }, themeText: '不限做法，原創與少見的絕配加分最多',
    weights: { taste: 0.3, pairing: 0.3, theme: 0, original: 0.4 },
    judges: [
      { name: '工會主委', icon: '👷', voice: 'line_lead', prefs: p(6, 2, 3, 7, 5), hint: '要濃、要有料、要過癮' },
      { name: '協會理事長', icon: '🎩', voice: 'food_blogger', prefs: p(4, 3, 2, 5, 8), hint: '看過上千杯，只記得沒喝過的味道' },
      { name: '人氣部落客', icon: '📱', voice: 'college_student', prefs: p(7, 4, 1, 5, 6), hint: '甜香討喜、拍照好看' },
    ],
    rivals: { residential: 87, school: 86, business: 88, industrial: 91 },
  },
]

/** 原創分（0–10）：照抄經典 → 與經典太像 → 差兩樣以上 → 再用到少見絕配 */
export const GRAND_ORIGINAL = { classic: 5, near: 7, far: 8.5, rare: 10 } as const
/** 主題分（0–10）：符合／不符合 */
export const GRAND_THEME_SCORE = { fit: 10, miss: 2 } as const

/** 第一次奪冠的獎勵（固定金額，不隨店鋪等級放大）；之後再贏不重複發 */
export const GRAND_REWARD: Reward = { cash: 20000, fame: 200, rep: 3 }
