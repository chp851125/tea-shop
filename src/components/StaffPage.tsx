import { STAFF_STATS, STAFF_STAT_NAMES } from '../data/employees'
import { FATIGUE_MAX, POSTS, POST_NAMES, POST_STATS, STAFF_MAX_LEVEL, type PostId } from '../data/staff'
import { isStarter, totalStaffWage, type HiredStaff } from '../game/interview'
import type { ShopState } from '../game/shop'
import { assignPost, crewMods, efficiency, effectiveStats, expToNext, nameOf, onDuty, planDuty, profileOf, setOff, slotsFor, staffBuffs, staffWarnings, statusOf } from '../game/staff'
import { Art } from './Art'
import './StaffPage.css'

interface Props {
  staff: HiredStaff[]
  level: number
  shop: ShopState
  /** 營業中不能調度（今天的班已經排定） */
  locked: boolean
  onChange: (staff: HiredStaff[]) => void
}

const COLORS = ['#d98c3f', '#6aa3c9', '#7bbf6a', '#c97b9c', '#9a85c9', '#c9b24f']
const colorOf = (id: string) => COLORS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]
const STATUS_TEXT = { sick: '生病', off: '排休', tired: '疲累', ok: '正常' } as const

/** 員工：崗位安排、排休、等級、疲勞與生病狀態；顯示今天的排班與各崗位速度。 */
export default function StaffPage({ staff, level, shop, locked, onChange }: Props) {
  const buffs = staffBuffs(shop)
  const duty = planDuty(staff, level, buffs)
  const crew = crewMods(staff, duty, buffs)
  const working = onDuty(duty)
  const warnings = staffWarnings(staff, duty)

  const roleToday = (m: HiredStaff): string => {
    if (m.sickDays > 0) return `生病在家（還要 ${m.sickDays} 天）`
    if (m.off) return '排休'
    const p = POSTS.find((x) => duty.posts[x].includes(m.id))
    if (p) return `${POST_NAMES[p]}${duty.covering.includes(m.id) ? '（替補頂上）' : ''}`
    return '休息（沒被派班）'
  }

  return (
    <div className="sf-page">
      <h1>員工</h1>
      <p className="dim">
        每個崗位依能力決定速度與品質：點單配料看口才、親和；搖杯調味看靈巧、力量；封裝收銀看智力、靈巧；魅力影響招客。
        派到崗位的人缺席（生病、排休）時，由替補頂上；沒有人頂上，該崗位大幅變慢但不停擺。上班會累積疲勞與經驗，休息會恢復；疲勞太高容易生病。
        全店日薪合計 ${totalStaffWage(staff)}，生病、排休、替補都照付。
        {locked ? '（營業中，今天的班已排定，打烊後才能調整。）' : ''}
      </p>
      {warnings.map((w) => (
        <div key={w} className="sf-warn">
          ⚠ {w}
        </div>
      ))}

      <h2>今天的班表</h2>
      <div className="sf-posts">
        {POSTS.map((p) => (
          <div key={p} className={`sf-post${duty.posts[p].length === 0 ? ' vacant' : ''}`}>
            <div className="sf-post-name">{POST_NAMES[p]}</div>
            <div className="sf-sub">
              名額 {Math.min(slotsFor(p, level), staff.filter((m) => m.post === p).length)}／{slotsFor(p, level)}・看{POST_STATS[p].map((k) => STAFF_STAT_NAMES[k]).join('、')}
            </div>
            <div>{duty.posts[p].length === 0 ? <b className="bad">缺人</b> : duty.posts[p].map(nameOf).join('、')}</div>
            <div className="sf-sub">速度 ×{crew.postSpeed[p].toFixed(2)}</div>
          </div>
        ))}
      </div>
      <div className="sf-sub">
        招客魅力 {crew.charm >= 0 ? '+' : ''}
        {crew.charm.toFixed(1)}（上班員工平均魅力與 5 的差）・口味浮動 ×{crew.noiseMult.toFixed(2)}・漏杯機率 ×{crew.leakMult.toFixed(2)}
      </div>

      <h2>全部員工（{staff.length}）</h2>
      <div className="sf-grid">
        {staff.map((m) => {
          const p = profileOf(m.id)
          if (!p) return null
          const st = statusOf(m)
          const eff = effectiveStats(p.stats, buffs)
          const need = expToNext(m.level)
          return (
            <div key={m.id} className={`sf-card ${st}`}>
              <div className="sf-head">
                <Art
                  path={`characters/${m.id}`}
                  alt={p.name}
                  className="sf-portrait"
                  fallback={
                    <div className="sf-portrait" style={{ background: colorOf(m.id) }}>
                      {p.name.slice(-1)}
                    </div>
                  }
                />
                <div>
                  <div className="sf-name">
                    {p.name}
                    {isStarter(m.id) && <span className="sf-tag">基本員工</span>}
                  </div>
                  <div className="sf-sub">
                    熟練 Lv.{m.level}
                    {m.level >= STAFF_MAX_LEVEL ? '（已練滿）' : `（經驗 ${Math.floor(m.exp)}／${need}）`}・日薪 ${m.wage}
                  </div>
                </div>
                <span className={`sf-status ${st}`}>{STATUS_TEXT[st]}</span>
              </div>
              <div className="sf-stats">
                {STAFF_STATS.map((k) => (
                  <span key={k}>
                    {STAFF_STAT_NAMES[k]}
                    <b>{eff[k]}</b>
                    {eff[k] > p.stats[k] && <i>+{eff[k] - p.stats[k]}</i>}
                  </span>
                ))}
              </div>
              <div className="sf-bar" title={`疲勞 ${Math.round(m.fatigue)}／${FATIGUE_MAX}`}>
                <span>疲勞</span>
                <div>
                  <i className={m.fatigue >= 80 ? 'hot' : m.fatigue >= 50 ? 'warm' : ''} style={{ width: `${(m.fatigue / FATIGUE_MAX) * 100}%` }} />
                </div>
                <b>{Math.round(m.fatigue)}</b>
              </div>
              <div className="sf-sub">
                今天：<b>{roleToday(m)}</b>
                {working.has(m.id) && POSTS.map((x) => (duty.posts[x].includes(m.id) ? `・效率 ×${efficiency(m, x, buffs).toFixed(2)}` : ''))}
              </div>
              <div className="sf-actions">
                <select
                  value={m.post ?? ''}
                  disabled={locked}
                  onChange={(e) => onChange(assignPost(staff, m.id, (e.target.value || null) as PostId | null, level))}
                >
                  <option value="">替補</option>
                  {POSTS.map((x) => (
                    <option key={x} value={x}>
                      {POST_NAMES[x]}
                    </option>
                  ))}
                </select>
                <button disabled={locked || m.sickDays > 0} onClick={() => onChange(setOff(staff, m.id, !m.off))}>
                  {m.off ? '取消排休' : '下次營業排休'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
