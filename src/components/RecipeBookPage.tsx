import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { CLASSIC_RECIPES } from '../data/recipes'
import { SUGAR_LEVELS } from '../data/scoring'
import type { RecipeBook } from '../game/tasting'
import './RecipeBookPage.css'

const SUGAR_LABEL: Record<(typeof SUGAR_LEVELS)[number], string> = { none: '無糖', micro: '微糖', half: '半糖', less: '少糖', full: '全糖' }
const BASE = new Map(BASE_TEAS.map((t) => [t.id, t.name]))
const ING = new Map(INGREDIENTS.map((i) => [i.id, i.name]))
const METHOD = new Map(METHODS.map((m) => [m.id, m.name]))

export default function RecipeBookPage({ book }: { book: RecipeBook }) {
  return (
    <div className="rbook">
      <h1>配方冊</h1>
      <p className="muted">
        已發現 {book.size} / {CLASSIC_RECIPES.length} 組經典配方。靠材料說明和客人評語推敲，試喝命中就會記進來。
      </p>
      <div className="rbook-grid">
        {CLASSIC_RECIPES.map((r) => {
          const found = book.has(r.id)
          return (
            <div key={r.id} className={'rbook-card' + (found ? ' found' : '')}>
              <div className="rbook-name">{found ? r.name : '？？？'}</div>
              <div className="rbook-lv">LV{r.level}</div>
              {found && (
                <div className="rbook-detail">
                  {BASE.get(r.baseTeaId)}＋{r.ingredientIds.map((id) => ING.get(id)).join('、')}
                  <br />
                  {SUGAR_LABEL[r.sugar]}
                  {r.methodId && r.methodId !== 'normal' ? `・${METHOD.get(r.methodId)}` : ''}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
