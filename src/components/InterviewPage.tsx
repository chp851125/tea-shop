import { useState } from 'react'
import { STAFF_STATS, STAFF_STAT_NAMES, type Employee } from '../data/employees'
import { MAX_STAFF } from '../data/recruit'
import {
  answerCounter,
  availableApplicants,
  askQuestion,
  employeeById,
  fire,
  hire,
  hiredCount,
  isStarter,
  totalStaffWage,
  wageAfter,
  type HiredStaff,
  type InterviewResult,
} from '../game/interview'
import ConfirmDialog from './ConfirmDialog'
import { Art } from './Art'
import './InterviewPage.css'

interface Props {
  staff: HiredStaff[]
  /** 已營業天數（錄取當天記錄用） */
  day: number
  onChange: (staff: HiredStaff[]) => void
}

/** 面試進度：問了第幾題；有反問時，選了第幾個回答。 */
interface Progress {
  q: number
  opt?: number
}

const COLORS = ['#d98c3f', '#6aa3c9', '#7bbf6a', '#c97b9c', '#9a85c9', '#c9b24f']
const colorOf = (id: string) => COLORS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]

function Stats({ e }: { e: Employee }) {
  return (
    <div className="iv-stats">
      {STAFF_STATS.map((k) => (
        <span key={k} className="iv-stat">
          {STAFF_STAT_NAMES[k]}
          <b>{e.stats[k]}</b>
        </span>
      ))}
    </div>
  )
}

function Head({ e, sub }: { e: Employee; sub: string }) {
  return (
    <div className="iv-head">
      {/* 立繪先用色塊佔位 */}
      <Art
        path={`characters/${e.id}`}
        alt={e.name}
        className="iv-portrait"
        fallback={
          <div className="iv-portrait" style={{ background: colorOf(e.id) }}>
            {e.name.slice(-1)}
          </div>
        }
      />
      <div>
        <div className="iv-name">{e.name}</div>
        <div className="iv-sub">
          {e.gender === 'female' ? '女' : '男'}・{e.age} 歲・{sub}
        </div>
      </div>
    </div>
  )
}

/** 招聘：可面試的人選、面試、錄取；已錄取員工可解僱。 */
export default function InterviewPage({ staff, day, onChange }: Props) {
  const [progress, setProgress] = useState<Record<string, Progress>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | undefined>()
  const [firing, setFiring] = useState<string | undefined>()

  const applicants = availableApplicants(staff)
  const hired = staff.filter((h) => !isStarter(h.id))
  const full = hiredCount(staff) >= MAX_STAFF

  const resultOf = (e: Employee): InterviewResult | undefined => {
    const p = progress[e.id]
    if (!p) return undefined
    return p.opt === undefined ? askQuestion(e, p.q) : answerCounter(e, p.q, p.opt)
  }

  const doHire = (e: Employee, wage: number) => {
    const r = hire(staff, e.id, wage, day)
    if (r.ok) {
      onChange(r.staff)
      setMsg({ ok: true, text: `已錄取「${e.name}」，日薪 $${wage}` })
    } else setMsg({ ok: false, text: r.error })
  }

  const firingEmp = firing ? employeeById(firing) : undefined

  return (
    <div className="iv-page">
      <h1>招聘</h1>
      <p className="dim">
        所有人選都可以直接面試。每位只能從 3 個問題挑 1 個問；有些人會反問你，回答合不合他的期望，會影響他要求的薪水。
        員工名額 {hired.length}／{MAX_STAFF}（開局的 3 位基本員工不佔名額），全店在職日薪合計 ${totalStaffWage(staff)}，每天開店結算時扣除，生病、排休、替補都照付。錄取後到「員工」頁安排崗位。
      </p>
      {msg && <div className={msg.ok ? 'iv-msg ok' : 'iv-msg bad'}>{msg.text}</div>}

      <h2>可面試的人選</h2>
      {applicants.length === 0 ? (
        <p className="dim">所有人都已錄取。</p>
      ) : (
        <div className="iv-grid">
          {applicants.map((e) => {
            const p = progress[e.id]
            const q = p ? e.questions[p.q] : undefined
            const result = resultOf(e)
            const waitingCounter = p !== undefined && q?.counter !== undefined && p.opt === undefined
            return (
              <div key={e.id} className="iv-card">
                <Head e={e} sub={e.personality} />
                <div className="iv-bio">{e.background}</div>
                <Stats e={e} />
                <div className="iv-wage">
                  期望日薪 ${e.expectedWage}
                  {result && (
                    <>
                      　→　面試後要求 <em>${result.wage}</em>
                    </>
                  )}
                </div>

                {!p && (
                  <div className="iv-opts">
                    <div className="iv-sub">選 1 題來問：</div>
                    {e.questions.map((qq, i) => (
                      <button key={qq.id} className="alt" onClick={() => setProgress((m) => ({ ...m, [e.id]: { q: i } }))}>
                        {qq.ask}
                      </button>
                    ))}
                  </div>
                )}

                {p && q && (
                  <div className="iv-talk">
                    <div className="me">你：{q.ask}</div>
                    <div>{e.name}：{q.reply}</div>
                    {q.counter && (
                      <>
                        <div style={{ marginTop: 6 }}>
                          {e.name}反問：{q.counter.ask}
                        </div>
                        {p.opt !== undefined && <div className="me">你：{q.counter.options[p.opt].text}</div>}
                      </>
                    )}
                  </div>
                )}

                {waitingCounter && q?.counter && (
                  <div className="iv-opts">
                    <div className="iv-sub">你要怎麼回答？</div>
                    {q.counter.options.map((o, i) => (
                      <button key={i} className="alt" onClick={() => setProgress((m) => ({ ...m, [e.id]: { q: p.q, opt: i } }))}>
                        {o.text}
                      </button>
                    ))}
                  </div>
                )}

                <div className="iv-actions">
                  <button disabled={!result || full} title={full ? '員工名額已滿' : !result ? '請先面試' : ''} onClick={() => result && doHire(e, result.wage)}>
                    錄取{result ? `（日薪 $${result.wage}）` : ''}
                  </button>
                  {p && (
                    <button
                      className="alt"
                      onClick={() =>
                        setProgress((m) => {
                          const { [e.id]: _, ...rest } = m
                          return rest
                        })
                      }
                    >
                      重新面試
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <h2>在職員工</h2>
      {hired.length === 0 ? (
        <p className="dim">還沒有錄取任何員工。</p>
      ) : (
        <div className="iv-grid">
          {hired.map((h) => {
            const e = employeeById(h.id)
            if (!e) return null
            return (
              <div key={h.id} className="iv-card">
                <Head e={e} sub={`第 ${h.hiredDay + 1} 天錄取`} />
                <Stats e={e} />
                <div className="iv-wage">
                  日薪 <em>${h.wage}</em>（期望 ${wageAfter(e, undefined)}）
                </div>
                <button className="danger" onClick={() => setFiring(h.id)}>
                  解僱
                </button>
              </div>
            )
          })}
        </div>
      )}

      {firingEmp && (
        <ConfirmDialog
          title="解僱員工"
          message={`確定要解僱「${firingEmp.name}」嗎？之後可以再面試他，但要重新談薪水。`}
          confirmText="解僱"
          onCancel={() => setFiring(undefined)}
          onConfirm={() => {
            onChange(fire(staff, firingEmp.id))
            setMsg({ ok: true, text: `已解僱「${firingEmp.name}」` })
            setFiring(undefined)
          }}
        />
      )}
    </div>
  )
}
