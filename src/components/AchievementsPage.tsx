import { useState } from 'react'
import { DISTRICTS, START_DISTRICT, type DistrictId } from '../data/districts'
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS } from '../data/achievements'
import { ANNUAL_NAMES, CONTESTS, MONTH_FIRST_REWARD, RIVALS, type AnnualId } from '../data/honors'
import { achievementCounts, rewardText, ruleProgress, snapshotOf, stampText, yearOf, type ContestResult, type HonorState } from '../game/honors'
import type { HiredStaff } from '../game/interview'
import type { DayRecord } from '../game/report'
import { Art } from './Art'
import './AchievementsPage.css'

interface Props {
  districtId: DistrictId
  cleared: readonly DistrictId[]
  honors: HonorState
  history: readonly DayRecord[]
  level: number
  fame: number
  reputation: number
  bookSize: number
  staff: readonly HiredStaff[]
}

type Tab = 'achievements' | 'board' | 'contests'

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const monthsText = (months: readonly number[]) => months.join('、') + ' 月'

function Results({ list }: { list: ContestResult[] }) {
  if (list.length === 0) return <div className="dim">還沒有紀錄。</div>
  return (
    <ul className="ac-results">
      {[...list].reverse().map((r, i) => (
        <li key={i} className={r.won ? 'won' : ''}>
          <b>第 {r.year} 年</b> {r.won ? '🏅 得獎' : '未得獎'}　<span className="dim">{stampText(r.stamp)}</span>
          <div>{r.note}</div>
        </li>
      ))}
    </ul>
  )
}

/** 成就、月排行、比賽與年度獎。 */
export default function AchievementsPage({ districtId, cleared, honors, history, level, fame, reputation, bookSize, staff }: Props) {
  const [tab, setTab] = useState<Tab>('achievements')
  const snap = snapshotOf(honors, { districtId, cleared, history, staff, level, fame, reputation, bookSize })
  const counts = achievementCounts(honors)
  const lockedCount = ACHIEVEMENTS.filter((a) => a.locked).length
  const rival = RIVALS[districtId]
  const boards = [...honors.boards].reverse()

  return (
    <div className="ach-page">
      <h1>成就與榮譽</h1>
      <div className="ac-tabs">
        <button className={tab === 'achievements' ? 'on' : ''} onClick={() => setTab('achievements')}>成就（{counts.done}/{counts.open}）</button>
        <button className={tab === 'board' ? 'on' : ''} onClick={() => setTab('board')}>月排行</button>
        <button className={tab === 'contests' ? 'on' : ''} onClick={() => setTab('contests')}>比賽與年度獎</button>
      </div>

      {tab === 'achievements' && (
        <>
          <p className="dim">
            已達成 {counts.done} / {counts.open} 項{lockedCount > 0 ? `；另有 ${lockedCount} 項尚未開放（🔒）` : ''}。成就記錄隨存檔保存。
          </p>
          {ACHIEVEMENT_GROUPS.map((g) => (
            <section key={g}>
              <h3>{g}</h3>
              <div className="ac-grid">
                {ACHIEVEMENTS.filter((a) => a.group === g).map((a) => {
                  const at = honors.unlocked[a.id]
                  const p = at || a.locked ? null : ruleProgress(a.rule, snap)
                  return (
                    <div key={a.id} className={`ac-card ${at ? 'done' : ''} ${a.locked ? 'locked' : ''}`}>
                      <div className="ac-icon">{a.locked ? '🔒' : a.icon}</div>
                      <div className="ac-body">
                        <b>{a.name}</b>
                        <div className="ac-desc">{a.desc}</div>
                        {at && <div className="ac-date">✓ 達成於 {stampText(at)}</div>}
                        {a.locked && <div className="ac-lock">{a.locked}</div>}
                        {p && (
                          <div className="ac-prog">
                            <span className="ac-bar"><i style={{ width: `${Math.min(100, (p.cur / p.target) * 100)}%` }} /></span>
                            <span>{Math.floor(Math.min(p.cur, p.target)).toLocaleString('en-US')} / {p.target.toLocaleString('en-US')}</span>
                          </div>
                        )}
                        {!at && !a.locked && !p && <div className="dim">尚未達成</div>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </>
      )}

      {tab === 'board' && (
        <>
          <div className="ac-rival">
            <div className="ac-icon">{rival.icon}</div>
            <div>
              <b>對手店：{rival.name}</b>（老闆 {rival.owner}）
              <div className="dim">{rival.blurb}</div>
              <div className="dim">
                每月底以營業額與對手比名次；第一名獎勵 {rewardText(MONTH_FIRST_REWARD)}（依店鋪等級放大）。目前連續第一 {honors.streak} 個月，最長 {honors.bestStreak} 個月。
              </div>
            </div>
          </div>
          {boards.length === 0 ? (
            <p className="dim">還沒有月排行。每個遊戲月結束（月底最後一天打烊）時會結算，當月至少營業 14 天才列入。</p>
          ) : (
            <table className="ac-table">
              <thead>
                <tr><th>月份</th><th>名次</th><th>你的營業額</th><th>對手營業額</th><th>你／對手 杯數</th><th>你／對手 評價</th><th>客訴</th></tr>
              </thead>
              <tbody>
                {boards.map((b, i) => (
                  <tr key={i} className={b.rank === 1 ? 'first' : ''}>
                    <td>{DISTRICTS[b.district ?? START_DISTRICT].name} 第 {yearOf(b.monthIndex)} 年 {b.month} 月</td>
                    <td>{b.rank === 1 ? '🥇 第 1' : '🥈 第 2'}</td>
                    <td>{money(b.player.revenue)}</td>
                    <td>{money(b.rival.revenue)}</td>
                    <td>{b.player.cups} / {b.rival.cups}</td>
                    <td>{b.player.avg.toFixed(1)} / {b.rival.avg.toFixed(1)}</td>
                    <td>{b.complaints ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {tab === 'contests' && (
        <>
          <p className="dim">比賽在評比期間的最後一個月月底結算，對手是「{rival.name}」，對手的分數每年會進步。年度獎在每年 12 月底頒發（當年至少營業 150 天）。</p>
          <h3>比賽</h3>
          <div className="ac-contests">
            {CONTESTS.map((c) => (
              <div key={c.id} className="ac-contest">
                <h4><Art path={`contests/${c.id}`} className="ac-cup" fallback={c.icon} /> {c.name}</h4>
                <div className="dim">評比期間 {monthsText(c.months)}，{c.months[c.months.length - 1]} 月底結算</div>
                <div>{c.desc}</div>
                <div className="dim">冠軍 {rewardText(c.champion)}；亞軍 {rewardText(c.runnerUp)}</div>
                <Results list={honors.results.filter((r) => r.kind === 'contest' && r.id === c.id)} />
              </div>
            ))}
          </div>
          <h3>年度獎（12 月底）</h3>
          <div className="ac-contests">
            {(Object.keys(ANNUAL_NAMES) as AnnualId[]).map((id) => (
              <div key={id} className="ac-contest">
                <h4>{ANNUAL_NAMES[id].icon} {ANNUAL_NAMES[id].name}</h4>
                <div>{ANNUAL_DESC[id]}</div>
                <Results list={honors.results.filter((r) => r.kind === 'annual' && r.id === id)} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

const ANNUAL_DESC: Record<AnnualId, string> = {
  popular: '當年賣最多杯的飲料（至少 200 杯）。',
  bestStaff: '熟練等級最高的員工（至少 3 級）。',
  magazine: '當年平均 7.5 分以上、年底口碑 60、知名度 150、賣出 300 杯以上。',
  bestShop: '與對手店比當年營業額、平均評價、年底口碑，贏兩項以上。',
}
