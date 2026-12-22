// 成就清單（草案，可調整）。純資料；條件的判定寫在 game/honors.ts。
// 新增成就：在 ACHIEVEMENTS 加一筆即可。

export type AchieveRule =
  | { type: 'contestWin'; contest: string }
  | { type: 'rankFirst'; count: number }
  | { type: 'rankStreak'; count: number }
  | { type: 'creative'; count: number }
  | { type: 'totalCups'; count: number }
  | { type: 'totalRevenue'; count: number }
  | { type: 'reputation'; value: number }
  | { type: 'fame'; value: number }
  | { type: 'recipes'; count: number | 'all' }
  | { type: 'staffMax'; count: number }
  | { type: 'zeroComplaint'; count: number }
  | { type: 'majorKinds'; count: number }
  | { type: 'majorKind'; id: string }
  | { type: 'bestShopWin' }
  | { type: 'districtMaster'; district: string }
  | { type: 'grandContest' }
  | { type: 'schoolStat'; key: 'rushBest' | 'examCups' | 'vacationRevenue' | 'coinBest'; count: number }
  | { type: 'factoryStat'; key: 'shiftBest' | 'bulkBest' | 'bigOrder' | 'overtimeCups'; count: number }

export interface AchievementDef {
  id: string
  group: string
  name: string
  icon: string
  /** 達成條件（成就頁顯示） */
  desc: string
  rule: AchieveRule
  /** 有值 = 目前還不能達成（鎖定），內容為鎖定原因 */
  locked?: string
}

export const ACHIEVEMENT_GROUPS = ['比賽', '月排行', '飲料', '營業', '名聲', '員工', '經營', '文教區', '工業區', '地區與大賽'] as const

const LOCKED_GRAND = '尚未開放：飲料大賽還沒推出'

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ---- 比賽 ----
  { id: 'win_service', group: '比賽', name: '服務之星', icon: '🛎️', desc: '拿下服務評選冠軍', rule: { type: 'contestWin', contest: 'service' } },
  { id: 'win_hygiene', group: '比賽', name: '潔淨典範', icon: '🧼', desc: '拿下衛生評鑑冠軍', rule: { type: 'contestWin', contest: 'hygiene' } },
  { id: 'win_summer_ice', group: '比賽', name: '冰飲王', icon: '🧊', desc: '拿下夏季冰飲賽冠軍', rule: { type: 'contestWin', contest: 'summer_ice' } },
  { id: 'win_creative', group: '比賽', name: '點子大王', icon: '💡', desc: '拿下創意飲料賽冠軍', rule: { type: 'contestWin', contest: 'creative' } },
  { id: 'win_winter_hot', group: '比賽', name: '暖冬使者', icon: '♨️', desc: '拿下冬季熱飲賽冠軍', rule: { type: 'contestWin', contest: 'winter_hot' } },
  { id: 'win_best_shop', group: '比賽', name: '年度名店', icon: '🏆', desc: '獲得年度最佳店鋪', rule: { type: 'bestShopWin' } },
  // ---- 月排行 ----
  { id: 'rank_first', group: '月排行', name: '月榜第一', icon: '🥇', desc: '月排行贏過對手店，拿下第一', rule: { type: 'rankFirst', count: 1 } },
  { id: 'rank_first_6', group: '月排行', name: '常勝軍', icon: '🎖️', desc: '累計 6 次月排行第一', rule: { type: 'rankFirst', count: 6 } },
  { id: 'rank_streak_3', group: '月排行', name: '三連霸', icon: '🔥', desc: '月排行連續 3 個月第一', rule: { type: 'rankStreak', count: 3 } },
  { id: 'rank_streak_6', group: '月排行', name: '六連霸', icon: '🔥', desc: '月排行連續 6 個月第一', rule: { type: 'rankStreak', count: 6 } },
  { id: 'rank_streak_12', group: '月排行', name: '一整年的王者', icon: '👑', desc: '月排行連續 12 個月第一', rule: { type: 'rankStreak', count: 12 } },
  // ---- 飲料 ----
  { id: 'creative_1', group: '飲料', name: '創意獎', icon: '💡', desc: '調出第一杯得到創意獎的飲料', rule: { type: 'creative', count: 1 } },
  { id: 'creative_3', group: '飲料', name: '靈感泉源', icon: '🌟', desc: '累計 3 杯飲料得到創意獎', rule: { type: 'creative', count: 3 } },
  { id: 'recipes_20', group: '飲料', name: '配方蒐集家', icon: '📒', desc: '配方冊發現 20 組經典配方', rule: { type: 'recipes', count: 20 } },
  { id: 'recipes_all', group: '飲料', name: '經典配方全收', icon: '📚', desc: '集滿全部經典配方', rule: { type: 'recipes', count: 'all' } },
  // ---- 營業 ----
  { id: 'cups_100', group: '營業', name: '百杯開張', icon: '🥤', desc: '累計賣出 100 杯', rule: { type: 'totalCups', count: 100 } },
  { id: 'cups_1000', group: '營業', name: '千杯不倒', icon: '🥤', desc: '累計賣出 1,000 杯', rule: { type: 'totalCups', count: 1000 } },
  { id: 'cups_5000', group: '營業', name: '五千杯達人', icon: '🥤', desc: '累計賣出 5,000 杯', rule: { type: 'totalCups', count: 5000 } },
  { id: 'cups_20000', group: '營業', name: '兩萬杯傳說', icon: '🥤', desc: '累計賣出 20,000 杯', rule: { type: 'totalCups', count: 20000 } },
  { id: 'revenue_10k', group: '營業', name: '第一桶金', icon: '💰', desc: '累計營業額 $10,000', rule: { type: 'totalRevenue', count: 10000 } },
  { id: 'revenue_100k', group: '營業', name: '十萬俱樂部', icon: '💰', desc: '累計營業額 $100,000', rule: { type: 'totalRevenue', count: 100000 } },
  { id: 'revenue_1m', group: '營業', name: '百萬小店', icon: '💰', desc: '累計營業額 $1,000,000', rule: { type: 'totalRevenue', count: 1000000 } },
  { id: 'revenue_5m', group: '營業', name: '五百萬帝國', icon: '💰', desc: '累計營業額 $5,000,000', rule: { type: 'totalRevenue', count: 5000000 } },
  // ---- 名聲 ----
  { id: 'rep_60', group: '名聲', name: '街坊好評', icon: '👍', desc: '口碑達到 60', rule: { type: 'reputation', value: 60 } },
  { id: 'rep_80', group: '名聲', name: '有口皆碑', icon: '👍', desc: '口碑達到 80', rule: { type: 'reputation', value: 80 } },
  { id: 'rep_95', group: '名聲', name: '無可挑剔', icon: '💯', desc: '口碑達到 95', rule: { type: 'reputation', value: 95 } },
  { id: 'fame_100', group: '名聲', name: '小有名氣', icon: '📣', desc: '知名度達到 100', rule: { type: 'fame', value: 100 } },
  { id: 'fame_300', group: '名聲', name: '遠近馳名', icon: '📣', desc: '知名度達到 300', rule: { type: 'fame', value: 300 } },
  { id: 'fame_700', group: '名聲', name: '全區皆知', icon: '📣', desc: '知名度達到 700', rule: { type: 'fame', value: 700 } },
  // ---- 員工 ----
  { id: 'staff_max_1', group: '員工', name: '練到滿級', icon: '⭐', desc: '任何一位員工熟練等級練到最高', rule: { type: 'staffMax', count: 1 } },
  { id: 'staff_max_3', group: '員工', name: '金牌班底', icon: '🌟', desc: '同時有 3 位員工熟練等級練到最高', rule: { type: 'staffMax', count: 3 } },
  // ---- 經營 ----
  { id: 'zero_complaint', group: '經營', name: '零客訴月', icon: '😊', desc: '整個月（至少營業 20 天、賣 100 杯）沒有任何客訴：沒有總評低於 3 分的杯子，也沒發生客訴事件', rule: { type: 'zeroComplaint', count: 1 } },
  { id: 'zero_complaint_3', group: '經營', name: '客人都說讚', icon: '😍', desc: '累計 3 個零客訴月', rule: { type: 'zeroComplaint', count: 3 } },
  { id: 'major_1', group: '經營', name: '撐過風浪', icon: '⛈️', desc: '撐過一次重大事件（停電、颱風、稽查、火災、偷竊、設備故障、食安新聞、被挖角）', rule: { type: 'majorKinds', count: 1 } },
  { id: 'major_5', group: '經營', name: '身經百戰', icon: '🛡️', desc: '撐過 5 種不同的重大事件', rule: { type: 'majorKinds', count: 5 } },
  { id: 'major_fire', group: '經營', name: '浴火重生', icon: '🔥', desc: '撐過火災', rule: { type: 'majorKind', id: 'fire' } },
  // ---- 文教區 ----
  { id: 'school_rush', group: '文教區', name: '放學鐘聲一響', icon: '🔔', desc: '文教區單日在放學時段（16:00–18:00）賣出 80 杯', rule: { type: 'schoolStat', key: 'rushBest', count: 80 } },
  { id: 'school_exam', group: '文教區', name: '考生補給站', icon: '📝', desc: '文教區考試週累計賣出 2,000 杯', rule: { type: 'schoolStat', key: 'examCups', count: 2000 } },
  { id: 'school_vacation', group: '文教區', name: '假期不打烊', icon: '🏖️', desc: '文教區寒暑假累計營業額 $200,000', rule: { type: 'schoolStat', key: 'vacationRevenue', count: 200000 } },
  { id: 'school_coin', group: '文教區', name: '銅板價王者', icon: '🪙', desc: '文教區單日賣出 150 杯以上，且平均每杯不超過 $45', rule: { type: 'schoolStat', key: 'coinBest', count: 150 } },
  // ---- 工業區 ----
  { id: 'ind_shift', group: '工業區', name: '交接班守門員', icon: '⏰', desc: '工業區單日在交接班時段賣出 300 杯', rule: { type: 'factoryStat', key: 'shiftBest', count: 300 } },
  { id: 'ind_bulk', group: '工業區', name: '整廠外送台', icon: '📦', desc: '工業區單日團購賣出 250 杯', rule: { type: 'factoryStat', key: 'bulkBest', count: 250 } },
  { id: 'ind_big', group: '工業區', name: '一單十一杯', icon: '🧾', desc: '工業區接到一張 11 杯的大單（口碑越高單越大）', rule: { type: 'factoryStat', key: 'bigOrder', count: 11 } },
  { id: 'ind_overtime', group: '工業區', name: '加班戰友', icon: '🔥', desc: '工業區趕工期累計賣出 8,000 杯', rule: { type: 'factoryStat', key: 'overtimeCups', count: 8000 } },
  // ---- 地區與大賽 ----
  { id: 'master_residential', group: '地區與大賽', name: '住宅區稱霸', icon: '🏘️', desc: '住宅區達到 LV5，並拿過至少一次月排行第一', rule: { type: 'districtMaster', district: 'residential' } },
  { id: 'master_school', group: '地區與大賽', name: '文教區稱霸', icon: '🏫', desc: '文教區達到 LV5，並拿過至少一次月排行第一', rule: { type: 'districtMaster', district: 'school' } },
  { id: 'master_business', group: '地區與大賽', name: '商業區稱霸', icon: '🏢', desc: '商業區達到 LV5，並拿過至少一次月排行第一', rule: { type: 'districtMaster', district: 'business' } },
  { id: 'master_industrial', group: '地區與大賽', name: '工業區稱霸', icon: '🏭', desc: '工業區達到 LV5，並拿過至少一次月排行第一', rule: { type: 'districtMaster', district: 'industrial' } },
  { id: 'grand_contest', group: '地區與大賽', name: '飲料大賽冠軍', icon: '🏅', desc: '四個地區都達到 LV5 後，在飲料大賽中獲勝', rule: { type: 'grandContest' }, locked: LOCKED_GRAND },
]
