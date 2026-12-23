import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { artUrl } from '../art/paths'
import { MAP_H, MAP_W, OCCLUDERS, PERSON_H, PERSON_SCALE, STAFF_SPOTS, type Point } from '../data/map'
import { along, gateToDoor, leavePath, queueSpot, strollSpot, strollToDoor, type Spot } from '../game/walk'
import { hurriers } from '../game/crowd'
import MapShop from './MapShop'
import Portrait from './Portrait'
import { PASSERBY_LINGER_SEC, RECRUIT_HESITATE, WALKAWAY_SEC, WALK_IN_SEC } from '../data/business'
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
import { cupsOf, finishDay, pitch, rushNow, startDay, tick, type Customer, type DayState, type Order, type Regular } from '../game/day'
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

const SEGMENT_NAME = new Map(CUSTOMER_SEGMENTS.map((s) => [s.id, s.name]))
const POST_LABEL: { post: PostId; label: string }[] = [
  { post: 'order', label: '點單' },
  { post: 'shake', label: '搖杯' },
  { post: 'pack', label: '收銀' },
]
/** 離開的客人從店裡走出畫面的時間（營業秒） */
const EXIT_SEC = 900
const MAX_QUEUE_SHOWN = 20
const REACTION_MS = 1800

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const pct = ([x, y]: Point) => ({ left: `${(x / MAP_W) * 100}%`, top: `${(y / MAP_H) * 100}%`, zIndex: Math.round(y) })
const personStyle = (segmentId = '') => ({ height: `${((PERSON_H * (PERSON_SCALE[segmentId] ?? 1)) / MAP_H) * 100}%` })

interface Reaction {
  key: number
  /** 誰說的：同一個人連點時，新的一句蓋掉舊的 */
  who?: number
  at: Point
  text: string
  good: boolean
  born: number
}

interface Actor {
  id: number
  segmentId: string
  at: Point
  /** 畫背影 */
  back: boolean
  flip: boolean
  cls: string
  title: string
  onClick: () => void
  extra?: ReactNode
}

/** 走路的人：往上走看到背影。正面圖與背影圖都朝左，往右走時翻面。 */
const facing = ({ at, left, up }: Spot) => ({ at, back: up, flip: up ? !left : left })
/** 排隊的人背對畫面、面向櫃檯 */
const inLine = (i: number) => ({ at: queueSpot(i), back: true, flip: true })

/** 地圖上的人：有圖用立繪，缺圖用色塊。同一位客人用同一個 key，從路人走進隊伍時會滑過去。 */
function Person({ a }: { a: Actor }) {
  const backPath = `customers-back/${a.segmentId}`
  const backOk = useArtOk(a.back ? backPath : undefined)
  return (
    <button type="button" className={`person ${a.cls}${a.flip ? ' flip' : ''}`} style={{ ...pct(a.at), ...personStyle(a.segmentId) }} title={a.title} aria-label={a.title} onClick={a.onClick}>
      <Art path={backOk ? backPath : `customers/${a.segmentId}`} className="person-img" fallback={<span className="person-block" />} />
      {a.extra}
    </button>
  )
}

const strollProgress = (c: Customer, now: number) => clamp01((now - c.arrivedAt) / PASSERBY_LINGER_SEC)

export type Phase = 'before' | 'open' | 'closed'

/** 日期、天氣與熟客：由 App 持有（存檔要用），營業頁只負責推進。 */
export interface World {
  date: { day: number; weekday: number }
  weather: Weather
  regulars: Regular[]
  nextRegularId: number
}

interface Props {
  shopName: string
  /** 上方工具列（由 App 提供） */
  toolbar: ReactNode
  /** 蓋在地圖上的通知與視窗 */
  children?: ReactNode
  /** 開店前菜單是空的時，跳去調配或價目表 */
  onGo: (page: 'mixing' | 'pricelist') => void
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

export default function StreetPage({ shopName, toolbar, children, onGo, districtId, uniformTier = 1, active, level, month, onMonthChange, drinks, fame, reputation, history, progress, wallet, modifiers, trend, cleanliness, promoCost, staff, crewNames, staffWarnings, onShopOpen, world, onWorld, onNewDay, event, onPhase, ended, onShowEnd, onDayFinished }: Props) {
  const [phase, setPhase] = useState<Phase>('before')
  const [userSpeed, setUserSpeed] = useState<Speed>('normal')
  const { date, weather, regulars, nextRegularId } = world
  const [selected, setSelected] = useState<number | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  const dayRef = useRef<DayState | null>(null)
  const carryRef = useRef(0)
  const reactionsRef = useRef<Reaction[]>([])
  const leaveSeenRef = useRef(0)
  /** 被招攬的路人從哪裡走過來（客人編號 → 到店門口的路線） */
  const walkFromRef = useRef(new Map<number, Point[]>())
  /** 拒絕招攬的路人：繼續走完原本的路 */
  const declinedRef = useRef<Customer[]>([])
  const keyRef = useRef(1)
  /** 今天開店時扣的行銷與維護費（打烊算淨利用） */
  const promoPaidRef = useRef(0)
  const live = useRef({ active, phase, userSpeed, regulars, nextRegularId, date, weather, onDayFinished, onWorld, staff })
  live.current = { active, phase, userSpeed, regulars, nextRegularId, date, weather, onDayFinished, onWorld, staff }
  useEffect(() => onPhase(phase), [phase, onPhase])

  const addReaction = (at: Point, text: string, good = false, who?: number) => {
    if (who !== undefined) reactionsRef.current = reactionsRef.current.filter((r) => r.who !== who)
    reactionsRef.current.push({ key: keyRef.current++, who, at, text, good, born: performance.now() })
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
          if (lv.reason === 'abandon') addReaction(queueSpot(Math.min(lv.queueIndex + 1, MAX_QUEUE_SHOWN - 1)), '等太久了！')
          else addReaction(queueSpot(0), '下次再說')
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
      { districtId, month, day: date.day, weekday: date.weekday, weather, level, fame, reputation, drinks, regulars, nextRegularId, trend, ...modifiers, walkInSec: WALK_IN_SEC },
      Math.random,
    )
    promoPaidRef.current = promoCost
    onShopOpen(promoCost)
    dayRef.current = s
    carryRef.current = 0
    leaveSeenRef.current = 0
    walkFromRef.current.clear()
    declinedRef.current = []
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

  const doPitch = (id: number, at: Point) => {
    const s = dayRef.current
    if (!s || !live.current.active) return
    const who = s.passersby.find((p) => p.customer.id === id)?.customer
    const coming = new Set(s.approaching.map((a) => a.customer.id))
    const res = pitch(s, id, Math.random)
    if (who && res === 'yes') {
      // 他（和他拉來的同學）從現在的位置走過來
      const path = strollToDoor(id, strollProgress(who, s.now + carryRef.current))
      for (const a of s.approaching) if (!coming.has(a.customer.id)) walkFromRef.current.set(a.customer.id, path)
    } else if (who && res === 'no') declinedRef.current.push(who)
    if (res === 'thinking') addReaction(at, RECRUIT_HESITATE[Math.floor(Math.random() * RECRUIT_HESITATE.length)], false, id)
    else if (res) addReaction(at, res === 'yes' ? '好啊！' : '不用了', res === 'yes', id)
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
  const gone = (from: number) => (nowF - from) / EXIT_SEC
  const isOut = (from: number) => gone(from) >= 0 && gone(from) < 1
  const exits = s ? s.orders.filter((o) => isOut(o.at + s.serviceSec)) : []
  const leavers = s ? s.leaves.map((l) => ({ ...l, from: l.at + (l.reason === 'noBuy' ? WALKAWAY_SEC : 0) })).filter((l) => isOut(l.from)) : []

  const speedBtn = (sp: Speed, label: string) => (
    <button className={userSpeed === sp ? 'on' : ''} onClick={() => setUserSpeed(sp)}>
      {label}
    </button>
  )

  // ---------- 地圖上的人 ----------
  const actors: Actor[] = []
  if (s && phase === 'open') {
    for (const h of hurriers(s, nowF)) {
      const f = facing(strollSpot(h.id, h.progress))
      actors.push({ id: h.id, segmentId: h.segmentId, ...f, cls: 'hurry', title: `${SEGMENT_NAME.get(h.segmentId)}：趕著走`, onClick: () => addReaction(f.at, '趕時間！', false, h.id) })
    }
    for (const p of s.passersby) {
      const c = p.customer
      const f = facing(strollSpot(c.id, strollProgress(c, nowF)))
      actors.push({
        id: c.id,
        segmentId: c.segmentId,
        ...f,
        cls: `passer${p.pitch ? ' asked' : ''}`,
        title: p.pitch ? `${c.name}：還在考慮，再多點幾下` : `${c.name}：連點招攬`,
        onClick: () => doPitch(c.id, f.at),
        // 每點一下換 key，讓他跳一下
        extra: p.pitch && <span key={p.pitch.clicks} className="thinking">…</span>,
      })
    }
    for (const c of declinedRef.current) {
      const p = strollProgress(c, nowF)
      if (p >= 1) continue
      actors.push({ id: c.id, segmentId: c.segmentId, ...facing(strollSpot(c.id, p)), cls: 'declined', title: `${c.name}：剛剛拒絕了`, onClick: () => {} })
    }
    const offset = s.serving ? 1 : 0
    // 正走過來的客人：沿人行道走到店門口，再走到隊伍尾端
    s.approaching.forEach((a, i) => {
      const c = a.customer
      const tail = queueSpot(Math.min(s.queue.length + offset + i, MAX_QUEUE_SHOWN - 1))
      const spot = along([...(walkFromRef.current.get(c.id) ?? gateToDoor(c.id)), tail], (nowF - a.startedAt) / (a.until - a.startedAt))
      actors.push({ id: c.id, segmentId: c.segmentId, ...facing(spot), cls: 'coming', title: `${c.name}${c.source === 'regular' ? '（熟客）' : ''}：正走過來`, onClick: () => setSelected(c.id) })
    })
    s.queue.slice(0, MAX_QUEUE_SHOWN - offset).forEach((c, i) => {
      const wait = clamp01((nowF - c.arrivedAt) / c.patience)
      actors.push({
        id: c.id,
        segmentId: c.segmentId,
        ...inLine(i + offset),
        cls: `q${selected === c.id ? ' sel' : ''}`,
        title: `${c.name}${c.source === 'regular' ? '（熟客）' : ''}｜耐心 ${Math.round((1 - wait) * 100)}%`,
        onClick: () => setSelected(c.id),
        extra: (
          <span className="patience">
            <i style={{ width: `${(1 - wait) * 100}%`, background: wait < 0.5 ? '#5cb85c' : wait < 0.8 ? '#f0ad4e' : '#d9534f' }} />
          </span>
        ),
      })
    })
    if (s.serving) {
      const c = s.serving.customer
      const qty = orderOf(c.id)?.qty ?? 1
      actors.push({
        id: c.id,
        segmentId: c.segmentId,
        ...inLine(0),
        cls: `q serving${selected === c.id ? ' sel' : ''}`,
        title: `${c.name}（點擊看評分）`,
        onClick: () => setSelected(c.id),
        extra: (
          <>
            <span className="patience serve">
              <i style={{ width: `${clamp01((nowF - s.serving.startedAt) / (s.serving.until - s.serving.startedAt)) * 100}%` }} />
            </span>
            {qty > 1 && <span className="qty">×{qty}</span>}
          </>
        ),
      })
    }
    for (const o of exits) {
      if (s.serving?.customer.id === o.customerId) continue
      const spot = along(leavePath(o.customerId, queueSpot(0)), gone(o.at + s.serviceSec))
      actors.push({
        id: o.customerId,
        segmentId: o.segmentId,
        ...facing(spot),
        cls: `exit${selected === o.customerId ? ' sel' : ''}`,
        title: `${o.name} ${o.overall} 分（點擊看評語）`,
        onClick: () => setSelected(o.customerId),
        extra: (
          <>
            <span className={`bubble${o.overall >= 7 ? ' good' : o.overall < 5 ? ' bad' : ''}`}>{o.overall >= 7 ? '好喝！' : o.overall >= 5 ? '還可以' : '嗯…'}</span>
            <span className="takeout" />
            {o.qty && <span className="qty">×{o.qty}</span>}
          </>
        ),
      })
    }
    for (const l of leavers) {
      if (s.serving?.customer.id === l.customerId) continue
      const from = queueSpot(l.reason === 'noBuy' ? 0 : Math.min(l.queueIndex + 1, MAX_QUEUE_SHOWN - 1))
      const spot = along(leavePath(l.customerId, from), gone(l.from))
      actors.push({
        id: l.customerId,
        segmentId: l.segmentId,
        ...facing(spot),
        cls: `exit${selected === l.customerId ? ' sel' : ''}`,
        title: `${l.name}：${l.reason === 'abandon' ? '等太久走了' : '沒買'}`,
        onClick: () => setSelected(l.customerId),
      })
    }
  }
  const serving = phase === 'open' ? s?.serving : undefined
  const servingOrder = serving ? orderOf(serving.customer.id) : undefined
  const shopTier = Math.min(5, Math.max(1, level))
  const staffPath = `uniforms/${Math.min(5, Math.max(1, uniformTier))}`

  return (
    <>
      <header className="hud">
        {toolbar}
        <div className="hud-status">
          <div className="hud-date">
            <b>{month} 月 {date.day} 日</b>
            <span>星期{weekdayName(date.weekday)}　<Art path={`weather/${weather}`} className="hud-weather" /> {WEATHER_NAMES[weather]}</span>
          </div>
          <div className="hud-clock">
            <b>{phase === 'open' && s ? formatClock(Math.min(s.now, s.endSec)) : phase === 'closed' ? '22:00' : '10:00'}</b>
            <span className="st-speed">
              {speedBtn('paused', '暫停')}
              {speedBtn('normal', '▶')}
              {speedBtn('fast', '▶▶')}
            </span>
          </div>
          <div className="hud-money">
            <b><Art path="ui/coin" className="hud-coin" />${Math.round(cash).toLocaleString('en-US')}</b>
            <span>口碑 {Math.round(reputation)}　知名度 {Math.round(fame)}　清潔 {Math.round(cleanliness)}　LV{level}</span>
          </div>
        </div>
      </header>

      <div className="stage">
        <div className="map-wrap">
          <div className={`map${night ? ' night' : ''}`} style={bgOk ? { backgroundImage: `url(${artUrl(`backgrounds/${districtId}`)})` } : undefined}>
            <MapShop tier={shopTier} name={shopName} />
            {bgOk && OCCLUDERS[districtId].map((o, i) => (
              <div key={`occ${i}`} className="map-front" style={{ zIndex: o.base, backgroundImage: `url(${artUrl(`backgrounds/${districtId}`)})`, clipPath: `polygon(${o.shape.map(([x, y]) => `${(x / MAP_W) * 100}% ${(y / MAP_H) * 100}%`).join(', ')})` }} />
            ))}
            {STAFF_SPOTS.map((spot, i) => (
              <div key={i} className="map-staff" style={{ ...pct(spot), ...personStyle() }} title={`${POST_LABEL[i].label}：${crewNames[POST_LABEL[i].post].join('、') || '缺人'}`}>
                <Art path={staffPath} fallback={<span className="person-block" />} />
              </div>
            ))}
            {actors.map((a) => (
              <Person key={a.id} a={a} />
            ))}
            {s && phase === 'open' && s.queue.length > MAX_QUEUE_SHOWN && (
              <div className="queue-more" style={pct(queueSpot(MAX_QUEUE_SHOWN))}>+{s.queue.length - MAX_QUEUE_SHOWN}</div>
            )}
            {reactionsRef.current.map((r) => (
              <div key={r.key} className={`react${r.good ? ' good' : ''}`} style={{ ...pct(r.at), zIndex: 900 }}>{r.text}</div>
            ))}
          </div>
        </div>

        {night && <div className="map-banner night-note">夜晚自動快速</div>}
        {school && s && phase === 'open' && rushNow(s, hour) && <div className="map-banner">放學了！</div>}
        {factory && s && phase === 'open' && rushNow(s, hour) && <div className="map-banner">{rushNow(s, hour)!.name}！</div>}
        {(school || factory) && <div className="map-daytype">{school?.label ?? factory?.label}</div>}

        {s && phase === 'open' && (
          <>
            <div className="counter-win">
              <div className="counter-title">
                {servingOrder ? `${servingOrder.name}：${servingOrder.drinkName} ${servingOrder.qty ?? 1} 杯` : serving ? `${serving.customer.name}：看看菜單` : '櫃檯等客人中'}
              </div>
              <div className="counter-view">
                <div className="counter-cust">{serving && <Art path={`customers/${serving.customer.segmentId}`} />}</div>
                {POST_LABEL.map((p) => (
                  <div key={p.post} className="counter-staff">
                    <Art path={staffPath} fallback={<span className="person-block" />} />
                    <small>{crewNames[p.post][0] ?? '缺人'}</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="today-win">
              <div className="today-sum">
                賣出 <b>{cupsOf(s.orders)}</b> 杯　排隊 <b>{s.queue.length}</b>　毛利 <b>${Math.round(profitSoFar)}</b>
              </div>
              {s.orders.slice(-4).reverse().map((o) => (
                <button key={o.customerId} className="today-row" onClick={() => setSelected(o.customerId)}>
                  <Portrait segmentId={o.segmentId} name={o.name} size={28} />
                  <span>{o.drinkName}{o.qty ? ` ×${o.qty}` : ''}</span>
                  <b>{o.overall}</b>
                </button>
              ))}
              {s.orders.length === 0 && <div className="today-tip">連點慢慢走的行人招攬，多點幾下他才會給答案！走得快的在趕路。</div>}
            </div>
          </>
        )}

        {sel && selected !== null && (
          <div className="detail-win">
            <h3>
              {sel.order && <Portrait segmentId={sel.order.segmentId} name={sel.order.name} />}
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

        {phase === 'before' && (
          <div className="prep-card">
            <h3>準備開店</h3>
            <div>今日預報：{WEATHER_NAMES[weather]}｜可賣 {menu.length} 款飲料</div>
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
                  <Art path={`events/${event.id}`} className="st-event-img" fallback={event.icon} /> {event.status === 'ongoing' ? '事件進行中' : '徵兆'}：{event.name}
                </b>
                <div>{event.text}</div>
                {event.guards.length > 0 && (
                  <div className="dim">
                    可以擋住或減輕的維護（到「行銷」選）：
                    {event.guards.map((g) => `${g.name}${g.on ? ' ✓' : ''}`).join('、')}
                    {event.status === 'incoming' && event.chance < 1 && `　→ 目前設定下，事件發生的機率約 ${Math.round(event.chance * 100)}%`}
                  </div>
                )}
              </div>
            )}
            {staffWarnings.map((w) => (
              <div key={w} className="st-warn">
                ⚠ {w}（到「員工」調整）
              </div>
            ))}
            {menu.length === 0 ? (
              <button className="st-primary big" onClick={() => onGo(drinks.length === 0 ? 'mixing' : 'pricelist')}>
                {drinks.length === 0 ? '先去調配第一杯飲料' : '到價目表上架飲料'}
              </button>
            ) : (
              <button className="st-primary big" disabled={!canAffordPromo} onClick={openShop}>開店！</button>
            )}
            <div className="dim">
              行銷與維護費 ${promoCost}（開店時扣）。每日固定支出 ${fees.salary + fees.rent}（薪水 ${fees.salary}、租金 ${fees.rent}）；現金為負連續 {GRACE_DAYS} 天即破產。
              {!canAffordPromo && <span className="st-warn">　現金不足以支付行銷，請減少項目。</span>}
            </div>
            {wallet.debtDays > 0 && (
              <div className="st-warn">
                ⚠ 現金為負（${Math.round(wallet.cash)}），已連續 {wallet.debtDays} 天；再 {left} 次結算仍為負就破產。
              </div>
            )}
          </div>
        )}
        {phase === 'closed' && s && (
          <div className="report-win">
            {history.length > 0 && (
              <DailyReport record={history[history.length - 1]} progress={progress} level={level} leftAtClose={s.stats.leftAtClose} wallet={wallet} />
            )}
            <p>
              {ended ? (
                <button className="st-primary big" onClick={onShowEnd}>查看結果</button>
              ) : (
                <button className="st-primary big" onClick={nextDay}>進入隔天</button>
              )}
            </p>
          </div>
        )}
        {children}
      </div>
    </>
  )
}
