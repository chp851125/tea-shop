import { useState } from 'react'
import { DISTRICT_IDS, DISTRICTS, type DistrictId } from '../data/districts'
import { GRAND_REWARD, GRAND_ROUNDS } from '../data/grand'
import { RIVALS } from '../data/honors'
import { isSellable, type Drink } from '../game/drinks'
import { grandWon, judgeRound, recipeKey, standings, type RoundResult } from '../game/grand'
import { rewardText, stampText, type GrandRecord } from '../game/honors'
import './GrandContest.css'

interface Props {
  cleared: readonly DistrictId[]
  record?: GrandRecord
  drinks: readonly Drink[]
  level: number
  month: number
  /** 四回合比完時呼叫一次 */
  onFinish: (results: RoundResult[]) => void
  /** 打開結局與本輪回顧 */
  onShowEnding: () => void
}

const contender = (id: 'player' | DistrictId) => (id === 'player' ? '你' : `${RIVALS[id].icon} ${RIVALS[id].name}`)

function Standings({ results }: { results: RoundResult[] }) {
  return (
    <ol className="gc-standings">
      {standings(results).map((s) => (
        <li key={s.id} className={s.id === 'player' ? 'me' : ''}>
          <span>{contender(s.id)}</span>
          <b>{s.total.toFixed(1)}</b>
        </li>
      ))}
    </ol>
  )
}

function RoundCard({ result }: { result: RoundResult }) {
  const round = GRAND_ROUNDS.find((r) => r.id === result.roundId)!
  return (
    <div className="gc-card">
      <h3>{round.icon} {round.name}：「{result.drinkName}」得 {result.score.toFixed(1)} 分</h3>
      <div className="dim">
        {round.theme.kind !== 'free' && `主題${result.fit ? '符合 ✓' : '不符 ✗'}　`}原創分 {result.original} / 10
      </div>
      {result.judges.map((j) => (
        <div key={j.name} className="gc-judge">
          <span className="gc-face">{j.icon}</span>
          <div>
            <b>{j.name}</b>　{j.score.toFixed(1)} 分
            <div className="dim">「{j.comment}」</div>
          </div>
        </div>
      ))}
      <div className="dim">
        本回合對手：{DISTRICT_IDS.map((id) => `${RIVALS[id].name} ${result.rivals[id]}`).join('、')}
      </div>
    </div>
  )
}

/** 飲料大賽：四區通關後開放；四回合，每回合派一杯（不能重複配方）。比賽進行中的狀態不存檔。 */
export default function GrandContestPage({ cleared, record, drinks, level, month, onFinish, onShowEnding }: Props) {
  const [results, setResults] = useState<RoundResult[] | null>(null)
  const [pick, setPick] = useState('')
  /** 正在看剛比完那一回合的結果 */
  const [reviewing, setReviewing] = useState(false)

  const start = () => {
    setResults([])
    setPick('')
    setReviewing(false)
  }

  const done = results?.length === GRAND_ROUNDS.length
  const round = results && !done ? GRAND_ROUNDS[results.length] : undefined
  const used = new Set(results?.map((r) => r.recipeKey))
  const candidates = drinks.filter((d) => isSellable(d, level, month) && !used.has(recipeKey(d.mix)))
  const chosen = candidates.find((d) => d.id === pick)

  const serve = () => {
    if (!results || !round || !chosen) return
    const next = [...results, judgeRound(round, chosen, Math.random)]
    setResults(next)
    setReviewing(true)
    setPick('')
    if (next.length === GRAND_ROUNDS.length) onFinish(next)
  }

  return (
    <div className="grand-page">
      <h1>🏅 飲料大賽</h1>

      {!results && (
        <>
          <p>四區的對手店全部到齊。比四回合，每回合派出一杯飲料，四回合總分第一名就是冠軍。</p>
          <ul>
            <li>評審只看飲料本身（口味、搭配、主題、原創），不看價格與天氣。</li>
            <li>同一配方只能出賽一次（只改份量、甜度、冰熱仍算同一杯）。</li>
            <li>只能派現在做得出來的飲料（材料已解鎖且在產季）。</li>
            <li>輸了可以一直再挑戰，不收費、不花營業時間。</li>
            <li>第一次奪冠獎勵：{rewardText(GRAND_REWARD)}。</li>
          </ul>
          <div className="gc-rounds">
            {GRAND_ROUNDS.map((r, i) => (
              <div key={r.id} className="gc-card">
                <b>第 {i + 1} 回合 {r.icon} {r.name}</b>
                <div>{r.themeText}</div>
                {r.judges.map((j) => (
                  <div key={j.name} className="dim">{j.icon} {j.name}：{j.hint}</div>
                ))}
              </div>
            ))}
          </div>
          <p>
            {DISTRICT_IDS.map((id) => `${DISTRICTS[id].icon} ${RIVALS[id].name}（${RIVALS[id].owner}）`).join('　')}
          </p>
          {record && (
            <p className="dim">
              已挑戰 {record.attempts} 次、奪冠 {record.wins} 次，最佳總分 {record.bestTotal.toFixed(1)}
              {record.firstWin && `；首次奪冠 ${stampText(record.firstWin)}`}
            </p>
          )}
          {cleared.length === DISTRICT_IDS.length && (
            <button className="st-primary" disabled={drinks.length === 0} onClick={start}>開始挑戰</button>
          )}
          {drinks.length === 0 && <p className="st-warn">這家店還沒有任何飲料，先到調配頁做幾杯再來。</p>}
          {record && record.wins > 0 && <button onClick={onShowEnding}>看結局與本輪回顧</button>}
        </>
      )}

      {results && !reviewing && round && (
        <>
          <div className="gc-card">
            <h2>第 {results.length + 1} / {GRAND_ROUNDS.length} 回合 {round.icon} {round.name}</h2>
            <p>主題：<b>{round.themeText}</b></p>
            {round.judges.map((j) => (
              <div key={j.name} className="dim">{j.icon} {j.name}：{j.hint}</div>
            ))}
          </div>
          {candidates.length === 0 ? (
            <p className="st-warn">沒有還能出賽的飲料。到調配頁多做幾杯不同配方再回來（比賽進度會保留）。</p>
          ) : (
            <div className="gc-drinks">
              {candidates.map((d) => (
                <label key={d.id} className={pick === d.id ? 'on' : ''}>
                  <input type="radio" name="grand-drink" checked={pick === d.id} onChange={() => setPick(d.id)} />
                  <b>{d.name}</b>
                  <span className="dim">{d.mix.temperature === 'ice' ? '冰' : '熱'}</span>
                </label>
              ))}
            </div>
          )}
          <button className="st-primary" disabled={!chosen} onClick={serve}>端上評審桌</button>
          <button onClick={() => setResults(null)}>放棄本次挑戰</button>
          {results.length > 0 && (
            <>
              <h3>目前名次</h3>
              <Standings results={results} />
            </>
          )}
        </>
      )}

      {results && reviewing && results.length > 0 && (
        <>
          <RoundCard result={results[results.length - 1]} />
          <h3>{done ? '最終名次' : '目前名次'}</h3>
          <Standings results={results} />
          {!done && <button className="st-primary" onClick={() => setReviewing(false)}>下一回合</button>}
          {done && grandWon(results) && (
            <>
              <p className="gc-verdict">🎉 你拿下飲料大賽冠軍！</p>
              <button className="st-primary" onClick={() => { setResults(null); onShowEnding() }}>看結局</button>
            </>
          )}
          {done && !grandWon(results) && (
            <>
              <p className="gc-verdict">這次沒能奪冠。調整配方，再來一次。</p>
              <button className="st-primary" onClick={start}>再挑戰</button>
              <button onClick={() => setResults(null)}>回大賽首頁</button>
            </>
          )}
        </>
      )}
    </div>
  )
}
