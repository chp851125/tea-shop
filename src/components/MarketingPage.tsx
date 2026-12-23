import { useState } from 'react'
import { CLEAN_BASE_DECAY, CLEAN_PER_VISITOR, MAINTENANCE, MARKETING, MAX_MARKETING } from '../data/marketing'
import type { Wallet } from '../game/finance'
import type { EventView } from '../game/events'
import { overuseStrength, planCost, toggleMaintenance, toggleMarketing, type Plan, type PlanResult } from '../game/marketing'
import { Art } from './Art'
import './MarketingPage.css'

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

interface Props {
  plan: Plan
  onChange: (plan: Plan) => void
  cleanliness: number
  wallet: Wallet
  /** 營業中或打烊後鎖定；隔天開店前才能改 */
  locked: boolean
  /** 今天的事件徵兆（開店前）；有的話標出能擋它的維護項目 */
  event?: EventView | null
}

/** 行銷與維護：開店前設定，開店時扣當日費用，營業中不能更改。 */
export default function MarketingPage({ plan, onChange, cleanliness, wallet, locked, event }: Props) {
  const [msg, setMsg] = useState('')
  const cost = planCost(plan)
  const apply = (r: PlanResult) => {
    if (r.ok) {
      setMsg('')
      onChange(r.plan)
    } else setMsg(r.error)
  }

  return (
    <div className="mk-page">
      <h1>行銷與維護</h1>
      <div className="mk-top">
        <span>
          今日費用 <b>{money(cost)}</b>（開店時扣；現金 {money(wallet.cash)}）
        </span>
        <span>
          清潔度 <b>{Math.round(cleanliness)}</b> / 100
          <span className="mk-bar"><i style={{ width: `${cleanliness}%` }} /></span>
        </span>
      </div>
      <div className="dim">
        設定會沿用到你改掉為止。清潔度每天 −{CLEAN_BASE_DECAY}，每位進店客人再 −{CLEAN_PER_VISITOR}，選「清潔」維護才會回升；店鋪升級有清潔度門檻。
      </div>
      {event && (
        <div className={`mk-event ${event.kind}`}>
          <b>
            <Art path={`events/${event.id}`} className="mk-icon" fallback={event.icon} /> 今日事件：{event.name}
          </b>
          　{event.text}
          {event.guards.length > 0 && <div>相關維護：{event.guards.map((g) => `${g.name}${g.on ? ' ✓' : ''}`).join('、')}（卡片上有 ⚡ 標記）</div>}
        </div>
      )}
      {locked && <div className="mk-msg bad">營業中（或今天已打烊）不能更改，進入隔天、開店前才能調整。</div>}
      {msg && <div className="mk-msg bad">{msg}</div>}

      <h2>
        行銷（{plan.marketing.length} / {MAX_MARKETING}）
      </h2>
      <div className="mk-grid">
        {MARKETING.map((m) => {
          const on = plan.marketing.includes(m.id)
          const heat = plan.heat[m.id] ?? 0
          const warn = m.overuse && overuseStrength(heat, m.overuse.heat) > 0
          return (
            <div key={m.id} className={`mk-card${on ? ' on' : ''}`}>
              <div className="mk-name">
                <Art path={`marketing/${m.id}`} className="mk-icon" />
                {m.name} <span className="mk-cost">{money(m.cost)}／日</span>
              </div>
              <div className="mk-line">✔ {m.effect}</div>
              <div className="mk-line">👥 適合：{m.fit}</div>
              <div className="mk-line side">⚠ {m.side}</div>
              {warn && <div className="mk-warn">最近用太常了，副作用已經出現（暫停幾天會慢慢退）。</div>}
              <button disabled={locked} onClick={() => apply(toggleMarketing(plan, m.id))}>
                {on ? '取消' : '選用'}
              </button>
            </div>
          )
        })}
      </div>

      <h2>維護（{plan.maintenance.length} 項，不限數量）</h2>
      <div className="mk-grid">
        {MAINTENANCE.map((m) => {
          const on = plan.maintenance.includes(m.id)
          return (
            <div key={m.id} className={`mk-card${on ? ' on' : ''}${m.ready ? '' : ' off'}`}>
              <div className="mk-name">
                <Art path={`maintenance/${m.id}`} className="mk-icon" />
                {m.name} <span className="mk-cost">{money(m.cost)}／日</span>
                {event?.guards.some((g) => g.id === m.id) && <span title="今天的事件與這項維護有關"> ⚡</span>}
              </div>
              <div className="mk-line">✔ {m.effect}</div>
              <button disabled={locked || (!m.ready && !on)} onClick={() => apply(toggleMaintenance(plan, m.id))}>
                {on ? '取消' : m.ready ? '選用' : '尚未開放'}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
