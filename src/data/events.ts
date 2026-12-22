// 隨機事件的資料（數值皆為草案，可調整）。純資料，不含邏輯；日後新增事件只要在 EVENTS 加一筆。
import type { DistrictId } from './districts'
import type { Weather } from './weather'
import type { DayType } from './school'
import type { FactoryDayType } from './factory'

/** 前幾天（開局算起、history.length < 此值）不會出現重大事件 */
export const EVENT_QUIET_DAYS = 7
/** 金額類效果（罰款、損失、獎金）依店鋪等級放大：LV1 為 1 倍，跟著營收一起成長 */
export const EVENT_CASH_SCALE: Readonly<Record<number, number>> = { 1: 1, 2: 1.6, 3: 2.5, 4: 4, 5: 6 }
/** 保險：保險生效時，有「可投保」標記的事件，現金損失乘上這個倍率 */
export const INSURANCE_LOSS_MULT = 0.5

export interface EventEffect {
  // ---- 持續整段事件期間（每天套用到當天營業） ----
  /** 人流倍率 */
  traffic?: number
  /** 氣溫修正（°C） */
  tempShift?: number
  /** 客人耐心倍率 */
  patience?: number
  /** 口味分加成（可為負） */
  taste?: number
  /** 出杯秒數倍率（>1 變慢） */
  service?: number
  /** 漏杯機率增加 */
  leak?: number
  /** 路人排隊意願、招攬成功率增加 */
  join?: number
  recruit?: number
  /** 原料成本倍率 */
  cost?: number
  /** 揪團機率倍率（工業區） */
  bulk?: number
  /** 客群出現權重倍率 */
  segment?: Readonly<Record<string, number>>
  /** 天氣強制改成這個（颱風） */
  weather?: Weather
  // ---- 一次性（只在事件第一天開店時發生） ----
  /** 現金增減（LV1 的金額，依等級放大；負數為損失） */
  cash?: number
  /** 口碑、知名度增減（知名度依等級放大）、清潔度增減 */
  rep?: number
  fame?: number
  clean?: number
  /** 員工事件：挖角（一位應徵來的員工離職）、臨時請假（一位當天可上班的人缺席） */
  staff?: 'poach' | 'leave'
}

/** 維護項目對事件的作用：chance 為「事件真的發生」的機率倍率、effect 為傷害倍率（0.4 = 只剩四成） */
export interface EventGuard {
  maintenance: string
  chance?: number
  effect?: number
}

export interface EventCondition {
  months?: readonly number[]
  weather?: readonly Weather[]
  districts?: readonly DistrictId[]
  minLevel?: number
  minReputation?: number
  /** 需要至少 1 位應徵來的員工 */
  needsHired?: boolean
  /** 只在這些日型發生（文教區校曆、工業區廠區行事曆） */
  dayTypes?: readonly (DayType | FactoryDayType)[]
}

export type EventKind = 'bad' | 'good' | 'neutral'

export interface EventDef {
  id: string
  name: string
  icon: string
  kind: EventKind
  /** 重大事件：開局前 EVENT_QUIET_DAYS 天不會發生 */
  major?: boolean
  /** 每天（條件符合時）發生的機率 */
  chance: number
  /** 發生後至少隔幾天才會再發生 */
  cooldown: number
  /** 持續天數 [最少, 最多] */
  days: readonly [number, number]
  condition?: EventCondition
  /** 開店前的徵兆文字；沒有 = 事發突然，開店後才知道 */
  omen?: string
  /** 事件說明（發生時顯示） */
  text: string
  effect: EventEffect
  /** 有清潔度檢查的事件：清潔度達標時改用 passEffect（通常是好處），沒達標用 effect */
  check?: { clean: number; pass: EventEffect; passText: string }
  /** 可以擋下（或減輕）這個事件的維護項目 */
  guards?: readonly EventGuard[]
  /** 保險可以減輕現金損失 */
  insurable?: boolean
  /** 客訴類（日後「零客訴月」成就用） */
  complaint?: boolean
}

export const EVENTS: readonly EventDef[] = [
  {
    id: 'water_outage', name: '停水', icon: '🚰', kind: 'bad', chance: 0.012, cooldown: 25, days: [1, 1],
    omen: '里長廣播：明天社區停水，泡茶與洗杯都會受影響。有濾水設備可以先儲水備用。',
    text: '社區停水，茶味變差、環境也不好維持。',
    effect: { taste: -1, clean: -8, traffic: 0.9 },
    guards: [{ maintenance: 'water', effect: 0.4 }],
  },
  {
    id: 'power_outage', name: '停電', icon: '🔌', kind: 'bad', major: true, chance: 0.01, cooldown: 30, days: [1, 1],
    omen: '電力公司公告：明天區域性停電。冰塊會融化，機器也動不了。',
    text: '區域性停電：機器停擺靠人工搖、冰塊融化，客人看不到店內。',
    effect: { traffic: 0.7, service: 1.4, taste: -0.5, cash: -120 },
    insurable: true,
  },
  {
    id: 'price_hike', name: '原料漲價', icon: '📈', kind: 'bad', chance: 0.015, cooldown: 40, days: [5, 7],
    omen: '批發商通知：從明天起原料調漲一陣子，每杯成本會變高，定價可以先檢查。',
    text: '原料漲價，這幾天每杯成本 ×1.3。',
    effect: { cost: 1.3 },
  },
  {
    id: 'cold_snap', name: '寒流', icon: '🥶', kind: 'neutral', chance: 0.03, cooldown: 15, days: [2, 3],
    condition: { months: [11, 12, 1, 2, 3] },
    omen: '氣象署發布寒流特報：氣溫驟降，熱飲會更好賣、冰飲會乏人問津，路上人也變少。',
    text: '寒流來襲，體感再降 6 度，人流減少。',
    effect: { tempShift: -6, traffic: 0.85 },
  },
  {
    id: 'heat_wave', name: '熱浪', icon: '🥵', kind: 'neutral', chance: 0.03, cooldown: 15, days: [3, 3],
    condition: { months: [6, 7, 8, 9] },
    omen: '氣象署發布高溫特報：未來幾天酷熱，冰飲熱賣、熱飲沒人點。',
    text: '熱浪來襲，體感再升 6 度。',
    effect: { tempShift: 6, traffic: 0.95 },
  },
  {
    id: 'typhoon', name: '颱風', icon: '🌀', kind: 'bad', major: true, chance: 0.03, cooldown: 30, days: [1, 2],
    condition: { months: [7, 8, 9, 10] },
    omen: '颱風警報：明天風雨很大，路上幾乎沒人，招牌也可能被吹壞。',
    text: '颱風天，大雨強風，路上沒什麼人，招牌被吹壞要修。',
    effect: { weather: 'rainy', traffic: 0.25, cash: -200 },
    insurable: true,
  },
  {
    id: 'inspection', name: '衛生稽查', icon: '🧑‍⚕️', kind: 'bad', major: true, chance: 0.02, cooldown: 30, days: [1, 1],
    omen: '里長說：衛生局這兩天會來稽查。清潔度夠高就沒事；不夠的話會被罰款，除蟲可以降低被罰的機率。',
    text: '衛生局來稽查，發現環境不合格，開罰。',
    effect: { cash: -300, rep: -3 },
    check: { clean: 60, pass: { rep: 2, fame: 3 }, passText: '衛生局來稽查，環境乾淨，還被誇獎了。' },
    guards: [{ maintenance: 'pest', chance: 0.35 }],
  },
  {
    id: 'fire', name: '火災', icon: '🔥', kind: 'bad', major: true, chance: 0.004, cooldown: 60, days: [1, 1],
    omen: '店裡插座發燙、聞到電線焦味，線路老舊可能起火。消防維護能大幅降低風險。',
    text: '店裡失火！雖然很快撲滅，仍有設備與裝潢受損、煙味讓客人卻步。',
    effect: { cash: -800, rep: -5, clean: -20, traffic: 0.6 },
    guards: [{ maintenance: 'fire', chance: 0.15 }],
    insurable: true,
  },
  {
    id: 'theft', name: '偷竊', icon: '🦹', kind: 'bad', major: true, chance: 0.012, cooldown: 30, days: [1, 1],
    omen: '有可疑的人在店門口徘徊。保全可以大幅降低被偷的機率。',
    text: '店裡遭小偷，錢櫃與備品少了一些。',
    effect: { cash: -250 },
    guards: [{ maintenance: 'security', chance: 0.2 }],
    insurable: true,
  },
  {
    id: 'breakdown', name: '設備故障', icon: '🔧', kind: 'bad', major: true, chance: 0.015, cooldown: 25, days: [1, 1],
    omen: '搖杯機運轉時發出怪聲，可能快壞了。設備保養可以降低故障機率。',
    text: '設備故障：出杯變慢、封膜不穩容易漏杯，還要付修理費。',
    effect: { service: 1.35, leak: 0.08, taste: -0.3, cash: -200 },
    guards: [{ maintenance: 'repair', chance: 0.25 }],
    insurable: true,
  },
  {
    id: 'construction', name: '施工擋路', icon: '🚧', kind: 'bad', chance: 0.015, cooldown: 40, days: [3, 4],
    omen: '市政府公告：店前道路明天起施工，路被擋住，路人會繞道。',
    text: '店門前道路施工，路人變少、灰塵也多。',
    effect: { traffic: 0.6, clean: -5 },
  },
  {
    id: 'influencer_visit', name: '網紅來訪', icon: '🤳', kind: 'good', chance: 0.015, cooldown: 30, days: [1, 1],
    text: '有網紅路過，拍了你的店還貼上社群，人潮湧入、美食部落客也跟著來。',
    effect: { traffic: 1.25, fame: 12, segment: { food_blogger: 2 } },
  },
  {
    id: 'tv_interview', name: '節目採訪', icon: '📺', kind: 'good', chance: 0.008, cooldown: 60, days: [1, 2],
    condition: { minLevel: 2, minReputation: 45 },
    text: '地方電視節目來採訪，店名上了電視，路人與專程客都變多。',
    effect: { traffic: 1.4, fame: 30, rep: 2 },
  },
  {
    id: 'rude_customer', name: '奧客客訴', icon: '😡', kind: 'bad', chance: 0.02, cooldown: 15, days: [1, 1],
    text: '有位客人無理取鬧，在網路上留下惡評，還要你賠償一杯。',
    effect: { cash: -60, rep: -1.5 },
    insurable: true,
    complaint: true,
  },
  {
    id: 'group_order', name: '公司團訂', icon: '🏢', kind: 'good', chance: 0.02, cooldown: 20, days: [1, 1],
    condition: { minLevel: 2 },
    omen: '附近公司來電：明天下午要訂一批飲料，會有一群上班族來取。',
    text: '公司團訂：上班族大量上門，還先付了訂金。',
    effect: { traffic: 1.35, segment: { office_worker: 2.5 }, cash: 100 },
  },
  {
    id: 'fair', name: '園遊會', icon: '🎪', kind: 'good', chance: 0.02, cooldown: 30, days: [1, 1],
    condition: { months: [3, 4, 5, 10, 11, 12] },
    omen: '活動中心公告：明天社區園遊會，人會很多，家庭客與小朋友特別多。',
    text: '社區園遊會，人潮擁擠，客人也比較沒耐心。',
    effect: { traffic: 1.5, patience: 0.9, segment: { kid: 1.5, housewife: 1.3 } },
  },
  {
    id: 'food_news', name: '食安新聞', icon: '📰', kind: 'bad', major: true, chance: 0.01, cooldown: 60, days: [3, 3],
    omen: '新聞報導別家飲料店用了過期原料，消費者變得很敏感。清潔度夠高的店反而受惠。',
    text: '食安新聞風暴，客人不敢亂喝外面的飲料，人流下降。',
    effect: { traffic: 0.75, rep: -2 },
    check: { clean: 70, pass: { traffic: 1.05, rep: 1 }, passText: '食安新聞風暴，但你的店很乾淨，反而有人專程來喝。' },
    guards: [{ maintenance: 'water', effect: 0.6 }, { maintenance: 'pest', effect: 0.6 }],
  },
  {
    id: 'rival_sale', name: '對手特價', icon: '🏷️', kind: 'bad', chance: 0.02, cooldown: 30, days: [3, 3],
    omen: '對面的飲料店貼出大特價海報，客人可能被吸走。',
    text: '對手大特價，路過的客人被分走一部分。',
    effect: { traffic: 0.8, join: -0.03 },
  },
  {
    id: 'poach', name: '員工被挖角', icon: '🎣', kind: 'bad', major: true, chance: 0.01, cooldown: 60, days: [1, 1],
    condition: { needsHired: true },
    text: '對手用更高的薪水挖走了你的一位員工。',
    effect: { staff: 'poach' },
  },
  {
    id: 'staff_leave', name: '員工臨時請假', icon: '🤒', kind: 'bad', chance: 0.03, cooldown: 10, days: [1, 1],
    text: '一位員工臨時請假，今天無法上班。',
    effect: { staff: 'leave' },
  },
  // ---- 文教區專屬 ----
  {
    id: 'school_opening', name: '開學日', icon: '🎒', kind: 'good', chance: 0.12, cooldown: 60, days: [2, 3],
    condition: { districts: ['school'], months: [2, 9], dayTypes: ['classday'] },
    omen: '校門口掛起開學布條：明天起學生全回來了，暑假(寒假)存的零用錢正熱。',
    text: '開學了！同學們一放學就相約喝一杯敘舊。',
    effect: { traffic: 1.35, patience: 0.95 },
  },
  {
    id: 'sports_day', name: '校慶運動會', icon: '🏃', kind: 'good', chance: 0.04, cooldown: 90, days: [1, 1],
    condition: { districts: ['school'], months: [4, 11, 12], dayTypes: ['classday', 'weekend'] },
    omen: '學校公告：明天校慶運動會，家長和校友都會來，清爽解渴的最搶手。',
    text: '校慶運動會，操場邊滿滿的人，跑完步的都來排隊。',
    effect: { traffic: 1.7, patience: 0.85, segment: { varsity_player: 2.5, kid: 1.5, pickup_dad: 1.8 } },
  },
  {
    id: 'field_trip', name: '校外教學', icon: '🚌', kind: 'bad', chance: 0.02, cooldown: 30, days: [1, 1],
    condition: { districts: ['school'], months: [3, 4, 5, 10, 11], dayTypes: ['classday'] },
    omen: '聽說明天好幾個年級要校外教學，放學人潮會少一大半，行銷費可以省著點。',
    text: '學生都去校外教學了，整條街空蕩蕩。',
    effect: { traffic: 0.5, segment: { high_schooler: 0.3, exam_student: 0.3, teacher: 0.3 } },
  },
  {
    id: 'health_week', name: '校園健康週', icon: '🥗', kind: 'neutral', chance: 0.015, cooldown: 90, days: [3, 3],
    condition: { districts: ['school'], dayTypes: ['classday'] },
    omen: '學校公告健康週：老師會勸導少喝含糖飲料。店裡夠乾淨的話，有機會被推薦為友善店家。',
    text: '健康週宣導少喝飲料，排隊的學生變少了。',
    effect: { traffic: 0.8, join: -0.04 },
    check: { clean: 65, pass: { traffic: 1.05, rep: 1, fame: 5, segment: { teacher: 2 } }, passText: '健康週到了，但你的店很乾淨，被老師列為友善店家。' },
  },
  {
    id: 'club_show', name: '社團成果發表', icon: '🎤', kind: 'good', chance: 0.02, cooldown: 30, days: [1, 1],
    condition: { districts: ['school'], months: [3, 5, 6, 10, 12], dayTypes: ['classday', 'weekend'] },
    omen: '社團海報貼到店門口了：明天成果發表，熱舞社和電競社會整群出動。',
    text: '社團成果發表結束，社員們成群結隊來慶功。',
    effect: { traffic: 1.3, segment: { dance_club: 2.5, esports_kid: 2.5 } },
  },
  // ---- 工業區專屬 ----
  {
    id: 'rush_order', name: '急單趕工', icon: '📦', kind: 'good', chance: 0.03, cooldown: 20, days: [2, 3],
    condition: { districts: ['industrial'], dayTypes: ['shift', 'overtime'] },
    omen: '聽說大廠接到急單，明天起連續趕工：代買會暴增，但每個人都在趕時間。',
    text: '急單趕工中，班長們整組整組地訂。',
    effect: { traffic: 1.2, patience: 0.85, bulk: 1.6 },
  },
  {
    id: 'payday', name: '發薪日', icon: '💵', kind: 'good', chance: 0.035, cooldown: 25, days: [1, 1],
    condition: { districts: ['industrial'], dayTypes: ['shift', 'overtime'] },
    omen: '明天廠區發薪水，請客的人會變多。',
    text: '發薪日！大家搶著請同事喝飲料。',
    effect: { traffic: 1.15, bulk: 1.8 },
  },
  {
    id: 'air_alert', name: '空污紅色警報', icon: '🌫️', kind: 'bad', chance: 0.03, cooldown: 15, days: [1, 2],
    condition: { districts: ['industrial'], months: [11, 12, 1, 2, 3] },
    omen: '環境部預報：明天空品紅色警示，大家會盡量待在廠房裡。',
    text: '空氣灰濛濛，沒什麼人想在外面排隊。',
    effect: { traffic: 0.75, join: -0.04, clean: -6 },
  },
  {
    id: 'line_stop', name: '產線停工', icon: '⛔', kind: 'bad', chance: 0.012, cooldown: 40, days: [1, 1],
    condition: { districts: ['industrial'], dayTypes: ['shift', 'overtime'] },
    text: '大廠產線臨時停工，整批人提早回家了。',
    effect: { traffic: 0.55, bulk: 0.3 },
  },
  {
    id: 'safety_week', name: '工安稽核週', icon: '🦺', kind: 'neutral', chance: 0.015, cooldown: 90, days: [3, 3],
    condition: { districts: ['industrial'], dayTypes: ['shift', 'overtime'] },
    omen: '廠區公告工安稽核：外食要登記。店裡夠乾淨的話，有機會列入合格訂購名單。',
    text: '工安稽核週，代買要登記，大家懶得揪團。',
    effect: { bulk: 0.4, patience: 0.9 },
    check: { clean: 65, pass: { bulk: 1.5, rep: 1, fame: 5 }, passText: '工安稽核週，你的店很乾淨，被列入合格訂購名單，訂單反而變多。' },
  },
]
