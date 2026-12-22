import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { artUrl } from '../art/paths'
import { PASSERBY_LINGER_SEC } from '../data/business'
import { GRACE_DAYS } from '../data/economy'
import { dailyFees, graceLeft, type Wallet } from '../game/finance'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { WEATHER_NAMES, type Weather } from '../data/weather'
import { nextDate, weekdayName, type GameDate } from '../game/calendar'
import { DISTRICTS } from '../data/districts'
import { DAY_TYPES } from '../data/school'
import { dayLabel, dayTypeOf, upcomingPeriod } from '../game/school'
import { FACTORY_DAYS } from '../data/factory'
import { factoryDayOf, factoryLabel, upcomingFactoryPeriod } from '../game/factory'
import { effectiveSpeed, formatClock, hourOf, isNight, stepsFor, type Speed } from '../game/clock'
import type { EventedMods, EventView } from '../game/events'
import { cupsOf, finishDay, recruit, rushNow, startDay, tick, type DayState, type Order, type Regular } from '../game/day'
import type { DistrictId } from '../data/districts'
import type { Drink, DrinkCategory } from '../game/drinks'
import { buildMenu } from '../game/order'
import { buildDayRecord, type DayRecord, type LevelProgress } from '../game/report'
import { rollWeather } from '../game/weather'
import type { HiredStaff } from '../game/interview'
import type { PostId } from '../data/staff'
import { Art, useArtOk } from './Art'
import DailyReport from './DailyReport'
import './StreetPage.css'

const WEATHER_ICON: Record<Weather, string> = { sunny: '☀️', cloudy: '☁️', rainy: '🌧️' }
const SEGMENT_NAME = new Map(CUSTOMER_SEGMENTS.map((s) => [s.id, s.name]))
const STAFF: { post: PostId; label: string; x: number; color: string }[] = [
  { post: 'order', label: '點單配料', x: 76, color: '#e9a23b' },
  { post: 'shake', label: '搖杯調味', x: 86, color: '#5aa0d6' },
  { post: 'pack', label: '封裝收銀', x: 95, color: '#7bbf6a' },
]
/** 買完離開的客人在街景停留（營業秒） */
const EXIT_SEC = 300
const REACTION_MS = 1800
const WALK_LANES = [26, 33, 40]
const QUEUE_Y = 64
const COUNTER_X = 64
const QUEUE_HEAD_X = 59
const MAX_QUEUE_SPAN = 56

const colorOf = (segmentId: string) => {
  let h = 0
  for (const ch of segmentId) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h} 55% 62%)`
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const queueX = (i: number, n: number) => QUEUE_HEAD_X - i * Math.min(4.2, MAX_QUEUE_SPAN / Math.max(1, n))

interface Reaction {
  key: number
  x: number
  y: number
  emoji: string
  born: number
}

/** 客人：有圖用圖（依客群 id），缺圖維持色塊圓點。 */
function Cust({ segmentId, className, left, top, title, onClick, children }: { segmentId: string; className: string; left: number; top: number; title: string; onClick: () => void; children?: ReactNode }) {
  const ok = useArtOk(`customers/${segmentId}`)
  return (
    <div className={`cust ${className}${ok ? ' art' : ''}`} style={ok ? { left: `${left}%`, top: `${top}%` } : { left: `${left}%`, top: `${top}%`, background: colorOf(segmentId) }} title={title} onClick={onClick}>
      {ok && <Art path={`customers/${segmentId}`} className="cust-img" />}
      {children}
    </div>
  )
}

/** 員工站位：有制服圖用制服圖（依制服階數），缺圖維持色塊。 */
function StaffSprite({ x, color, tier }: { x: number; color: string; tier: number }) {
  const path = `uniforms/${Math.min(5, Math.max(1, tier))}`
  const ok = useArtOk(path)
  return ok ? (
    <div className="sc-staff art" style={{ left: `${x}%`, top: '48%' }}>
      <Art path={path} className="sc-staffimg" />
    </div>
  ) : (
    <div className="sc-staff" style={{ left: `${x}%`, top: '48%', background: color }} />
  )
}

export type Phase = 'before' | 'open' | 'closed'

/** 日期、天氣與熟客：由 App 持有（存檔要用），營業頁只負責推進。 */
export interface World {
  date: { day: number; weekday: number }
  weather: Weather
  regulars: Regular[]
  nextRegularId: number
}

interface Props {
  /** 制服階數（員工站位的外觀） */
  uniformTier?: number
  /** 目前是否在營業畫面；其他頁面（調配、價目、配方冊、之後的商店）一律暫停 */
  active: boolean
  level: number
  month: number
  onMonthChange: (month: number) => void
  drinks: Drink[]
  fame: number
  reputation: number
  /** 日結算歷史（最後一筆為剛打烊的那天）與升級進度，打烊後顯示日結算用 */
  history: readonly DayRecord[]
  progress: LevelProgress
  /** 現金與欠款狀態（由 App 持有；打烊後 App 會入帳當日淨利） */
  wallet: Wallet
  /** 道具與設備帶來的營業加成（永久道具＋已使用的暫時道具＋設備階數），開店時套用 */
  modifiers: EventedMods
  /** 今天爆紅的飲料類別（流行風潮） */
  trend?: DrinkCategory
  /** 清潔度（顯示用）、今天的行銷與維護費（開店時扣） */
  cleanliness: number
  promoCost: number
  /** 開店時通知外層：消耗待生效的暫時道具、扣行銷與維護費 */
  onShopOpen: (promoCost: number) => void
  world: World
  /** 換日時抽事件；可能改天氣（颱風），回傳最後的天氣 */
  onNewDay: (date: GameDate, weather: Weather) => Weather
  /** 開店前的事件徵兆 */
  event: EventView | null
  onWorld: (patch: Partial<World>) => void
  /** 營業階段改變時通知外層（只有開店前才能存檔） */
  onPhase: (phase: Phase) => void
  /** 遊戲已結束（破產或期限到）；打烊後的按鈕改為「查看結果」 */
  ended: boolean
  onShowEnd: () => void
  /** 在職員工（算薪水用）、今天各崗位上班的人名（街景顯示）、開店前的提醒（缺人、過勞） */
  districtId: DistrictId
  staff: readonly HiredStaff[]
  crewNames: Record<PostId, string[]>
  staffWarnings: string[]
  /** 打烊時回報當天所有訂單與結算紀錄，讓外層寫進飲料評價與歷史 */
  onDayFinished: (orders: readonly Order[], record: Omit<DayRecord, 'dayIndex' | 'monthIndex'>) => void
}

export default function StreetPage({ districtId, uniformTier = 1, active, level, month, onMonthChange, drinks, fame, reputation, history, progress, wallet, modifiers, trend, cleanliness, promoCost, staff, crewNames, staffWarnings, onShopOpen, world, onWorld, onNewDay, event, onPhase, ended, onShowEnd, onDayFinished }: Props) {
  const [phase, setPhase] = useState<Phase>('before')
  const [userSpeed, setUserSpeed] = useState<Speed>('normal')
  const { date, weather, regulars, nextRegularId } = world
  const [selected, setSelected] = useState<number | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  const dayRef = useRef<DayState | null>(null)
  const carryRef = useRef(0)
  const reactionsRef = useRef<Reaction[]>([])
  const leaveSeenRef = useRef(0)
  const keyRef = useRef(1)
  /** 今天開店時扣的行銷與維護費（打烊算淨利用） */
  const promoPaidRef = useRef(0)
  const live = useRef({ active, phase, userSpeed, regulars, nextRegularId, date, weather, onDayFinished, onWorld, staff })
  live.current = { active, phase, userSpeed, regulars, nextRegularId, date, weather, onDayFinished, onWorld, staff }
  useEffect(() => onPhase(phase), [phase, onPhase])

  const addReaction = (x: number, y: number, emoji: string) => {
    reactionsRef.current.push({ key: keyRef.current++, x, y, emoji, born: performance.now() })
  }

  const closeDay = (s: DayState) => {
    live.current.phase = 'closed' // 避免下一幀在重繪前又結算一次
    const res = finishDay(s, Math.random)
    const L = live.current
    L.onWorld({ regulars: res.regulars, nextRegularId: res.nextRegularId })
    L.onDayFinished(s.orders, buildDayRecord(s, { month: s.config.month, day: L.date.day, weekday: L.date.weekday, weather: L.weather }, { ...dailyFees(districtId, L.staff), promo: promoPaidRef.current }))
    setPhase('closed')
  }

  // 主迴圈：requestAnimationFrame。只在營業中且位於本頁時前進時間。
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      const dt = (t - last) / 1000
      last = t
      const L = live.current
      const s = dayRef.current
      let dirty = false
      if (L.phase === 'open' && s) {
        const speed = effectiveSpeed(L.userSpeed, { active: L.active, month: s.config.month, hour: hourOf(Math.min(s.now, s.endSec - 1)) })
        const { steps, carry } = stepsFor(carryRef.current, dt, speed)
        carryRef.current = carry
        for (let i = 0; i < steps; i++) {
          tick(s, Math.random)
          if (s.now > s.endSec) {
            closeDay(s)
            break
          }
        }
        // 新的離開紀錄 → 表情
        while (leaveSeenRef.current < s.leaves.length) {
          const lv = s.leaves[leaveSeenRef.current++]
          if (lv.reason === 'abandon') {
            addReaction(queueX(lv.queueIndex, Math.max(s.queue.length + 1, 6)), QUEUE_Y - 8, '😠')
          } else addReaction(COUNTER_X - 3, QUEUE_Y - 8, '🤷')
        }
        dirty = steps > 0 || speed !== 'paused'
      }
      const now = performance.now()
      const before = reactionsRef.current.length
      reactionsRef.current = reactionsRef.current.filter((r) => now - r.born < REACTION_MS)
      if (dirty || before > 0 || reactionsRef.current.length > 0) redraw()
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const menu = buildMenu(drinks, level, month)

  const openShop = () => {
    const s = startDay(
      { districtId, month, day: date.day, weekday: date.weekday, weather, level, fame, reputation, drinks, regulars, nextRegularId, trend, ...modifiers },
      Math.random,
    )
    promoPaidRef.current = promoCost
    onShopOpen(promoCost)
    dayRef.current = s
    carryRef.current = 0
    leaveSeenRef.current = 0
    reactionsRef.current = []
    setSelected(null)
    setPhase('open')
  }

  const nextDay = () => {
    const d = nextDate({ month, day: date.day, weekday: date.weekday })
    if (d.month !== month) onMonthChange(d.month)
    const w = onNewDay(d, rollWeather(d.month, Math.random))
    onWorld({ date: { day: d.day, weekday: d.weekday }, weather: w })
    dayRef.current = null
    setSelected(null)
    setPhase('before')
  }

  const doRecruit = (id: number, x: number, y: number) => {
    const s = dayRef.current
    if (!s || !live.current.active) return
    const ok = recruit(s, id, Math.random)
    if (ok !== undefined) addReaction(x, y - 6, ok ? '😊' : '🙅')
    redraw()
  }

  // ---------- 繪製用的衍生資料 ----------
  const today = { month, day: date.day, weekday: date.weekday }
  const school = DISTRICTS[districtId].schoolCalendar ? { def: DAY_TYPES[dayTypeOf(today)], label: dayLabel(today), next: upcomingPeriod(today) } : null
  const factory = DISTRICTS[districtId].factoryCalendar ? { def: FACTORY_DAYS[factoryDayOf(today)], label: factoryLabel(today), next: upcomingFactoryPeriod(today) } : null
  const s = dayRef.current
  const nowF = s ? s.now + carryRef.current : 0
  const hour = s ? hourOf(Math.min(s.now, s.endSec - 1)) : 10
  const bgOk = useArtOk(`backgrounds/${districtId}`)
  const night = phase === 'open' && isNight(month, hour)
  const profitSoFar = s ? s.orders.reduce((a, o) => a + (o.price - o.cost) * (o.qty ?? 1), 0) : 0
  const cash = wallet.cash + (phase === 'open' ? profitSoFar : 0)
  const fees = dailyFees(districtId, staff)
  const left = graceLeft(wallet)
  const canAffordPromo = promoCost <= 0 || wallet.cash >= promoCost
  const orderOf = (customerId: number) => s?.orders.find((o) => o.customerId === customerId)
  const sel = selected !== null ? { order: orderOf(selected), leave: s?.leaves.find((l) => l.customerId === selected) } : null
  const exits = s ? s.orders.filter((o) => nowF - (o.at + s.serviceSec) >= 0 && nowF - (o.at + s.serviceSec) < EXIT_SEC) : []

  const speedBtn = (sp: Speed, label: string) => (
    <button className={userSpeed === sp ? 'on' : ''} onClick={() => setUserSpeed(sp)}>
      {label}
    </button>
  )

  return (
    <div className="street-page">
      <div className="st-bar">
        <span>
          <b>{month} 月 {date.day} 日</b>（星期{weekdayName(date.weekday)}）
        </span>
        <span>
          🕙 <b>{phase === 'open' && s ? formatClock(Math.min(s.now, s.endSec)) : phase === 'closed' ? '22:00' : '10:00'}</b>
        </span>
        <span>
          {WEATHER_ICON[weather]} {WEATHER_NAMES[weather]}
        </span>
        <span>💰 <b>${Math.round(cash)}</b></span>
        <span>口碑 <b>{reputation}</b></span>
        <span>知名度 <b>{fame}</b></span>
        <span>清潔度 <b>{Math.round(cleanliness)}</b></span>
        {school && <span className="st-daytype">{school.label}</span>}
        {factory && <span className="st-daytype">{factory.label}</span>}
        <span className="dim">LV{level}</span>
        {night && <span className="st-night">🌙 夜晚</span>}
        <span className="st-speed">
          {!active ? <span className="note">已暫停（不在營業畫面）</span> : night && userSpeed !== 'paused' ? <span className="note">夜晚自動快速，天亮恢復</span> : null}
          {speedBtn('paused', '⏸ 暫停')}
          {speedBtn('normal', '▶ 一般')}
          {speedBtn('fast', '⏩ 快速')}
        </span>
      </div>

      <div className="st-main">
        <div className={`scene${night ? ' night' : ''}${bgOk ? ' art' : ''}`} style={bgOk ? { backgroundImage: `url(${artUrl(`backgrounds/${districtId}`)})` } : undefined}>
          <div className="sc-ground" />
          <div className="sc-walk" />
          <div className="sc-road" />
          <div className="sc-roof"><span>本店</span></div>
          <div className="sc-shop" />
          <Art path={`shops/${Math.min(5, Math.max(1, level))}`} className="sc-shopimg" />
          <div className="sc-counter" />
          {STAFF.map((st) => (
            <div key={st.label}>
              <StaffSprite x={st.x} color={st.color} tier={uniformTier} />
              <div className="sc-label sc-tag" style={{ left: `${st.x}%`, top: '62%', transform: 'translateX(-50%)' }}>
                {st.label}
                <br />
                {crewNames[st.post].length > 0 ? crewNames[st.post].join('、') : '（缺人）'}
              </div>
            </div>
          ))}
          {/* 文教區街景佔位：背景圖缺圖時畫一個校門色塊 */}
          {school && !bgOk && <div className="sc-gate"><span>校門（佔位）</span></div>}
          {school && s && phase === 'open' && rushNow(s, hour) && <div className="sc-rush">🔔 放學了！</div>}
          {/* 工業區街景佔位：缺背景圖時畫廠房與煙囪色塊 */}
          {factory && !bgOk && <div className="sc-plant"><i /><i /><span>廠房（佔位）</span></div>}
          {factory && s && phase === 'open' && rushNow(s, hour) && <div className="sc-rush">⏰ {rushNow(s, hour)!.name}！</div>}
          <div className="sc-tag" style={{ left: '2%', top: '20%' }}>人行道（點路人招攬）</div>

          {s && phase === 'open' && (
            <>
              {s.passersby.map((p) => {
                const c = p.customer
                const x = 2 + clamp01((nowF - c.arrivedAt) / PASSERBY_LINGER_SEC) * 62
                const y = WALK_LANES[c.id % WALK_LANES.length]
                return (
                  <Cust key={c.id} segmentId={c.segmentId} className="passer" left={x} top={y} title={`${c.name}：點擊招攬`} onClick={() => doRecruit(c.id, x, y)} />
                )
              })}
              {s.queue.slice(0, 16).map((c, i) => {
                const wait = clamp01((nowF - c.arrivedAt) / c.patience)
                return (
                  <Cust
                    key={c.id}
                    segmentId={c.segmentId}
                    className={`q${selected === c.id ? ' sel' : ''}`}
                    left={queueX(i, s.queue.length)}
                    top={QUEUE_Y}
                    title={`${c.name}${c.source === 'regular' ? '（熟客）' : ''}｜耐心 ${Math.round((1 - wait) * 100)}%`}
                    onClick={() => setSelected(c.id)}
                  >
                    <span className="face">{wait < 0.5 ? '🙂' : wait < 0.8 ? '😐' : '😟'}</span>
                  </Cust>
                )
              })}
              {s.queue.length > 16 && (
                <div className="sc-more" style={{ left: `${queueX(15, s.queue.length) - 4}%`, top: `${QUEUE_Y + 8}%` }}>
                  +{s.queue.length - 16}
                </div>
              )}
              {s.serving && (
                <>
                  <Cust
                    segmentId={s.serving.customer.segmentId}
                    className={`q${selected === s.serving.customer.id ? ' sel' : ''}`}
                    left={COUNTER_X}
                    top={QUEUE_Y}
                    title={`${s.serving.customer.name}（點擊看評分）`}
                    onClick={() => setSelected(s.serving!.customer.id)}
                  >
                    <span className="face">{s.serving.bought ? '😀' : '🤔'}</span>
                    {(orderOf(s.serving.customer.id)?.qty ?? 1) > 1 && <span className="sc-qty">×{orderOf(s.serving.customer.id)!.qty}</span>}
                  </Cust>
                  <div className="serving-bar" style={{ left: `${COUNTER_X}%`, top: `${QUEUE_Y}%` }}>
                    <i style={{ width: `${clamp01((nowF - s.serving.startedAt) / (s.serving.until - s.serving.startedAt)) * 100}%` }} />
                  </div>
                </>
              )}
              {exits.map((o) => {
                const p = clamp01((nowF - (o.at + s.serviceSec)) / EXIT_SEC)
                return (
                  <Cust
                    key={o.customerId}
                    segmentId={o.segmentId}
                    className={`exit${selected === o.customerId ? ' sel' : ''}`}
                    left={COUNTER_X - 4 - p * 28}
                    top={QUEUE_Y + 14 + (o.customerId % 3) * 3}
                    title={`${o.name} ${o.overall} 分（點擊看評語）`}
                    onClick={() => setSelected(o.customerId)}
                  >
                    <span className="face">{o.overall >= 7 ? '😋' : o.overall >= 5 ? '🙂' : '😒'}</span>
                    <span className="cup" />
                    {o.qty && <span className="sc-qty">×{o.qty}</span>}
                  </Cust>
                )
              })}
            </>
          )}
          {reactionsRef.current.map((r) => (
            <div key={r.key} className="react" style={{ left: `${r.x}%`, top: `${r.y}%` }}>{r.emoji}</div>
          ))}
        </div>

        <div className="st-side">
          <div className="st-panel">
            <h3>今日</h3>
            {s ? (
              <div>
                杯數 {cupsOf(s.orders)}｜排隊 {s.queue.length}｜離開 {s.stats.abandoned + s.stats.noBuy}
                <br />
                招攬 {s.stats.recruitSucceeded}/{s.stats.recruitTried}｜今日毛利 ${Math.round(profitSoFar)}
              </div>
            ) : (
              <div className="dim">尚未開店</div>
            )}
          </div>
          <div className="st-panel">
            <h3>最近訂單（點擊看評語）</h3>
            {s && s.orders.length > 0 ? (
              <ul className="st-recent">
                {s.orders.slice(-6).reverse().map((o) => (
                  <li key={o.customerId}>
                    <button onClick={() => setSelected(o.customerId)}>
                      <span className="dot" style={{ background: colorOf(o.segmentId) }} />
                      {o.name}・{o.drinkName}{o.qty ? ` ×${o.qty}` : ''}・{o.overall}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="dim">還沒有訂單</div>
            )}
          </div>
          {sel && selected !== null && (
            <div className="st-detail">
              <h3>
                {sel.order ? `${sel.order.name}${sel.order.isRegular ? '（熟客）' : ''}` : sel.leave ? SEGMENT_NAME.get(sel.leave.segmentId) : '客人'}
              </h3>
              {sel.order ? (
                <>
                  <div>點了「{sel.order.drinkName}」${sel.order.price}{sel.order.qty ? ` × ${sel.order.qty} 杯（幫整組買）` : ''}</div>
                  <div className="scores">
                    <div><b>{sel.order.taste}</b>口味</div>
                    <div><b>{sel.order.pairing}</b>搭配</div>
                    <div><b>{sel.order.temp}</b>溫度</div>
                    <div><b>{sel.order.priceScore}</b>價格</div>
                  </div>
                  <div>總評 <b>{sel.order.overall}</b></div>
                  <div className="comment">「{sel.order.comment}」</div>
                </>
              ) : sel.leave ? (
                <div>{sel.leave.reason === 'abandon' ? '排太久，生氣地走了。' : '看完菜單，什麼都沒買。'}</div>
              ) : (
                <div className="dim">這位客人還沒點單。</div>
              )}
              <button onClick={() => setSelected(null)}>關閉</button>
            </div>
          )}
          <div className="st-tip">
            路人（有橘框）可點擊招攬；排隊、櫃檯與提著飲料離開的客人，點擊可看這筆評分與評語。營業中在其他頁調整價目，隔天開店才生效。
          </div>
        </div>
      </div>

      {phase === 'before' && (
        <div className="st-panel st-overlay">
          <h3>準備開店</h3>
          <div>
            今日預報：{WEATHER_ICON[weather]} {WEATHER_NAMES[weather]}｜目前可賣 {menu.length} 杯
            {menu.length === 0 && <span className="st-warn">（請先到「調配」存入飲料，並在「價目表」上架）</span>}
          </div>
          {school && (
            <div className="st-school">
              <b>{school.label}</b>：{school.def.hint}
              {school.next && <div className="dim">{school.next.days} 天後進入{school.next.name}。</div>}
              <div className="dim">學生零用錢有限，定價太高價格分會掉得很快。</div>
            </div>
          )}
          {factory && (
            <div className="st-school">
              <b>{factory.label}</b>：{factory.def.hint}
              {factory.next && <div className="dim">{factory.next.days} 天後進入{factory.next.name}。</div>}
              <div className="dim">定價公道、夠好喝（總評 6 以上）才有人幫整組買；口碑越高單越大。廠區悶熱，體感比外面高。</div>
            </div>
          )}
          {event && (
            <div className={`st-event ${event.kind}`}>
              <b>
                {event.icon} {event.status === 'ongoing' ? '事件進行中' : '徵兆'}：{event.name}
              </b>
              <div>{event.text}</div>
              {event.guards.length > 0 && (
                <div className="dim">
                  可以擋住或減輕的維護（到「行銷維護」頁選）：
                  {event.guards.map((g) => `${g.name}${g.on ? ' ✓' : ''}`).join('、')}
                  {event.status === 'incoming' && event.chance < 1 && `　→ 目前設定下，事件發生的機率約 ${Math.round(event.chance * 100)}%`}
                </div>
              )}
            </div>
          )}
          {staffWarnings.map((w) => (
            <div key={w} className="st-warn">
              ⚠ {w}（到「員工」頁調整）
            </div>
          ))}
          <p>
            <button className="st-primary" disabled={menu.length === 0 || !canAffordPromo} onClick={openShop}>開店</button>
          </p>
          <div className="dim">
            行銷與維護費 ${promoCost}（開店時扣）；到「行銷維護」頁調整。
            {!canAffordPromo && <span className="st-warn">　現金不足以支付，請減少項目。</span>}
          </div>
          <div className="dim">
            每日打烊結算：原料成本、薪水 ${fees.salary}、租金 ${fees.rent}（固定支出 ${fees.salary + fees.rent}）。
            現金結算後為負，連續 {GRACE_DAYS} 天即破產。
          </div>
          {wallet.debtDays > 0 && (
            <div className="st-warn">
              ⚠ 現金為負（${Math.round(wallet.cash)}），已連續 {wallet.debtDays} 天；再 {left} 次結算仍為負就破產。
            </div>
          )}
        </div>
      )}
      {phase === 'closed' && s && (
        <div className="st-panel st-overlay">
          {history.length > 0 && (
            <DailyReport record={history[history.length - 1]} progress={progress} level={level} leftAtClose={s.stats.leftAtClose} wallet={wallet} />
          )}
          <p>
            {ended ? (
              <button className="st-primary" onClick={onShowEnd}>查看結果</button>
            ) : (
              <button className="st-primary" onClick={nextDay}>進入隔天</button>
            )}
          </p>
        </div>
      )}
    </div>
  )
}
