// 美術圖路徑：圖放 public/art/<分類>/<id>.webp，路徑相容 Vite 的 base（GitHub Pages 為 /tea-shop/）。
// 與 React 無關、可測試。

/** 圖的網址；base 預設取 Vite 的 BASE_URL（結尾有斜線）。 */
export function artUrl(path: string, base: string = import.meta.env.BASE_URL): string {
  const b = base.endsWith('/') ? base : `${base}/`
  return `${b}art/${path}.webp`
}

/** 設備圖：一般設備 `equipment/<id>-<階>`，制服 `uniforms/<階>`（階 1 起算）。 */
export function equipmentArtPath(id: string, tier: number): string {
  return id === 'uniform' ? `uniforms/${tier}` : `equipment/${id}-${tier}`
}

/** 商店道具 id → 道具圖 id。美術畫了 8 件，與資料檔的道具不完全一一對應，沒有圖的道具維持無圖示。 */
export const ITEM_ART: Readonly<Record<string, string>> = {
  energy_drink: 'energy_drink',
  spa_ticket: 'massage_chair',
  herbal_tea: 'cold_medicine',
  care_kit: 'cold_medicine',
  sample_tray: 'staff_snack',
  recipe_notes: 'textbook',
  lucky_cat: 'lucky_cat',
}

/** 行銷 id → 圖（吉祥物、宣傳車、看板、傳單、試喝攤、集點卡）。 */
export const MARKETING_ART: ReadonlySet<string> = new Set(['mascot', 'truck', 'signboard', 'flyer', 'tasting_stall', 'stamp_card'])
