// 金錢與商店的數值（皆為草案，可調整）。純資料，不含邏輯。
import type { DistrictId } from './districts'

// ---------- 每日固定支出 ----------

/** 每日租金（依地區） */
export const DAILY_RENT: Readonly<Record<DistrictId, number>> = { residential: 200, school: 220, business: 450, industrial: 160 }

/** 開局三個基本員工（資料在 data/staff.ts 的 STARTERS）；每日薪水由在職員工的日薪加總 */

// ---------- 破產 ----------

/** 寬限天數：每日結算後現金為負，連續這麼多天即破產。現金回到 0 以上就重算。 */
export const GRACE_DAYS = 3

// ---------- 素材商店 ----------

/** 每天上架素材的數量：下限～上限之間隨機（候選不足時全列） */
export const SHOP_GOODS_MIN = 5
export const SHOP_GOODS_MAX = 7
/** 道具每天出現的機率（沒指定 appearP 的道具用這個） */
export const SHOP_ITEM_APPEAR_P = 0.3

// ---------- 道具 ----------

/** 員工能力（員工系統做好後生效） */
export type StaffStat = 'dexterity' | 'strength' | 'intelligence' | 'charm' | 'eloquence' | 'affinity'

/**
 * 道具效果。每種效果是資料，不含邏輯；是否已接上由 READY_EFFECTS 決定。
 * 尚未接上的效果（員工、清潔度、評分相關）先保留介面，道具可買、可存背包，但暫時不能使用。
 */
export type ItemEffect =
  | { type: 'recruit'; amount: number } // 招攬成功率 +amount
  | { type: 'traffic'; mult: number } // 路人與專程客人流倍率
  | { type: 'join'; amount: number } // 路人自己排隊的機率 +amount
  | { type: 'stat'; stats: Partial<Record<StaffStat, number>> } // 全體員工能力暫時 +n（當天）
  | { type: 'fatigue'; amount: number; target: 'one' | 'all' } // 消除疲勞（0–100 的疲勞值）
  | { type: 'cure'; target: 'one' | 'all' } // 治好生病
  | { type: 'fatigueRate'; mult: number } // 疲勞累積速度倍率
  | { type: 'iceTemp'; amount: number } // 冰飲溫度分 +amount
  | { type: 'cleanliness'; amount: number } // 清潔度 +amount
  | { type: 'stability'; amount: number } // 飲料口味穩定度 +amount

/** 目前已經接上遊戲規則的效果；其餘的要等維護、設備系統完成。 */
export const READY_EFFECTS: ReadonlySet<ItemEffect['type']> = new Set(['recruit', 'traffic', 'join', 'stat', 'fatigue', 'cure', 'fatigueRate'])

/** 在背包立刻對員工生效的效果（不經「待生效」）：消除疲勞、治病。 */
export const STAFF_NOW_EFFECTS: ReadonlySet<ItemEffect['type']> = new Set(['fatigue', 'cure'])

export type ItemCategory = 'boost' | 'rest' | 'cure' | 'attract' | 'store' | 'permanent'

export const ITEM_CATEGORY_LABEL: Readonly<Record<ItemCategory, string>> = {
  boost: '暫時提升',
  rest: '消除疲勞',
  cure: '治病',
  attract: '招客',
  store: '店面',
  permanent: '永久',
}

export interface ShopItem {
  id: string
  name: string
  /** 所需店鋪等級 */
  level: number
  price: number
  /** temporary：在背包使用，下次開店生效並消耗；permanent：持有就永久生效，不用使用 */
  kind: 'temporary' | 'permanent'
  category: ItemCategory
  /** 效果說明（顯示用） */
  effect: string
  effects: readonly ItemEffect[]
  /** 每天出現機率；沒寫就用 SHOP_ITEM_APPEAR_P。永久道具比較罕見 */
  appearP?: number
  /** 持有上限（永久道具疊加的上限） */
  maxOwned?: number
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  // 消除疲勞
  { id: 'energy_drink', name: '提神飲', level: 1, price: 60, kind: 'temporary', category: 'rest', effect: '消除一位員工的疲勞', effects: [{ type: 'fatigue', amount: 100, target: 'one' }] },
  { id: 'spa_ticket', name: '泡腳券', level: 3, price: 320, kind: 'temporary', category: 'rest', effect: '全體員工疲勞減少 50', effects: [{ type: 'fatigue', amount: 50, target: 'all' }] },
  // 治病
  { id: 'herbal_tea', name: '青草茶', level: 1, price: 70, kind: 'temporary', category: 'cure', effect: '治好一位員工的小病（感冒、喉嚨痛）', effects: [{ type: 'cure', target: 'one' }] },
  { id: 'care_kit', name: '護理包', level: 3, price: 220, kind: 'temporary', category: 'cure', effect: '治好全體員工的病，並減少 20 疲勞', effects: [{ type: 'cure', target: 'all' }, { type: 'fatigue', amount: 20, target: 'all' }] },
  // 暫時提升能力
  { id: 'herbal_patch', name: '薄荷貼布', level: 1, price: 40, kind: 'temporary', category: 'boost', effect: '今天營業時，員工疲勞累積變慢（七成）', effects: [{ type: 'fatigueRate', mult: 0.7 }] },
  { id: 'focus_tea', name: '醒腦茶包', level: 2, price: 90, kind: 'temporary', category: 'boost', effect: '今天全體員工靈巧、智力 +2', effects: [{ type: 'stat', stats: { dexterity: 2, intelligence: 2 } }] },
  { id: 'charm_balm', name: '亮澤護唇膏', level: 2, price: 110, kind: 'temporary', category: 'boost', effect: '今天全體員工魅力、親和 +2', effects: [{ type: 'stat', stats: { charm: 2, affinity: 2 } }] },
  { id: 'ice_pack', name: '保冰袋', level: 2, price: 120, kind: 'temporary', category: 'boost', effect: '今天冰飲的溫度分提高', effects: [{ type: 'iceTemp', amount: 1.5 }] },
  // 招客
  { id: 'flyer_pack', name: '宣傳單加印', level: 1, price: 80, kind: 'temporary', category: 'attract', effect: '今天的招攬成功率 +5%', effects: [{ type: 'recruit', amount: 0.05 }] },
  { id: 'street_banner', name: '路口旗幟', level: 2, price: 130, kind: 'temporary', category: 'attract', effect: '今天路人與專程客人流 +10%', effects: [{ type: 'traffic', mult: 1.1 }] },
  { id: 'sample_tray', name: '試吃拼盤', level: 3, price: 200, kind: 'temporary', category: 'attract', effect: '今天的招攬成功率 +10%、路人自己排隊的機率 +3%', effects: [{ type: 'recruit', amount: 0.1 }, { type: 'join', amount: 0.03 }] },
  // 店面
  { id: 'clean_kit', name: '清潔組', level: 2, price: 100, kind: 'temporary', category: 'store', effect: '提高一次清潔度（+15）', effects: [{ type: 'cleanliness', amount: 15 }] },
  // 永久（價格高、罕見、有持有上限）
  { id: 'recipe_notes', name: '調味筆記', level: 2, price: 600, kind: 'permanent', category: 'permanent', effect: '永久小幅提高飲料口味穩定度', effects: [{ type: 'stability', amount: 0.3 }], appearP: 0.15, maxOwned: 3 },
  { id: 'lucky_cat', name: '招財貓', level: 3, price: 900, kind: 'permanent', category: 'permanent', effect: '永久提高路人排隊意願（每隻 +2%）', effects: [{ type: 'join', amount: 0.02 }], appearP: 0.12, maxOwned: 3 },
  { id: 'soft_apron', name: '舒適圍裙', level: 3, price: 700, kind: 'permanent', category: 'permanent', effect: '永久讓員工疲勞累積變慢（九成）', effects: [{ type: 'fatigueRate', mult: 0.9 }], appearP: 0.12, maxOwned: 1 },
  { id: 'silver_bell', name: '銀鈴門簾', level: 4, price: 2800, kind: 'permanent', category: 'permanent', effect: '永久提高招攬成功率（每個 +3%）', effects: [{ type: 'recruit', amount: 0.03 }], appearP: 0.08, maxOwned: 2 },
]

// ---------- 設備 ----------

export interface EquipmentDef {
  id: string
  name: string
  /** 各階（1 起算）的資料；第 1 階為開局擁有，price 為 0 */
  tiers: readonly { level: number; price: number }[]
  effect: string
}

/** 一般設備共 3 階：2 階需 LV2、3 階需 LV4。制服共 5 階，每個店鋪等級解鎖一階。 */
const threeTiers = (p2: number, p3: number) =>
  [{ level: 1, price: 0 }, { level: 2, price: p2 }, { level: 4, price: p3 }] as const

export const EQUIPMENT: readonly EquipmentDef[] = [
  { id: 'mixer', name: '調配槽', tiers: threeTiers(3000, 8000), effect: '飲料品質穩定度' },
  { id: 'shaker', name: '搖杯機', tiers: threeTiers(3500, 9000), effect: '出杯速度、口感' },
  { id: 'sealer', name: '封膜機', tiers: threeTiers(2500, 7000), effect: '封裝速度、減少漏杯負評' },
  { id: 'register', name: '收銀機', tiers: threeTiers(2500, 7000), effect: '結帳速度' },
  {
    id: 'uniform',
    name: '制服',
    tiers: [
      { level: 1, price: 0 },
      { level: 2, price: 1500 },
      { level: 3, price: 3000 },
      { level: 4, price: 6000 },
      { level: 5, price: 12000 },
    ],
    effect: '員工魅力、招客',
  },
]

// ---------- 付費市調 ----------

/** 每次市調費用；每次揭露該客群尚未揭露的幾項喜好 */
export const SURVEY_COST = 300
export const SURVEY_REVEAL_COUNT = 2
