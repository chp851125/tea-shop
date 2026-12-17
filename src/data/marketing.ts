// 行銷與維護的數值（皆為草案，可調整）。純資料，不含邏輯。
import type { DistrictId } from './districts'

/** 同時最多幾項行銷 */
export const MAX_MARKETING = 2

// ---------- 清潔度 ----------

export const START_CLEANLINESS = 50
/** 每天打烊：清潔度 −（BASE + 進店客數 × PER_VISITOR）；選了「清潔」維護則 + CLEAN_GAIN */
export const CLEAN_BASE_DECAY = 3
export const CLEAN_PER_VISITOR = 0.12
export const CLEAN_GAIN = 14

// ---------- 副作用的「用太常」累積 ----------

/** 每天打烊：熱度 = 熱度 × HEAT_DECAY +（當天有用 ? 1 : 0）。連續天天用約收斂到 1 / (1 − HEAT_DECAY) */
export const HEAT_DECAY = 0.7

// ---------- 行銷 ----------

export interface MarketingDef {
  id: string
  name: string
  /** 每天開店時扣的費用 */
  cost: number
  /** 效果說明（畫面顯示） */
  effect: string
  /** 適合客群說明 */
  fit: string
  /** 副作用說明 */
  side: string
  /** 當天打烊的知名度成長（會乘上知名度越高越難成長的係數） */
  fame: number
  /** 路人自己排隊機率 +、招攬成功率 +、人流倍率 */
  join?: number
  recruit?: number
  traffic?: number
  /** 售價倍率（打折、半價）：實際售價 = 定價 × 倍率 */
  priceMult?: number
  /** 熟客上門機率倍率、熟客喝膩累積倍率 */
  regularMult?: number
  boredMult?: number
  /** 客人耐心倍率 */
  patienceMult?: number
  /** 客群出現權重倍率（只影響這一天誰會經過；沒列出為 1） */
  segmentBoost?: Readonly<Record<string, number>>
  /** 每天固定的清潔度變化 */
  cleanDelta?: number
  /**
   * 「用太常」的副作用：熱度到 heat 起漸強，再多 1 點熱度達滿。
   * repDelta：每天口碑變化（負）、priceBias：客人把原價看得更貴的比例（只在沒打折的日子）。
   * districts 有列時只在這些地區發作。
   */
  overuse?: { heat: number; repDelta?: number; priceBias?: number; districts?: readonly DistrictId[] }
}

const KIDS = { kid: 1.5, high_schooler: 1.3 } as const

export const MARKETING: readonly MarketingDef[] = [
  {
    id: 'flyer', name: '傳單', cost: 60, fame: 1,
    effect: '知名度 +1／日；招攬成功率 +5%',
    fit: '小朋友、高中生、主婦',
    side: '傳單會掉在路上，每天清潔度 −3',
    recruit: 0.05, segmentBoost: { kid: 1.2, high_schooler: 1.2, housewife: 1.2 }, cleanDelta: -3,
  },
  {
    id: 'stamp_card', name: '集點卡', cost: 40, fame: 0.5,
    effect: '熟客上門機率 ×1.25；路人排隊意願 +2%；知名度 +0.5／日',
    fit: '主婦、上班族、阿嬤等會常來的人',
    side: '客人為了集點常點同一杯，熟客的膩感累積 ×1.4',
    join: 0.02, regularMult: 1.25, boredMult: 1.4, segmentBoost: { housewife: 1.2, office_worker: 1.2, grandma: 1.2 },
  },
  {
    id: 'half_price', name: '第二杯半價', cost: 50, fame: 0.5,
    effect: '平均每杯便宜一成（售價 ×0.9）；路人排隊意願 +5%',
    fit: '家庭、學生、結伴的人',
    side: '用太常，客人覺得原價太貴（沒促銷的日子價格分下降，最多看貴 8%）',
    priceMult: 0.9, join: 0.05, segmentBoost: { kid: 1.2, high_schooler: 1.2, college_student: 1.2, housewife: 1.2 },
    overuse: { heat: 2, priceBias: 0.08 },
  },
  {
    id: 'discount', name: '打折', cost: 30, fame: 0.5,
    effect: '全品項售價 ×0.8；路人排隊意願 +4%、人流 ×1.1',
    fit: '預算低的學生、長輩',
    side: '用太常，客人不願付原價（沒打折的日子價格分下降，最多看貴 15%）',
    priceMult: 0.8, join: 0.04, traffic: 1.1, segmentBoost: { high_schooler: 1.3, college_student: 1.3, grandpa: 1.2, grandma: 1.2 },
    overuse: { heat: 1.5, priceBias: 0.15 },
  },
  {
    id: 'tasting_stall', name: '試喝攤', cost: 120, fame: 1.5,
    effect: '招攬成功率 +12%；知名度 +1.5／日',
    fit: '路過的人都適合，對新客最有效',
    side: '試喝杯與糖漿會弄髒門口，每天清潔度 −4',
    recruit: 0.12, cleanDelta: -4,
  },
  {
    id: 'mascot', name: '吉祥物', cost: 150, fame: 1.5,
    effect: '路人排隊意願 +4%、招攬成功率 +6%；知名度 +1.5／日',
    fit: '小朋友、高中生、新手爸爸',
    side: '偏孩子氣：上班族、工程師、長輩較少經過（人流權重 ×0.85）',
    join: 0.04, recruit: 0.06,
    segmentBoost: { ...KIDS, new_dad: 1.3, office_worker: 0.85, engineer: 0.85, grandpa: 0.85, grandma: 0.85 },
  },
  {
    id: 'signboard', name: '看板', cost: 90, fame: 2,
    effect: '知名度 +2／日；路人排隊意願 +2%',
    fit: '上班族、工程師、外送員',
    side: '只長知名度，當天客流沒有明顯增加',
    join: 0.02, segmentBoost: { office_worker: 1.2, engineer: 1.2, delivery_rider: 1.2 },
  },
  {
    id: 'online_ad', name: '網路廣告', cost: 250, fame: 4,
    effect: '知名度 +4／日；人流 ×1.1',
    fit: '大學生、上班族、美食部落客',
    side: '長輩不上網，阿公阿嬤較少經過（人流權重 ×0.8）',
    traffic: 1.1, segmentBoost: { college_student: 1.3, office_worker: 1.3, engineer: 1.3, food_blogger: 1.5, grandpa: 0.8, grandma: 0.8 },
  },
  {
    id: 'influencer', name: '網紅合作', cost: 600, fame: 10,
    effect: '知名度 +10／日；人流 ×1.25',
    fit: '年輕族群、美食部落客',
    side: '人潮暴增，客人耐心 ×0.85（排隊更容易氣走）',
    traffic: 1.25, patienceMult: 0.85, segmentBoost: { high_schooler: 1.3, college_student: 1.4, food_blogger: 2 },
  },
  {
    id: 'sponsor', name: '社區贊助', cost: 300, fame: 3,
    effect: '知名度 +3／日；路人排隊意願 +3%；客人耐心 ×1.1',
    fit: '主婦、長輩、住在附近的人',
    side: '效果平穩但費用不低，對上班族、學生幫助有限',
    join: 0.03, patienceMult: 1.1, segmentBoost: { housewife: 1.3, grandpa: 1.3, grandma: 1.3, house_husband: 1.3 },
  },
  {
    id: 'truck', name: '宣傳車', cost: 400, fame: 6,
    effect: '知名度 +6／日；人流 ×1.15',
    fit: '商業區、工業區的大馬路；人多的地方',
    side: '住宅區用太常，居民被噪音吵到：每天口碑 −2（最多）',
    traffic: 1.15,
    overuse: { heat: 1.5, repDelta: -2, districts: ['residential'] },
  },
]

// ---------- 維護 ----------

export interface MaintenanceDef {
  id: string
  name: string
  /** 每天開店時扣的費用 */
  cost: number
  effect: string
  /** 效果是否已接上遊戲規則；尚未接上的（要等隨機事件系統）暫時不能選，避免白花錢 */
  ready: boolean
  /** 清潔：每天清潔度 + */
  cleanGain?: number
  /** 濾水：口味分加成（茶味） */
  tasteBonus?: number
  /** 冷氣：客人耐心倍率 */
  patienceMult?: number
}

export const MAINTENANCE: readonly MaintenanceDef[] = [
  { id: 'cleaning', name: '清潔', cost: 40, effect: `每天清潔度 +${CLEAN_GAIN}（客人越多越髒；清潔度是升級條件之一）`, ready: true, cleanGain: CLEAN_GAIN },
  { id: 'fire', name: '消防', cost: 30, effect: '火災發生的機率降為 15%', ready: true },
  { id: 'security', name: '保全', cost: 40, effect: '偷竊發生的機率降為 20%', ready: true },
  { id: 'repair', name: '設備保養', cost: 50, effect: '設備故障發生的機率降為 25%', ready: true },
  { id: 'water', name: '濾水', cost: 40, effect: '茶味更好：口味分 +0.3；停水、食安新聞的傷害減輕', ready: true, tasteBonus: 0.3 },
  { id: 'pest', name: '除蟲', cost: 30, effect: '衛生稽查被罰的機率降為 35%；食安新聞的傷害減輕', ready: true },
  { id: 'aircon', name: '冷氣', cost: 60, effect: '排隊更舒服：客人耐心 ×1.15', ready: true, patienceMult: 1.15 },
  { id: 'insurance', name: '保險', cost: 70, effect: '火災、偷竊、故障、颱風、停電、客訴等事件的現金損失減半', ready: true },
]
