import { useMemo, useRef, useState } from 'react'
import MixingPage from './components/MixingPage'
import PriceListPage from './components/PriceListPage'
import RecipeBookPage from './components/RecipeBookPage'
import BackpackPage from './components/BackpackPage'
import ShopPage from './components/ShopPage'
import StatsPage from './components/StatsPage'
import StreetPage from './components/StreetPage'
import { START_CASH, START_FAME, START_REPUTATION } from './data/business'
import type { Order } from './game/day'
import { newWallet, settleWallet, type Wallet } from './game/finance'
import { createDrink, recordRating, removeDrink, renameDrink, setListed, setPrice, type Drink } from './game/drinks'
import type { MixState } from './game/mixing'
import { appendRecord, currentMonthRevenue, levelProgress, type DayRecord } from './game/report'
import { consumeBuffs, dayModifiers, newShop, rollStock, unlockedSet, type ShopState } from './game/shop'
import type { RecipeBook } from './game/tasting'
import './App.css'

type Page = 'street' | 'mixing' | 'pricelist' | 'book' | 'stats' | 'shop' | 'backpack'

/** 破產後「重新開始」＝整個遊戲狀態換新（以 key 重新掛載）。 */
export default function App() {
  const [run, setRun] = useState(0)
  return <Game key={run} onRestart={() => setRun((n) => n + 1)} />
}

function Game({ onRestart }: { onRestart: () => void }) {
  const [page, setPage] = useState<Page>('mixing')
  // 配方冊、飲料清單暫存在記憶體；存檔功能做好後再寫入存檔
  const [book, setBook] = useState<RecipeBook>(new Set())
  const [drinks, setDrinks] = useState<Drink[]>([])
  // 除錯開關：店鋪等級與月份（之後由遊戲狀態取代）
  const [level, setLevel] = useState(1)
  const [month, setMonth] = useState(() => new Date().getMonth() + 1)
  // 日結算紀錄（統計頁用）；存檔功能做好後再寫入存檔
  const [history, setHistory] = useState<DayRecord[]>([])
  // 知名度、口碑目前是固定值，行銷與口碑系統做好後改由遊戲狀態提供
  const [fame] = useState(START_FAME)
  const [reputation] = useState(START_REPUTATION)
  const progress = levelProgress(level, { monthRevenue: currentMonthRevenue(history), fame, reputation, cleanliness: null })
  // 現金、欠款天數、破產；商店狀態（買過的素材、道具、設備、市調、今日上架）。存檔功能做好後再寫入存檔
  const [wallet, setWallet] = useState<Wallet>(() => newWallet(START_CASH))
  const [shop, setShop] = useState<ShopState>(() => newShop(1, Math.random))
  const unlocked = useMemo(() => unlockedSet(shop), [shop])
  const modifiers = useMemo(() => dayModifiers(shop), [shop])
  const nextId = useRef(1)

  const saveDrink = (name: string, price: number, mix: MixState) => {
    const mixCopy: MixState = { ...mix, ingredients: mix.ingredients.map((i) => ({ ...i })) }
    setDrinks((list) => [...list, createDrink(`d${nextId.current++}`, name, price, mixCopy)])
  }

  // 打烊：把當天訂單的評分寫進現有飲料（營業中若改過名稱、價目、刪除，以現況為準）
  const applyDayOrders = (orders: readonly Order[], record: Omit<DayRecord, 'dayIndex' | 'monthIndex'>) => {
    setHistory((h) => appendRecord(h, record))
    setWallet((w) => settleWallet(w, record.net))
    // 打烊後準備隔天的商店上架
    setShop((sh) => ({ ...sh, stock: rollStock(sh.stock.day + 1, level, sh.unlocked, Math.random) }))
    setDrinks((list) =>
      list.map((d) => orders.filter((o) => o.drinkId === d.id).reduce((acc, o) => recordRating(acc, o.overall), d)),
    )
  }

  return (
    <>
      <nav className="nav">
        <button className={page === 'street' ? 'on' : ''} onClick={() => setPage('street')}>
          營業
        </button>
        <button className={page === 'mixing' ? 'on' : ''} onClick={() => setPage('mixing')}>
          調配
        </button>
        <button className={page === 'pricelist' ? 'on' : ''} onClick={() => setPage('pricelist')}>
          價目表（{drinks.length}）
        </button>
        <button className={page === 'book' ? 'on' : ''} onClick={() => setPage('book')}>
          配方冊（{book.size}）
        </button>
        <button className={page === 'shop' ? 'on' : ''} onClick={() => setPage('shop')}>
          商店
        </button>
        <button className={page === 'backpack' ? 'on' : ''} onClick={() => setPage('backpack')}>
          背包
        </button>
        <button className={page === 'stats' ? 'on' : ''} onClick={() => setPage('stats')}>
          統計
        </button>
      </nav>
      {/* 營業畫面保持掛載（一天進行到一半時切頁，時間暫停、狀態保留） */}
      <div hidden={page !== 'street'}>
        <StreetPage
          active={page === 'street'}
          level={level}
          month={month}
          onMonthChange={setMonth}
          drinks={drinks}
          fame={fame}
          reputation={reputation}
          history={history}
          progress={progress}
          wallet={wallet}
          modifiers={modifiers}
          onShopOpen={() => setShop(consumeBuffs)}
          onRestart={onRestart}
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
          onMonthChange={setMonth}
          drinks={drinks}
          unlocked={unlocked}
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
          onRemove={(id) => setDrinks((l) => removeDrink(l, id))}
        />
      )}
      {page === 'shop' && (
        <ShopPage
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
      {page === 'backpack' && <BackpackPage shop={shop} onChange={setShop} />}
      {page === 'book' && <RecipeBookPage book={book} />}
      {page === 'stats' && <StatsPage history={history} level={level} progress={progress} />}
    </>
  )
}
