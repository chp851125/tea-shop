import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import MixingPage from './components/MixingPage'
import PriceListPage from './components/PriceListPage'
import RecipeBookPage from './components/RecipeBookPage'
import BackpackPage from './components/BackpackPage'
import MarketingPage from './components/MarketingPage'
import ShopPage from './components/ShopPage'
import StatsPage from './components/StatsPage'
import ConfirmDialog from './components/ConfirmDialog'
import EndScreen from './components/EndScreen'
import ErrorBoundary from './components/ErrorBoundary'
import SavePanel from './components/SavePanel'
import StreetPage, { type Phase, type World } from './components/StreetPage'
import TitleScreen from './components/TitleScreen'
import type { Order } from './game/day'
import { settleWallet, type Wallet } from './game/finance'
import { createDrink, recordRating, removeDrink, renameDrink, setListed, setPrice, type Drink } from './game/drinks'
import type { MixState } from './game/mixing'
import { appendRecord, currentMonthRevenue, levelProgress, type DayRecord } from './game/report'
import { daysLeft, endReason, type GameData } from './game/run'
import { toSave } from './game/save'
import { applyRepDelta, mergeMods, nextCleanliness, nextHeat, planCost, planEffects, type Plan } from './game/marketing'
import { pay } from './game/finance'
import { consumeBuffs, equipmentTier, rollStock, unlockedSet, type ShopState } from './game/shop'
import { checkLevelUp, nextFame, nextReputation, operatingMods } from './game/upgrade'
import InterviewPage from './components/InterviewPage'
import StaffPage from './components/StaffPage'
import { hiredCount, type HiredStaff } from './game/interview'
import { crewMods, nameOf, planDuty, settleStaffDay, staffBuffs, staffWarnings, type Duty } from './game/staff'
import { POSTS, type PostId } from './data/staff'
import UpgradeDialog from './components/UpgradeDialog'
import DistrictDialog from './components/DistrictDialog'
import { clearedDistricts, openingDate, switchDistrict } from './game/district'
import { DISTRICTS } from './data/districts'
import { MAX_LEVEL } from './data/levels'
import type { GameDate } from './game/calendar'
import { eventDayType } from './game/factory'
import { cupsOf } from './game/day'
import AchievementsPage from './components/AchievementsPage'
import GrandContestPage from './components/GrandContestPage'
import GrandEnding from './components/GrandEnding'
import { grandOpen, recordGrand, type RoundResult } from './game/grand'
import HonorDialog from './components/HonorDialog'
import { achievementCounts, settleDay, type HonorReport, type HonorState } from './game/honors'
import type { RecipeBook } from './game/tasting'
import { advanceTrend, trendMessage, trendPhase, type TrendState } from './game/trends'
import { applyEventMods, applyStaffEvent, eventMods, eventPreview, openingNotice, recordLine, resolveToday, rollEvent, type EventState } from './game/events'
import type { Weather } from './data/weather'
import { addSignatureCups, effectiveSignatureBonus, setSignature, type Signature } from './game/signature'
import { applySeason } from './game/season'
import { TREND_NAMES } from './data/trends'
import { UiIcon } from './components/Art'
import './App.css'
import './components/Title.css'

type Page = 'street' | 'mixing' | 'pricelist' | 'book' | 'stats' | 'shop' | 'backpack' | 'marketing' | 'interview' | 'staff' | 'achievements' | 'grand'

type Screen = { kind: 'title' } | { kind: 'game'; data: GameData; id: number; unsaved: boolean }

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' })
  const [notice, setNotice] = useState('')
  const nextId = useRef(1)
  const start = (data: GameData, unsaved = false) => {
    setNotice('')
    setScreen({ kind: 'game', data, id: nextId.current++, unsaved })
  }
  if (screen.kind === 'title') return <TitleScreen onStart={start} notice={notice} />
  return (
    <ErrorBoundary
      key={screen.id}
      onFail={(m) => {
        setNotice(m)
        setScreen({ kind: 'title' })
      }}
    >
      <Game
        initial={screen.data}
        unsaved={screen.unsaved}
        onExit={() => setScreen({ kind: 'title' })}
        onMove={(data) => start(data, true)}
      />
    </ErrorBoundary>
  )
}

/** 存檔用的「各部分狀態」；存檔／讀取後比對參考是否相同，判斷有沒有未存檔進度。 */
interface Parts {
  book: RecipeBook
  drinks: Drink[]
  level: number
  fame: number
  reputation: number
  month: number
  history: DayRecord[]
  wallet: Wallet
  shop: ShopState
  world: World
  cleanliness: number
  plan: Plan
  trend: TrendState
  events: EventState
  signature: Signature | null
  staff: HiredStaff[]
  honors: HonorState
}

interface GameProps {
  initial: GameData
  /** 一開始就算有未存檔進度（剛換區） */
  unsaved: boolean
  onExit: () => void
  /** 換區：用新的遊戲狀態重開畫面 */
  onMove: (data: GameData) => void
}

function Game({ initial, unsaved, onExit, onMove }: GameProps) {
  const config = initial.config
  const districtId = initial.districtId
  const [page, setPage] = useState<Page>('mixing')
  // 配方冊、飲料清單
  const [book, setBook] = useState<RecipeBook>(() => new Set(initial.book))
  const [drinks, setDrinks] = useState<Drink[]>(initial.drinks)
  // 除錯開關：店鋪等級與月份（升級系統做好後由遊戲狀態取代）
  const [level, setLevel] = useState(initial.level)
  const [month, setMonth] = useState(initial.month)
  // 日結算紀錄（統計頁用）
  const [history, setHistory] = useState<DayRecord[]>(initial.history)
  // 知名度、口碑：每天打烊依賣出杯數與評價成長（行銷系統做好後再疊加行銷來源）
  const [fame, setFame] = useState(initial.fame)
  const [reputation, setReputation] = useState(initial.reputation)
  // 剛升級時顯示解鎖內容
  const [upgraded, setUpgraded] = useState<number | null>(null)
  const [cleanliness, setCleanliness] = useState(initial.cleanliness)
  const [plan, setPlan] = useState<Plan>(initial.plan)
  const [trend, setTrend] = useState<TrendState>(initial.trend)
  const [events, setEvents] = useState<EventState>(initial.events)
  const [signature, setSig] = useState<Signature | null>(initial.signature)
  const [staff, setStaff] = useState<HiredStaff[]>(initial.staff)
  const [honors, setHonors] = useState<HonorState>(initial.honors)
  // 月底結算的內容（排行、比賽、年度獎）：關閉前一直顯示，不存檔
  const [report, setReport] = useState<HonorReport | null>(null)
  // 季節與風潮的通知（不存檔，可關閉）
  const [notices, setNotices] = useState<string[]>([])
  const pushNotices = (msgs: string[]) => msgs.length > 0 && setNotices((n) => [...n, ...msgs])
  const progress = levelProgress(level, { monthRevenue: currentMonthRevenue(history), fame, reputation, cleanliness })
  // 現金、欠款天數、破產；商店狀態
  const [wallet, setWallet] = useState<Wallet>(initial.wallet)
  const [shop, setShop] = useState<ShopState>(initial.shop)
  // 日期、天氣、熟客（營業頁推進，存檔要用）
  const [world, setWorld] = useState<World>({ date: initial.date, weather: initial.weather, regulars: initial.regulars, nextRegularId: initial.nextRegularId })
  const patchWorld = useCallback((patch: Partial<World>) => setWorld((w) => ({ ...w, ...patch })), [])
  const [phase, setPhase] = useState<Phase>('before')
  const unlocked = useMemo(() => unlockedSet(shop), [shop])
  const effects = useMemo(() => planEffects(plan, districtId), [plan, districtId])
  // 今天的排班與員工帶來的效果（出杯速度、品質、招客）；開店時定案，打烊時依這份結算疲勞與經驗
  const buffs = useMemo(() => staffBuffs(shop), [shop])
  const duty = useMemo(() => planDuty(staff, level, buffs), [staff, level, buffs])
  const crew = useMemo(() => crewMods(staff, duty, buffs), [staff, duty, buffs])
  const dutyToday = useRef<{ duty: Duty; fatigueRate: number } | null>(null)
  const crewNames = useMemo(() => Object.fromEntries(POSTS.map((p) => [p, duty.posts[p].map(nameOf)])) as Record<PostId, string[]>, [duty])
  const warnings = useMemo(() => staffWarnings(staff, duty), [staff, duty])
  // 隨機事件：今天的事件結果（依今天選的維護與清潔度）、套到營業的加成、開店前的徵兆
  const day = history.length
  const resolved = useMemo(() => resolveToday(events.today, { day, level, cleanliness, maintenance: plan.maintenance }), [events, day, level, cleanliness, plan.maintenance])
  const modifiers = useMemo(() => applyEventMods(mergeMods(operatingMods(shop, crew), effects), eventMods(resolved)), [shop, crew, effects, resolved])
  const preview = useMemo(() => (phase === 'before' ? eventPreview(resolved, plan.maintenance) : null), [phase, resolved, plan.maintenance])
  const eventLineToday = useRef<string | undefined>(undefined)
  const nextId = useRef(initial.nextDrinkId)

  // 結束判定與結束畫面
  const reason = endReason({ config, level, history, wallet })
  // 通關紀錄與換區
  const cleared = clearedDistricts({ cleared: initial.cleared, districtId, level })
  const [moving, setMoving] = useState(false)
  // 飲料大賽：四區通關後開放；結局畫面不卸載遊戲畫面
  const hasGrand = grandOpen(cleared)
  const [ending, setEnding] = useState(false)
  const [showEnd, setShowEnd] = useState(reason !== undefined)
  const left = daysLeft(config, history)

  // 存檔：只有按「儲存」才寫入。未存檔 = 目前任何一部分狀態與上次存檔／讀檔時不是同一份。
  const parts: Parts = { book, drinks, level, fame, reputation, month, history, wallet, shop, world, cleanliness, plan, trend, events, signature, staff, honors }
  const savedParts = useRef<Parts | null>(unsaved ? null : parts)
  const [, bump] = useState(0)
  const dirty = (Object.keys(parts) as (keyof Parts)[]).some((k) => parts[k] !== savedParts.current?.[k])
  const [savePanel, setSavePanel] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const canSave = phase === 'before' && reason === undefined

  const snapshot = (): GameData => ({
      config,
      districtId,
      cleared,
      level,
      fame,
      reputation,
      month,
      date: world.date,
      weather: world.weather,
      regulars: world.regulars,
      nextRegularId: world.nextRegularId,
      book: [...book],
      drinks,
      nextDrinkId: nextId.current,
      history,
      wallet,
      shop,
      cleanliness,
      plan,
      trend,
      events,
      signature,
      staff,
      honors,
  })
  const buildSave = () => toSave(snapshot(), Date.now())
  // 今天是否已打烊（影響新店的開張日）
  const dayDone = phase === 'closed'

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  if (reason && showEnd) {
    return <EndScreen reason={reason} config={config} level={level} cash={wallet.cash} history={history} onTitle={onExit} />
  }

  const saveDrink = (name: string, price: number, mix: MixState) => {
    const mixCopy: MixState = { ...mix, ingredients: mix.ingredients.map((i) => ({ ...i })) }
    setDrinks((list) => [...list, createDrink(`d${nextId.current++}`, name, price, mixCopy)])
  }

  // 換月份：非產季的飲料自動下架並通知，產季回來與盛產也通知
  const changeMonth = (m: number) => {
    const r = applySeason(drinks, month, m)
    setMonth(m)
    if (r.delisted.length > 0) setDrinks(r.drinks)
    pushNotices([
      ...(r.delisted.length > 0 ? [`${m} 月起已非產季，自動下架：${r.delisted.map((d) => `「${d.name}」`).join('、')}（配方保留，產季回來可再上架）`] : []),
      ...(r.back.length > 0 ? [`回到產季，可以再上架：${r.back.map((d) => `「${d.name}」`).join('、')}`] : []),
      ...(r.peak.length > 0 ? [`${m} 月盛產：${r.peak.join('、')}（成本七折）`] : []),
    ])
  }

  const phaseOfTrend = trendPhase(trend, day)

  // 打烊：把當天訂單的評分寫進現有飲料（營業中若改過名稱、價目、刪除，以現況為準）
  const applyDayOrders = (orders: readonly Order[], record: Omit<DayRecord, 'dayIndex' | 'monthIndex'>) => {
    // 客訴：低分杯子 + 當天的客訴類事件；清潔度記當天開店時的數值（衛生評鑑用）
    const hit = resolved?.hit ? resolved.def : undefined
    const stamped = { ...record, clean: cleanliness, complaints: (record.complaints ?? 0) + (hit?.complaint ? 1 : 0) }
    const newHistory = appendRecord(history, eventLineToday.current ? { ...stamped, events: [eventLineToday.current] } : stamped)
    eventLineToday.current = undefined
    setHistory(newHistory)
    // 行銷與維護費開店時已先扣，這裡只入帳其餘的淨利
    setWallet((w) => settleWallet(w, record.net + (record.promo ?? 0)))
    // 知名度、口碑成長（含行銷），清潔度與行銷熱度更新，再判斷是否升級（一次最多升一級）
    let newFame = nextFame(fame, record, effects.fameGain)
    // 招牌：先累計今天賣出的杯數，口碑加成要招牌在架上才算
    const newSig = addSignatureCups(signature, orders)
    setSig(newSig)
    let newRep = applyRepDelta(nextReputation(reputation, record, effectiveSignatureBonus(newSig, drinks, level, month)), effects)
    const newClean = nextCleanliness(cleanliness, record.visitors, effects)
    setCleanliness(newClean)
    setPlan(nextHeat)
    const gate = (f: number, r: number) => checkLevelUp(level, { monthRevenue: currentMonthRevenue(newHistory), fame: f, reputation: r, cleanliness: newClean })
    // 員工：上班的人累積疲勞與經驗、可能過勞生病；沒上班的人恢復。排休只管一天
    const today = dutyToday.current ?? { duty, fatigueRate: buffs.fatigueRate }
    const settled = settleStaffDay(staff, today.duty, { cups: cupsOf(orders), fatigueRate: today.fatigueRate }, Math.random)
    const newDrinks = drinks.map((d) => orders.filter((o) => o.drinkId === d.id).reduce((acc, o) => recordRating(acc, o.overall), d))
    // 榮譽：創意獎、月排行、比賽、年度獎、成就；獎勵（現金、知名度、口碑）一併入帳，再判斷升級
    const hs = settleDay(honors, {
      districtId,
      cleared,
      history: newHistory,
      drinks: newDrinks,
      staff: settled.staff,
      level: gate(newFame, newRep) ?? level,
      fame: newFame,
      reputation: newRep,
      bookSize: book.size,
      majorHit: hit?.major ? hit.id : undefined,
    })
    setHonors(hs.honors)
    pushNotices(hs.notes)
    if (hs.report) setReport(hs.report)
    if (hs.reward.cash !== 0) setWallet((w) => ({ ...w, cash: w.cash + hs.reward.cash }))
    newFame = Math.max(0, newFame + hs.reward.fame)
    newRep = Math.min(100, Math.max(0, newRep + hs.reward.rep))
    setFame(newFame)
    setReputation(newRep)
    const up = gate(newFame, newRep)
    if (up !== undefined) {
      setLevel(up)
      setUpgraded(up)
      if (!hasGrand && grandOpen(clearedDistricts({ cleared, districtId, level: up }))) pushNotices(['🏅 四區都達到 LV5，飲料大賽開放了！'])
    }
    setStaff(settled.staff)
    pushNotices(settled.events)
    dutyToday.current = null
    // 換日：推進流行風潮（預告、開始、結束都通知）
    const tr = advanceTrend(trend, newHistory.length, up ?? level, Math.random)
    setTrend(tr.state)
    pushNotices(tr.events.map((e) => trendMessage(e.event, e.category, tr.state.active ?? undefined)))
    // 打烊後準備隔天的商店上架（用升級後的等級）
    setShop((sh) => ({ ...sh, stock: rollStock(sh.stock.day + 1, up ?? level, sh.unlocked, Math.random, districtId) }))
    setDrinks(newDrinks)
  }

  // 大賽比完：記錄成績；第一次奪冠發獎勵（升級留到打烊時一併判斷）
  const finishGrand = (results: RoundResult[]) => {
    const g = recordGrand(honors, results, { dayIndex: Math.max(1, history.length), month, day: world.date.day })
    setHonors(g.honors)
    pushNotices(g.notes)
    if (g.reward.cash !== 0) setWallet((w) => ({ ...w, cash: w.cash + g.reward.cash }))
    if (g.reward.fame !== 0) setFame((v) => v + g.reward.fame)
    if (g.reward.rep !== 0) setReputation((v) => Math.min(100, v + g.reward.rep))
  }

  // 換日：抽今天的事件（員工事件當場生效；颱風會改天氣）。回傳最後的天氣
  const onNewDay = (date: GameDate, rolled: Weather): Weather => {
    const dayType = eventDayType(districtId, date)
    const r = rollEvent(events, { day: history.length, month: date.month, weather: rolled, level, reputation, hired: hiredCount(staff), districtId, dayType }, Math.random)
    let next = r.state
    const kind = r.fresh?.effect.staff
    if (kind) {
      const res = applyStaffEvent(staff, kind, Math.random)
      if (res.text) {
        setStaff(res.staff)
        pushNotices([res.text])
      } else next = { ...next, today: null }
    }
    setEvents(next)
    return r.weather
  }

  // 開店：事件的一次性結果（現金、口碑、知名度、清潔度）與通知
  const applyEventOnOpen = () => {
    if (!resolved) return
    const o = resolved.once
    if (o.cash !== 0) setWallet((w) => ({ ...w, cash: w.cash + o.cash }))
    if (o.rep !== 0) setReputation((v) => Math.min(100, Math.max(0, v + o.rep)))
    if (o.fame !== 0) setFame((v) => Math.max(0, v + o.fame))
    if (o.clean !== 0) setCleanliness((v) => Math.min(100, Math.max(0, v + o.clean)))
    const msg = openingNotice(resolved, plan.maintenance)
    if (msg) pushNotices([msg])
    eventLineToday.current = recordLine(resolved)
  }

  return (
    <>
      {ending && (
        <GrandEnding shopName={config.shopName} cleared={cleared} honors={honors} history={history} bookSize={book.size} onContinue={() => setEnding(false)} />
      )}
      {/* 看結局時只把遊戲畫面藏起來，不卸載（營業狀態保留） */}
      <div hidden={ending}>
      <div className="app-bar">
        <span className="shop-name">🍵 {config.shopName}</span>
        <span className="dim">{DISTRICTS[districtId].icon} {DISTRICTS[districtId].name}</span>
        <span className="dim">{left === null ? '無限經營' : `期限剩 ${left} 天`}</span>
        <span className="spacer" />
        {savedMsg && !dirty && <span className="saved-ok">{savedMsg}</span>}
        {dirty && <span className="unsaved">有未存檔進度</span>}
        <button disabled={!canSave} title={canSave ? '' : '營業中不能存檔，打烊進入隔天後再存'} onClick={() => setSavePanel(true)}>
          💾 儲存
        </button>
        {cleared.length > 0 && <button onClick={() => setMoving(true)}>🗺️ 換區</button>}
        <button onClick={() => (dirty ? setLeaving(true) : onExit())}>回標題</button>
      </div>
      <nav className="nav">
        <button className={page === 'street' ? 'on' : ''} onClick={() => setPage('street')}>
          營業
        </button>
        <button className={page === 'mixing' ? 'on' : ''} onClick={() => setPage('mixing')}>
          <UiIcon id="mix" size={16} />
          調配
        </button>
        <button className={page === 'pricelist' ? 'on' : ''} onClick={() => setPage('pricelist')}>
          <UiIcon id="price" size={16} />
          價目表（{drinks.length}）
        </button>
        <button className={page === 'book' ? 'on' : ''} onClick={() => setPage('book')}>
          配方冊（{book.size}）
        </button>
        <button className={page === 'marketing' ? 'on' : ''} onClick={() => setPage('marketing')}>
          行銷維護
        </button>
        <button className={page === 'interview' ? 'on' : ''} onClick={() => setPage('interview')}>
          招聘（{hiredCount(staff)}）
        </button>
        <button className={page === 'staff' ? 'on' : ''} onClick={() => setPage('staff')}>
          <UiIcon id="staff" size={16} />
          員工（{staff.length}）
        </button>
        <button className={page === 'shop' ? 'on' : ''} onClick={() => setPage('shop')}>
          <UiIcon id="shop" size={16} />
          商店
        </button>
        <button className={page === 'backpack' ? 'on' : ''} onClick={() => setPage('backpack')}>
          背包
        </button>
        <button className={page === 'stats' ? 'on' : ''} onClick={() => setPage('stats')}>
          <UiIcon id="report" size={16} />
          統計
        </button>
        <button className={page === 'achievements' ? 'on' : ''} onClick={() => setPage('achievements')}>
          <UiIcon id="trophy" size={16} />
          成就榮譽（{achievementCounts(honors).done}）
        </button>
        {hasGrand && (
          <button className={page === 'grand' ? 'on' : ''} onClick={() => setPage('grand')}>
            🏅 飲料大賽
          </button>
        )}
      </nav>
      {(notices.length > 0 || phaseOfTrend.kind !== 'none') && (
        <div className="notices">
          {phaseOfTrend.kind === 'running' && (
            <div className="notice trend">
              🔥 流行風潮：{TREND_NAMES[phaseOfTrend.trend.category]}類爆紅中，還剩 {phaseOfTrend.daysLeft} 天（有上架這類飲料，人潮與銷量增加）
            </div>
          )}
          {phaseOfTrend.kind === 'announced' && (
            <div className="notice trend">
              📢 風潮預告：{phaseOfTrend.daysToStart} 天後，{TREND_NAMES[phaseOfTrend.trend.category]}類將爆紅，可以先上架相關飲料
            </div>
          )}
          {notices.map((n, i) => (
            <div key={i} className="notice">
              {n}
              <button onClick={() => setNotices((l) => l.filter((_, j) => j !== i))}>關閉</button>
            </div>
          ))}
        </div>
      )}
      {/* 營業畫面保持掛載（一天進行到一半時切頁，時間暫停、狀態保留） */}
      <div hidden={page !== 'street'}>
        <StreetPage
          districtId={districtId}
          active={page === 'street'}
          uniformTier={equipmentTier(shop, 'uniform')}
          level={level}
          month={month}
          onMonthChange={changeMonth}
          drinks={drinks}
          fame={fame}
          reputation={reputation}
          history={history}
          progress={progress}
          wallet={wallet}
          modifiers={modifiers}
          trend={phaseOfTrend.kind === 'running' ? phaseOfTrend.trend.category : undefined}
          cleanliness={cleanliness}
          promoCost={planCost(plan)}
          staff={staff}
          crewNames={crewNames}
          staffWarnings={warnings}
          onShopOpen={(promoCost) => {
            dutyToday.current = { duty, fatigueRate: buffs.fatigueRate }
            setShop(consumeBuffs)
            if (promoCost > 0) setWallet((w) => pay(w, promoCost) ?? w)
            applyEventOnOpen()
          }}
          world={world}
          onWorld={patchWorld}
          onNewDay={onNewDay}
          event={preview}
          onPhase={setPhase}
          ended={reason !== undefined}
          onShowEnd={() => setShowEnd(true)}
          onDayFinished={applyDayOrders}
        />
      </div>
      {/* 調配頁保持掛載，切頁不會遺失目前的調配 */}
      <div hidden={page !== 'mixing'}>
        <MixingPage
          book={book}
          onBookChange={setBook}
          level={level}
          month={month}
          onLevelChange={setLevel}
          onMonthChange={changeMonth}
          drinks={drinks}
          unlocked={unlocked}
          districtId={districtId}
          onSaveDrink={saveDrink}
        />
      </div>
      {page === 'pricelist' && (
        <PriceListPage
          drinks={drinks}
          level={level}
          month={month}
          onRename={(id, name) => setDrinks((l) => renameDrink(l, id, name))}
          onPrice={(id, price) => setDrinks((l) => setPrice(l, id, price))}
          onListed={(id, listed) => setDrinks((l) => setListed(l, id, listed, level, month))}
          trend={phaseOfTrend.kind === 'running' ? phaseOfTrend.trend.category : undefined}
          signature={signature}
          onSignature={(id) => setSig((s) => setSignature(s, id))}
          onRemove={(id) => {
            setDrinks((l) => removeDrink(l, id))
            setSig((s) => (s?.drinkId === id ? null : s))
          }}
        />
      )}
      {page === 'shop' && (
        <ShopPage
          districtId={districtId}
          wallet={wallet}
          shop={shop}
          level={level}
          month={month}
          onChange={(w, sh) => {
            setWallet(w)
            setShop(sh)
          }}
        />
      )}
      {page === 'marketing' && <MarketingPage event={preview} plan={plan} onChange={setPlan} cleanliness={cleanliness} wallet={wallet} locked={phase !== 'before'} />}
      {/* 招聘頁保持掛載，切頁不會遺失面試進度 */}
      <div hidden={page !== 'interview'}>
        <InterviewPage staff={staff} day={day} onChange={setStaff} />
      </div>
      {page === 'staff' && <StaffPage staff={staff} level={level} shop={shop} locked={phase !== 'before'} onChange={setStaff} />}
      {page === 'backpack' && <BackpackPage shop={shop} staff={staff} onChange={setShop} onStaffChange={setStaff} />}
      {page === 'book' && <RecipeBookPage book={book} />}
      {page === 'achievements' && (
        <AchievementsPage districtId={districtId} cleared={cleared} honors={honors} history={history} level={level} fame={fame} reputation={reputation} bookSize={book.size} staff={staff} />
      )}
      {/* 大賽頁保持掛載，中途去調配新飲料不會丟失比賽進度 */}
      {hasGrand && (
        <div hidden={page !== 'grand'}>
          <GrandContestPage cleared={cleared} record={honors.grand} drinks={drinks} level={level} month={month} onFinish={finishGrand} onShowEnding={() => setEnding(true)} />
        </div>
      )}
      {page === 'stats' && <StatsPage history={history} level={level} progress={progress} />}
      {savePanel && (
        <SavePanel
          build={buildSave}
          onClose={() => setSavePanel(false)}
          onSaved={(i) => {
            savedParts.current = parts
            setSavedMsg(`已儲存到存檔 ${i + 1}`)
            setSavePanel(false)
            bump((n) => n + 1)
          }}
        />
      )}
      {report && <HonorDialog districtId={districtId} report={report} onClose={() => setReport(null)} />}
      {upgraded !== null && (
        <UpgradeDialog
          level={upgraded}
          districtId={districtId}
          onClose={() => setUpgraded(null)}
          onSwitch={
            upgraded >= MAX_LEVEL
              ? () => {
                  setUpgraded(null)
                  setReport(null)
                  setMoving(true)
                }
              : undefined
          }
        />
      )}
      {moving && (
        <DistrictDialog
          current={districtId}
          cleared={cleared}
          openMonth={openingDate({ month, day: world.date.day, weekday: world.date.weekday }, dayDone).month}
          busy={phase === 'open'}
          onClose={() => setMoving(false)}
          onSwitch={(target) => onMove(switchDistrict(snapshot(), target, dayDone, Math.random))}
        />
      )}
      {leaving && (
        <ConfirmDialog
          title="有未存檔進度"
          message="回到標題後，沒有儲存的進度會消失。確定要離開嗎？"
          confirmText="不儲存，離開"
          onCancel={() => setLeaving(false)}
          onConfirm={onExit}
        />
      )}
      </div>
    </>
  )
}
