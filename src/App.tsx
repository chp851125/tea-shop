import { useRef, useState } from 'react'
import MixingPage from './components/MixingPage'
import PriceListPage from './components/PriceListPage'
import RecipeBookPage from './components/RecipeBookPage'
import { createDrink, removeDrink, renameDrink, setListed, setPrice, type Drink } from './game/drinks'
import type { MixState } from './game/mixing'
import type { RecipeBook } from './game/tasting'
import './App.css'

type Page = 'mixing' | 'pricelist' | 'book'

export default function App() {
  const [page, setPage] = useState<Page>('mixing')
  // 配方冊、飲料清單暫存在記憶體；存檔功能做好後再寫入存檔
  const [book, setBook] = useState<RecipeBook>(new Set())
  const [drinks, setDrinks] = useState<Drink[]>([])
  // 除錯開關：店鋪等級與月份（之後由遊戲狀態取代）
  const [level, setLevel] = useState(1)
  const [month, setMonth] = useState(() => new Date().getMonth() + 1)
  const nextId = useRef(1)

  const saveDrink = (name: string, price: number, mix: MixState) => {
    const mixCopy: MixState = { ...mix, ingredients: mix.ingredients.map((i) => ({ ...i })) }
    setDrinks((list) => [...list, createDrink(`d${nextId.current++}`, name, price, mixCopy)])
  }

  return (
    <>
      <nav className="nav">
        <button className={page === 'mixing' ? 'on' : ''} onClick={() => setPage('mixing')}>
          調配
        </button>
        <button className={page === 'pricelist' ? 'on' : ''} onClick={() => setPage('pricelist')}>
          價目表（{drinks.length}）
        </button>
        <button className={page === 'book' ? 'on' : ''} onClick={() => setPage('book')}>
          配方冊（{book.size}）
        </button>
      </nav>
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
      {page === 'book' && <RecipeBookPage book={book} />}
    </>
  )
}
