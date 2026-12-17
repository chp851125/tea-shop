// 金錢與商店的數值（皆為草案，可調整）。純資料，不含邏輯。
import type { DistrictId } from './districts'

// ---------- 每日固定支出 ----------

/** 每日租金（依地區；商業區日後會比較高） */
export const DAILY_RENT: Readonly<Record<DistrictId, number>> = { residential: 50 }

/** 開局三個崗位各 1 人，每人每日薪水；員工系統（開發順序 6）做好後改由員工資料決定 */
export const STARTER_STAFF_COUNT = 3
export const STARTER_WAGE = 20

// ---------- 破產 ----------

/** 寬限天數：每日結算後現金為負，連續這麼多天即破產。現金回到 0 以上就重算。 */
export const GRACE_DAYS = 3

// ---------- 素材商店 ----------

/** 每天上架素材的數量：下限～上限之間隨機（候選不足時全列） */
export const SHOP_GOODS_MIN = 5
export const SHOP_GOODS_MAX = 7
/** 每項道具每天出現的機率 */
export const SHOP_ITEM_APPEAR_P = 0.45

// ---------- 道具 ----------

export interface ShopItem {
  id: string
  name: string
  /** 所需店鋪等級 */
  level: number
  price: number
  /** temporary：用掉就沒了；permanent：買了永久生效（仍可重複購買疊加，上限由效果系統決定） */
  kind: 'temporary' | 'permanent'
  /** 效果說明（效果本身在員工、設備系統完成後接上，目前只記錄持有數量） */
  effect: string
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: 'energy_drink', name: '提神飲', level: 1, price: 60, kind: 'temporary', effect: '消除一位員工的疲勞' },
  { id: 'herbal_patch', name: '薄荷貼布', level: 1, price: 40, kind: 'temporary', effect: '今天營業時，員工疲勞累積變慢' },
  { id: 'flyer_pack', name: '宣傳單加印', level: 1, price: 80, kind: 'temporary', effect: '今天的招攬成功率小幅提高' },
  { id: 'ice_pack', name: '保冰袋', level: 2, price: 120, kind: 'temporary', effect: '今天冰飲的溫度分提高' },
  { id: 'clean_kit', name: '清潔組', level: 2, price: 100, kind: 'temporary', effect: '提高一次清潔度' },
  { id: 'recipe_notes', name: '調味筆記', level: 2, price: 600, kind: 'permanent', effect: '永久小幅提高飲料口味穩定度' },
  { id: 'lucky_cat', name: '招財貓', level: 3, price: 900, kind: 'permanent', effect: '永久小幅提高路人排隊意願' },
  { id: 'soft_apron', name: '舒適圍裙', level: 3, price: 700, kind: 'permanent', effect: '永久讓員工疲勞累積變慢' },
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
