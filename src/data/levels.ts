// 店鋪等級的升級門檻（草案，可調整）。純資料，不含邏輯。

export interface LevelRequirement {
  /** 當月營業額 */
  monthRevenue: number
  fame: number
  reputation: number
  /** 清潔度；null = 不限 */
  cleanliness: number | null
}

/** 升到該等級所需（鍵為目標等級；LV1 為開局，沒有門檻）。 */
export const LEVEL_REQUIREMENTS: Readonly<Record<number, LevelRequirement>> = {
  2: { monthRevenue: 50000, fame: 100, reputation: 40, cleanliness: null },
  3: { monthRevenue: 120000, fame: 250, reputation: 55, cleanliness: 60 },
  4: { monthRevenue: 270000, fame: 450, reputation: 70, cleanliness: 75 },
  5: { monthRevenue: 400000, fame: 700, reputation: 80, cleanliness: 85 },
}

export const MAX_LEVEL = 5

/** 統計頁趨勢圖顯示最近幾天 */
export const TREND_DAYS = 30
