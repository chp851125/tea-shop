import { useState } from 'react'
import MixingPage from './components/MixingPage'
import RecipeBookPage from './components/RecipeBookPage'
import type { RecipeBook } from './game/tasting'
import './App.css'

type Page = 'mixing' | 'book'

export default function App() {
  const [page, setPage] = useState<Page>('mixing')
  // 配方冊暫存在記憶體；存檔功能做好後再寫入存檔
  const [book, setBook] = useState<RecipeBook>(new Set())
  return (
    <>
      <nav className="nav">
        <button className={page === 'mixing' ? 'on' : ''} onClick={() => setPage('mixing')}>
          調配
        </button>
        <button className={page === 'book' ? 'on' : ''} onClick={() => setPage('book')}>
          配方冊（{book.size}）
        </button>
      </nav>
      {/* 調配頁保持掛載，切頁不會遺失目前的調配 */}
      <div hidden={page !== 'mixing'}>
        <MixingPage book={book} onBookChange={setBook} />
      </div>
      {page === 'book' && <RecipeBookPage book={book} />}
    </>
  )
}
