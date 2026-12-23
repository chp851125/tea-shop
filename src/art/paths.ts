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

/** 圖檔名與道具 id 不同的道具 */
const ITEM_ART: Readonly<Record<string, string>> = { sample_tray: 'staff_snack', recipe_notes: 'textbook' }

/** 商店道具圖。 */
export const itemArtPath = (id: string): string => `items/${ITEM_ART[id] ?? id}`
