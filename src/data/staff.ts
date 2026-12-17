// 員工崗位與狀態的數值（草案，可調整）。純資料，不含邏輯。
import type { StaffStat } from './economy'

// ---------- 崗位 ----------

export type PostId = 'order' | 'shake' | 'pack'

export const POSTS: readonly PostId[] = ['order', 'shake', 'pack']

export const POST_NAMES: Readonly<Record<PostId, string>> = {
  order: '點單配料',
  shake: '搖杯調味',
  pack: '封裝收銀',
}

/** 各崗位看哪兩項能力（取平均）。魅力不屬於任何崗位，改影響招客。 */
export const POST_STATS: Readonly<Record<PostId, readonly [StaffStat, StaffStat]>> = {
  order: ['eloquence', 'affinity'],
  shake: ['dexterity', 'strength'],
  pack: ['intelligence', 'dexterity'],
}

/** 各崗位的名額：開局各 1 人；LV4 搖杯 +1、LV5 點單 +1（CLAUDE.md 的店鋪等級表）。 */
export const POST_SLOTS: Readonly<Record<PostId, readonly { level: number; slots: number }[]>> = {
  order: [{ level: 1, slots: 1 }, { level: 5, slots: 2 }],
  shake: [{ level: 1, slots: 1 }, { level: 4, slots: 2 }],
  pack: [{ level: 1, slots: 1 }],
}

// ---------- 開局的 3 位基本員工 ----------

/** 開局的基本員工：三個崗位各 1 人，能力全是 5（效率剛好 1，等於沒有員工系統前的出杯速度）。不能解僱。 */
export const STARTERS: readonly { id: string; name: string; post: PostId; wage: number }[] = [
  { id: 'starter_order', name: '阿圓', post: 'order', wage: 20 },
  { id: 'starter_shake', name: '小豆', post: 'shake', wage: 20 },
  { id: 'starter_pack', name: '阿青', post: 'pack', wage: 20 },
]
export const STARTER_STAT = 5

// ---------- 效率（出杯速度、品質） ----------

/** 能力 5 為基準（效率 1）；每多 1 點效率 +6%。 */
export const NEUTRAL_SKILL = 5
export const SKILL_EFFICIENCY = 0.06
/** 每個熟練等級（第 1 級起算）效率 +2%。 */
export const LEVEL_EFFICIENCY = 0.02
export const EFFICIENCY_MIN = 0.5
export const EFFICIENCY_MAX = 1.8
/** 同一崗位的第 2 位員工，貢獻的速度比例（同時動手，但會互相擋到）。 */
export const SECOND_WORKER_WEIGHT = 0.7
/** 崗位完全沒人時的速度（大幅變慢：耗時變 3 倍，但不停擺）。 */
export const VACANT_SPEED = 1 / 3
/** 品質：口味浮動、漏杯機率的倍率 = 1 ÷ 該崗位效率，限制在這個範圍（沒人時取上限）。 */
export const QUALITY_MULT_MIN = 0.6
export const QUALITY_MULT_MAX = 2
/** 招客：上班員工平均魅力與 5 的差，乘上此值後加進招攬用的魅力。 */
export const CHARM_WEIGHT = 1
/** 能力暫時加成後的上限（道具）。 */
export const STAT_BUFF_CAP = 12

// ---------- 經驗與等級 ----------

export const STAFF_MAX_LEVEL = 10
/** 上班一天的基本經驗，與當天全店賣出每杯的額外經驗（每杯加成有上限）。 */
export const EXP_PER_DAY = 10
export const EXP_PER_CUP = 0.15
export const EXP_CUP_CAP = 60
/** 升到下一級所需經驗：基本值 + 步進 ×（目前等級 − 1）。 */
export const EXP_LEVEL_BASE = 40
export const EXP_LEVEL_STEP = 20

// ---------- 疲勞、生病 ----------

export const FATIGUE_MAX = 100
/** 上班一天累積的疲勞 = 基本值 + 每杯 × 杯數（杯數有上限）；再乘疲勞累積速度倍率（道具）。 */
export const FATIGUE_PER_DAY = 10
export const FATIGUE_PER_CUP = 0.3
export const FATIGUE_CUP_CAP = 40
/** 每天夜裡自然恢復（沒生病、有上班的人）。 */
export const FATIGUE_NIGHT_RECOVER = 8
/** 沒上班的一天（排休、被替補換下、生病在家）額外恢復的疲勞。 */
export const FATIGUE_REST_RECOVER = 45
/** 疲勞超過此值開始拖慢效率，到 100 時效率打折這麼多。 */
export const FATIGUE_SLOW_START = 50
export const FATIGUE_MAX_SLOW = 0.3
/** 過勞：打烊時疲勞 ≥ 此值，生病機率 = 基本 + 每超 1 點加成（上限）。 */
export const OVERWORK_FATIGUE = 80
export const SICK_P_BASE = 0.15
export const SICK_P_PER_POINT = 0.02
export const SICK_P_MAX = 0.6
/** 疲勞 ≥ 此值但未過勞時，仍有小機率生病。 */
export const TIRED_FATIGUE = 60
export const SICK_P_TIRED = 0.02
/** 生病要休息的天數（含最少、最多）。生病期間不能上班，期間薪水照付。 */
export const SICK_DAYS_MIN = 2
export const SICK_DAYS_MAX = 4
