import { useState } from 'react'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { DESCRIPTIONS } from '../data/descriptions'
import { PORTION_MULTIPLIER, SUGAR_LEVELS, type Portion, type SugarLevel } from '../data/scoring'
import type { Ingredient, IngredientCategory } from '../data/types'
import {
  DEFAULT_MIX,
  MAX_LEVEL,
  allowedTemperatures,
  availableBaseTeas,
  availableMethods,
  cupCost,
  ingredientCost,
  ingredientLock,
  maxIngredients,
  sanitize,
  toRecipe,
  setMethod,
  setPortion,
  toggleIngredient,
  type MixState,
  type Temperature,
} from '../game/mixing'
import { drinkStats, hasAlcohol } from '../game/scoring'
import type { DistrictId } from '../data/districts'
import { inDistrict } from '../game/mixing'
import { discoverClassic, tasteDrink, type RecipeBook, type TastingOutcome } from '../game/tasting'
import { nameError, suggestedPrice, type Drink } from '../game/drinks'
import { suggestName } from '../game/drinkName'
import { NAME_MAX, PRICE_MAX, PRICE_MIN } from '../data/pricing'
import TastingPanel from './TastingPanel'
import { DrinkCup, IngredientIcon } from './Art'
import './MixingPage.css'

const CATEGORY_LABEL: Record<IngredientCategory, string> = {
  sour_fruit: '酸果',
  sweet_fruit: '甜果',
  melon: '瓜果',
  vegetable: '蔬菜',
  bean_grain: '豆穀',
  seasoning: '調味',
  dairy_egg: '乳蛋',
  topping: '配料',
  nut: '堅果',
  floral_herb: '花草',
  liquor: '酒香',
}

/** 色塊佔位：每個分類一個顏色，之後換成美術圖。 */
const CATEGORY_COLOR: Record<IngredientCategory, string> = {
  sour_fruit: '#e8d44d',
  sweet_fruit: '#f0a050',
  melon: '#8fd18f',
  vegetable: '#6fae5a',
  bean_grain: '#a8745a',
  seasoning: '#c98b4a',
  dairy_egg: '#f1e6d0',
  topping: '#6b5b7a',
  nut: '#b89968',
  floral_herb: '#e59ab5',
  liquor: '#a03a52',
}

const SUGAR_LABEL: Record<SugarLevel, string> = {
  none: '無糖',
  micro: '微糖',
  half: '半糖',
  less: '少糖',
  full: '全糖',
}

const PORTION_LABEL: Record<Portion, string> = { less: '少', normal: '正常', more: '多' }
const TEMP_LABEL: Record<Temperature, string> = { ice: '冰', hot: '熱' }

const STAT_LABEL = [
  ['sweet', '甜'],
  ['sour', '酸'],
  ['bitter', '苦'],
  ['rich', '濃'],
  ['aroma', '香'],
] as const

const CATEGORIES = Object.keys(CATEGORY_LABEL) as IngredientCategory[]

const BASE_BY_ID = new Map(BASE_TEAS.map((t) => [t.id, t]))
const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))

function Swatch({ color, size = 28 }: { color: string; size?: number }) {
  return <span className="swatch" style={{ background: color, width: size, height: size }} aria-hidden />
}

interface Focus {
  title: string
  text: string
  note?: string
}

interface MixingPageProps {
  book: RecipeBook
  onBookChange: (book: RecipeBook) => void
  /** 除錯用的店鋪等級與月份，由 App 持有（價目表共用） */
  level: number
  month: number
  onLevelChange: (level: number) => void
  onMonthChange: (month: number) => void
  drinks: readonly Drink[]
  /** 商店買過的素材（goodsKey）；沒買過的不能用 */
  unlocked: ReadonlySet<string>
  districtId: DistrictId
  /** 儲存到飲料清單；名稱已通過檢查 */
  onSaveDrink: (name: string, price: number, mix: MixState) => void
}

export default function MixingPage({ book, onBookChange, level, month, onLevelChange, onMonthChange, drinks, unlocked, districtId, onSaveDrink }: MixingPageProps) {
  /** null = 玩家沒改過名字，用預設名稱 */
  const [customName, setCustomName] = useState<string | null>(null)
  const [step, setStep] = useState<'pick' | 'taste'>('pick')
  const [priceText, setPriceText] = useState('')
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | undefined>()
  const [mix, setMix] = useState<MixState>(DEFAULT_MIX)
  const [category, setCategory] = useState<IngredientCategory | 'all'>('all')
  const [focus, setFocus] = useState<Focus | undefined>()
  const [outcome, setOutcome] = useState<TastingOutcome | undefined>()
  const [newlyFound, setNewlyFound] = useState(false)

  const taste = () => {
    const out = tasteDrink(toRecipe(mix), Math.random, districtId)
    const found = discoverClassic(book, out.classic)
    if (found.isNew) onBookChange(found.book)
    setOutcome(out)
    setNewlyFound(found.isNew)
  }

  const update = (next: MixState) => setMix(next)
  const changeLevel = (lv: number) => {
    onLevelChange(lv)
    setMix((m) => sanitize(m, lv, month, unlocked))
  }
  const changeMonth = (mo: number) => {
    onMonthChange(mo)
    setMix((m) => sanitize(m, level, mo, unlocked))
  }

  const stats = drinkStats({ baseTeaId: mix.baseTeaId, ingredients: mix.ingredients, sugar: mix.sugar, methodId: mix.methodId })
  const cost = cupCost(mix, month)
  const limit = maxIngredients(level)
  const full = mix.ingredients.length >= limit
  const temps = allowedTemperatures(mix.methodId)
  const shown: Ingredient[] = INGREDIENTS.filter((i) => inDistrict(i, districtId) && (category === 'all' || i.category === category))
  // 現在能用的排前面，不必在一堆未解鎖的材料裡找
  shown.sort((x, y) => Number(ingredientLock(x, level, month, unlocked) !== undefined) - Number(ingredientLock(y, level, month, unlocked) !== undefined))
  const baseTeas = availableBaseTeas(level, unlocked)
  const lockedBaseTeas = BASE_TEAS.filter((t) => !baseTeas.some((b) => b.id === t.id))

  const drinkName = customName ?? suggestName(mix, drinks)
  const price = priceText.trim() === '' ? suggestedPrice(cost) : Number(priceText)
  const save = () => {
    const err = nameError(drinkName, drinks)
    if (err) return setSaveMsg({ ok: false, text: err })
    if (!Number.isFinite(price) || price < PRICE_MIN || price > PRICE_MAX) {
      return setSaveMsg({ ok: false, text: `定價請填 ${PRICE_MIN}–${PRICE_MAX}` })
    }
    onSaveDrink(drinkName, price, mix)
    setSaveMsg({ ok: true, text: `已儲存「${drinkName.trim()}」到飲料清單（尚未上架，到價目表上架）` })
    setCustomName(null)
    setPriceText('')
  }
  const goTaste = () => {
    setSaveMsg(undefined)
    setStep('taste')
    taste()
  }

  const describe = (id: string, title: string, note?: string) =>
    setFocus({ title, text: DESCRIPTIONS[id] ?? '', note })

  const cupView = (
    <>
          <div className="cup" aria-label="杯子">
            <DrinkCup
              mix={mix}
              width={step === 'pick' ? 84 : 150}
              fallback={
                <div className="cup-body">
                  {mix.ingredients.length === 0 && <span className="cup-empty">杯子（佔位）</span>}
                  {mix.ingredients.map((ri) => (
                    <div key={ri.id} className="cup-layer" style={{ background: CATEGORY_COLOR[INGREDIENT_BY_ID.get(ri.id)!.category] }} />
                  ))}
                </div>
              }
            />
            <div className="cup-meta">
              {BASE_BY_ID.get(mix.baseTeaId)?.name}・{TEMP_LABEL[mix.temperature]}・{SUGAR_LABEL[mix.sugar]}
              {hasAlcohol({ baseTeaId: mix.baseTeaId, ingredients: mix.ingredients, sugar: mix.sugar }) && '・含酒'}
            </div>
          </div>
    </>
  )
  const statBars = (
          <div className="stats">
            {STAT_LABEL.map(([k, label]) => (
              <div key={k} className="stat">
                <span className="stat-label">{label}</span>
                <span className="bar">
                  <span className={'bar-fill ' + k} style={{ width: `${stats[k] * 10}%` }} />
                </span>
                <span className="stat-num">{stats[k].toFixed(1)}</span>
              </div>
            ))}
          </div>
  )

  return (
    <div className="mixing">
      <div className="mix-steps">
        <button className={step === 'pick' ? 'on' : ''} onClick={() => setStep('pick')}>① 選材料</button>
        <button className={step === 'taste' ? 'on' : ''} onClick={goTaste}>② 調配試喝</button>
        {import.meta.env.DEV && (
        <div className="debug" title="除錯開關，之後由遊戲狀態取代">
          <span>除錯</span>
          <label>
            店鋪等級
            <select value={level} onChange={(e) => changeLevel(Number(e.target.value))}>
              {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((lv) => (
                <option key={lv} value={lv}>
                  LV{lv}
                </option>
              ))}
            </select>
          </label>
          <label>
            月份
            <select value={month} onChange={(e) => changeMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((mo) => (
                <option key={mo} value={mo}>
                  {mo} 月
                </option>
              ))}
            </select>
          </label>
        </div>
        )}
      </div>

      {step === 'pick' ? (
        <div className="mixing-body">
          <main className="mixing-main">
          <section className="mix-base">
            <h2>茶底</h2>
            <div className="chips">
              {baseTeas.map((t) => (
                <button
                  key={t.id}
                  className={'chip' + (mix.baseTeaId === t.id ? ' on' : '')}
                  onClick={() => update({ ...mix, baseTeaId: t.id })}
                  onMouseEnter={() => describe(t.id, t.name, `每杯成本 $${t.cost}`)}
                  onFocus={() => describe(t.id, t.name, `每杯成本 $${t.cost}`)}
                >
                  <IngredientIcon id={t.id} size={22} fallback={<Swatch color="#c58a3c" size={14} />} />
                  {t.name}
                </button>
              ))}
              {lockedBaseTeas.map((t) => (
                <button key={t.id} className="chip locked" disabled title={t.level > level ? `需要店鋪 LV${t.level}` : `到商店購買（$${t.unlockCost}）`}>
                  {t.name} {t.level > level ? `🔒LV${t.level}` : '🔒未購'}
                </button>
              ))}
            </div>
          </section>

          <section className="mix-ings">
            <h2>
              材料{' '}
              <small>
                已選 {mix.ingredients.length} / {limit}
              </small>
            </h2>
            <div className="chips">
              <button className={'chip' + (category === 'all' ? ' on' : '')} onClick={() => setCategory('all')}>
                全部
              </button>
              {CATEGORIES.map((c) => (
                <button key={c} className={'chip' + (category === c ? ' on' : '')} onClick={() => setCategory(c)}>
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
            <div className="grid">
              {shown.map((ing) => {
                const lock = ingredientLock(ing, level, month, unlocked)
                const picked = mix.ingredients.some((ri) => ri.id === ing.id)
                const peak = ing.peakMonths?.includes(month)
                const disabled = lock !== undefined || (!picked && full)
                const lockText =
                  lock === 'level' ? `需要店鋪 LV${ing.level}` : lock === 'shop' ? `到商店購買（$${ing.unlockCost}）` : lock === 'season' ? '非產季，無法使用' : undefined
                const tags = [
                  ing.seasonMonths ? '季節限定' : '',
                  peak ? '盛產七折' : '',
                  ing.alcohol ? '含酒' : '',
                ].filter(Boolean)
                const note = [`每杯成本 $${ing.cost}`, ...tags, lockText].filter(Boolean).join('・')
                return (
                  <button
                    key={ing.id}
                    className={'card' + (picked ? ' on' : '') + (lock ? ' locked' : '')}
                    disabled={disabled}
                    onClick={() => update(toggleIngredient(mix, ing.id, level))}
                    onMouseEnter={() => describe(ing.id, ing.name, note)}
                    onFocus={() => describe(ing.id, ing.name, note)}
                  >
                    <IngredientIcon id={ing.id} size={36} fallback={<Swatch color={CATEGORY_COLOR[ing.category]} />} />
                    <span className="card-name">{ing.name}</span>
                    <span className="card-tag">
                      {lock === 'level' ? `LV${ing.level}` : lock === 'shop' ? '未購' : lock === 'season' ? '休產' : peak ? '七折' : ing.alcohol ? '酒' : ''}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="row mix-opts">
            <div>
              <h2>糖度</h2>
              <div className="chips">
                {SUGAR_LEVELS.map((s) => (
                  <button key={s} className={'chip' + (mix.sugar === s ? ' on' : '')} onClick={() => update({ ...mix, sugar: s })}>
                    {SUGAR_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h2>冰熱</h2>
              <div className="chips">
                {(['ice', 'hot'] as const).map((t) => (
                  <button
                    key={t}
                    className={'chip' + (mix.temperature === t ? ' on' : '')}
                    disabled={!temps.includes(t)}
                    onClick={() => update({ ...mix, temperature: t })}
                  >
                    {TEMP_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h2>作法</h2>
              <div className="chips">
                {availableMethods(level, unlocked).map((m) => (
                  <button
                    key={m.id}
                    className={'chip' + (mix.methodId === m.id ? ' on' : '')}
                    onClick={() => update(setMethod(mix, m.id))}
                    onMouseEnter={() => describe(m.id, m.name)}
                    onFocus={() => describe(m.id, m.name)}
                  >
                    {m.name}
                  </button>
                ))}
                {METHODS.filter((m) => !availableMethods(level, unlocked).some((a) => a.id === m.id)).map((m) => (
                  <button key={m.id} className="chip locked" disabled title={m.level > level ? `需要店鋪 LV${m.level}` : `到商店購買（$${m.unlockCost}）`}>
                    {m.name} {m.level > level ? `🔒LV${m.level}` : '🔒未購'}
                  </button>
                ))}
              </div>
            </div>
          </section>
          </main>

          <aside className="mixing-side">
          <div className="detail">
            {focus ? (
              <>
                <h3>{focus.title}</h3>
                <p>{focus.text}</p>
                {focus.note && <p className="muted">{focus.note}</p>}
              </>
            ) : (
              <p className="muted">把滑鼠移到茶底、材料或作法上，可以看到說明。</p>
            )}
          </div>
          <div className="mix-now">
            {cupView}
          <div className="picked">
            <h2>已選材料</h2>
            {mix.ingredients.length === 0 && <p className="muted">還沒選材料。</p>}
            {mix.ingredients.map((ri) => {
              const ing = INGREDIENT_BY_ID.get(ri.id)!
              return (
                <div key={ri.id} className="picked-row">
                  <IngredientIcon id={ing.id} size={24} fallback={<Swatch color={CATEGORY_COLOR[ing.category]} size={16} />} />
                  <span className="picked-name">{ing.name}</span>
                  <span className="picked-cost">${ingredientCost(ing, ri.portion, month).toFixed(1)}</span>
                  <span className="portion">
                    {(Object.keys(PORTION_MULTIPLIER) as Portion[]).map((p) => (
                      <button
                        key={p}
                        className={'mini' + (ri.portion === p ? ' on' : '')}
                        onClick={() => update(setPortion(mix, ri.id, p))}
                      >
                        {PORTION_LABEL[p]}
                      </button>
                    ))}
                  </span>
                  <button className="mini" aria-label={`移除${ing.name}`} onClick={() => update(toggleIngredient(mix, ri.id, level))}>
                    ✕
                  </button>
                </div>
              )
            })}
          </div>
          </div>
            <div className="cost">
              每杯成本 <strong>${cost.toFixed(1)}</strong>
            </div>
            <button className="st-primary big" onClick={goTaste}>開始調配 ▶</button>
          </aside>
        </div>
      ) : (
        <div className="taste-page">
          <div className="taste-drink">
            {cupView}
            <div className="taste-recipe">
              {mix.ingredients.map((ri) => (
                <span key={ri.id}>
                  <IngredientIcon id={ri.id} size={22} fallback={null} />
                  {INGREDIENT_BY_ID.get(ri.id)!.name}（{PORTION_LABEL[ri.portion]}）
                </span>
              ))}
            </div>
            {statBars}
          </div>

          <div className="save-box">
            <h2>飲料名稱</h2>
            <input className="save-name" maxLength={NAME_MAX} value={drinkName} onChange={(e) => setCustomName(e.target.value)} />
            <label className="save-price">
              定價 $
              <input
                type="number"
                min={PRICE_MIN}
                max={PRICE_MAX}
                placeholder={String(suggestedPrice(cost))}
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
              />
              <small className="muted">
                成本 ${cost.toFixed(1)}，留空用建議價 ${suggestedPrice(cost)}
              </small>
            </label>
            <button className="st-primary" onClick={save}>
              存進飲料清單
            </button>
            {saveMsg && <p className={saveMsg.ok ? 'save-ok' : 'save-err'}>{saveMsg.text}</p>}
            <button className="back-btn" onClick={() => setStep('pick')}>◀ 回去改材料</button>
          </div>

          <TastingPanel outcome={outcome} newlyFound={newlyFound} onTaste={taste} />
        </div>
      )}
    </div>
  )
}
