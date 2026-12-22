// 開局與存檔的設定（皆為草案，可調整）。純資料，不含邏輯。

export const GAME_NAME = '巷口茶舖物語'

/** localStorage 的 key（本遊戲專屬前綴）；5 個存檔格都放在這一個 key 裡 */
export const SAVE_KEY = 'tea-shop:saves'
/** 存檔資料格式版本；格式改動時 +1，並在 save.ts 補遷移 */
export const SAVE_VERSION = 1
export const SAVE_SLOTS = 5

export const SHOP_NAME_MAX = 12
export const DEFAULT_SHOP_NAME = '小茶舖'

export type TermId = 'half' | 'year' | 'three' | 'infinite'

export interface TermOption {
  id: TermId
  label: string
  /** 經營期限（遊戲月數）；null = 無限，只看破產 */
  months: number | null
}

export const TERMS: readonly TermOption[] = [
  { id: 'half', label: '半年', months: 6 },
  { id: 'year', label: '一年', months: 12 },
  { id: 'three', label: '三年', months: 36 },
  { id: 'infinite', label: '無限', months: null },
]

export const DEFAULT_TERM: TermId = 'year'
