// 店鋪升級與設備效果的數值（皆為草案，可調整）。純資料，不含邏輯。

// ---------- 知名度、口碑的成長 ----------
// 行銷帶來的知名度在 data/marketing.ts；這裡只有營業本身帶來的部分。

/** 每賣出一杯，知名度 +此值 */
export const FAME_PER_CUP = 0.015
/** 知名度越接近此值，每杯帶來的成長越少（成長 × (1 − 知名度 / 此值)），避免越紅越爆炸 */
export const FAME_SOFT_CAP = 1100
/** 每天自然衰減的比例（只會衰減到開局值為止） */
export const FAME_DECAY_RATE = 0.008

/**
 * 口碑朝「目標口碑」靠近：目標 = 平均評價 × 10 − 流失率 × REP_LOSS_PENALTY（0–100）。
 * 每天移動的比例 = REP_RATE × min(1, 杯數 / REP_FULL_CUPS)，沒賣出的日子不變動。
 */
export const REP_RATE = 0.06
export const REP_FULL_CUPS = 30
export const REP_LOSS_PENALTY = 30

// ---------- 升級後的預告文字（員工系統完成前只有說明，尚無效果） ----------

/** 各等級解鎖的員工崗位；員工系統（開發順序 6）完成後生效 */
export const LEVEL_STAFF_UNLOCK: Readonly<Record<number, readonly string[]>> = {
  4: ['第 2 位搖杯員工的名額'],
  5: ['第 2 位點單員工的名額'],
}

// ---------- 設備效果 ----------

/** 出一杯的秒數拆成三段（開局三個崗位各 1 人時，合計等於 DEFAULT_SERVICE_SEC = 120 秒） */
export const SERVICE_STEPS = { order: 40, shake: 40, seal: 22, checkout: 18 } as const

/** 各設備每一階（第 1 階起）的效果；陣列長度 = 階數 */
export const EQUIPMENT_EFFECTS = {
  /** 調配槽：口味穩定度。每筆口味分的隨機浮動幅度（±分，經典配方不浮動） */
  mixer: { tasteNoise: [1.5, 0.9, 0.4] },
  /** 搖杯機：搖杯段的耗時倍率、口感（口味分加成） */
  shaker: { shakeMult: [1, 0.85, 0.7], tasteBonus: [0, 0.2, 0.4] },
  /** 封膜機：封裝段的耗時倍率、漏杯機率（漏杯的客人整筆評分扣 LEAK_PENALTY，並留下負評） */
  sealer: { sealMult: [1, 0.85, 0.7], leakChance: [0.06, 0.03, 0.01] },
  /** 收銀機：結帳段的耗時倍率 */
  register: { checkoutMult: [1, 0.8, 0.6] },
  /** 制服：員工魅力（員工系統完成前直接當全店魅力）、路人排隊意願加成 */
  uniform: { charm: [0, 1, 2, 3, 4], join: [0, 0.01, 0.02, 0.03, 0.04] },
} as const

/** 漏杯時整筆總評扣的分數 */
export const LEAK_PENALTY = 3
