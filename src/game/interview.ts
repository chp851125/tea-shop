import { EMPLOYEES, FIT_WAGE_MULT, type Employee, type Fit } from '../data/employees'
import { APPLICANTS_PER_DAY, MAX_STAFF } from '../data/recruit'

// 招聘面試的規則。純函式，與 React 無關。

/** 已錄取的員工：只記 id 與談定的日薪（其餘資料查 EMPLOYEES）。 */
export interface HiredStaff {
  id: string
  /** 談定的日薪 */
  wage: number
  /** 錄取當天（已營業天數） */
  hiredDay: number
}

const BY_ID = new Map(EMPLOYEES.map((e) => [e.id, e]))
export const employeeById = (id: string): Employee | undefined => BY_ID.get(id)

/** 可重現的亂數（mulberry32）。 */
function seededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 某一天的應徵者：從 20 位裡依「天數」固定抽出 APPLICANTS_PER_DAY 位（同一天重新整理或讀檔結果一樣），
 * 再排除已在職的。所以錄取一位後，今天的名單只會少一位，不會整批換人。
 */
export function applicantsForDay(day: number, hired: readonly HiredStaff[]): Employee[] {
  const taken = new Set(hired.map((h) => h.id))
  const rng = seededRng(day * 7919 + 13)
  const arr = [...EMPLOYEES]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr.slice(0, APPLICANTS_PER_DAY).filter((e) => !taken.has(e.id))
}

/** 面試結果：問了哪一題、有反問時選了哪個回答、最後要求的日薪。 */
export interface InterviewResult {
  questionIndex: number
  /** 沒有反問時為 undefined */
  optionIndex?: number
  fit?: Fit
  wage: number
}

/** 要求日薪：沒有反問 = 期望薪水；有反問 = 期望薪水 × 回答合不合期望的倍率（四捨五入，至少 1）。 */
export function wageAfter(employee: Employee, fit: Fit | undefined): number {
  const mult = fit === undefined ? 1 : FIT_WAGE_MULT[fit]
  return Math.max(1, Math.round(employee.expectedWage * mult))
}

/** 問一題。有反問時先不結算（回傳 undefined），等玩家選完回答。 */
export function askQuestion(employee: Employee, questionIndex: number): InterviewResult | undefined {
  const q = employee.questions[questionIndex]
  if (!q) return undefined
  return q.counter ? undefined : { questionIndex, wage: wageAfter(employee, undefined) }
}

/** 回答反問，得到面試結果。題目沒有反問或選項不存在時回傳 undefined。 */
export function answerCounter(employee: Employee, questionIndex: number, optionIndex: number): InterviewResult | undefined {
  const opt = employee.questions[questionIndex]?.counter?.options[optionIndex]
  if (!opt) return undefined
  return { questionIndex, optionIndex, fit: opt.fit, wage: wageAfter(employee, opt.fit) }
}

export type HireResult = { ok: true; staff: HiredStaff[] } | { ok: false; error: string }

/** 錄取。已在職、名額已滿、找不到這個人都會失敗。 */
export function hire(staff: readonly HiredStaff[], employeeId: string, wage: number, day: number): HireResult {
  if (!BY_ID.has(employeeId)) return { ok: false, error: '找不到這位應徵者' }
  if (staff.some((s) => s.id === employeeId)) return { ok: false, error: '這位已經在職了' }
  if (staff.length >= MAX_STAFF) return { ok: false, error: `員工名額已滿（最多 ${MAX_STAFF} 位），請先解僱一位` }
  if (!Number.isInteger(wage) || wage < 1) return { ok: false, error: '薪水不正確' }
  return { ok: true, staff: [...staff, { id: employeeId, wage, hiredDay: day }] }
}

/** 解僱；不在職的 id 原樣回傳。 */
export function fire(staff: readonly HiredStaff[], employeeId: string): HiredStaff[] {
  return staff.filter((s) => s.id !== employeeId)
}

/** 目前在職員工每日薪水合計（尚未計入每日支出）。 */
export function totalStaffWage(staff: readonly HiredStaff[]): number {
  return staff.reduce((s, h) => s + h.wage, 0)
}
