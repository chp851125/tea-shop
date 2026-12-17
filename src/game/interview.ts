import { EMPLOYEES, FIT_WAGE_MULT, type Employee, type Fit } from '../data/employees'
import { MAX_STAFF } from '../data/recruit'
import { STARTERS, type PostId } from '../data/staff'

// 招聘面試的規則。純函式，與 React 無關。

/** 已錄取的員工：只記 id 與談定的日薪（其餘資料查 EMPLOYEES）。 */
export interface HiredStaff {
  id: string
  /** 談定的日薪 */
  wage: number
  /** 錄取當天（已營業天數） */
  hiredDay: number
  /** 崗位；null = 替補（有人缺席時才上場） */
  post: PostId | null
  /** 熟練等級（1 起算）與目前等級的經驗值 */
  level: number
  exp: number
  /** 疲勞 0–100 */
  fatigue: number
  /** 還要休息幾天（0 = 沒生病；生病時不能上班） */
  sickDays: number
  /** 下一個營業日排休（打烊後自動取消） */
  off: boolean
}

/** 新錄取的員工：1 級、不累、沒生病，先當替補。 */
export function newHired(id: string, wage: number, day: number, post: PostId | null = null): HiredStaff {
  return { id, wage, hiredDay: day, post, level: 1, exp: 0, fatigue: 0, sickDays: 0, off: false }
}

const STARTER_IDS = new Set(STARTERS.map((s) => s.id))
/** 開局的基本員工（不是應徵來的，不佔員工名額、不能解僱）。 */
export const isStarter = (id: string): boolean => STARTER_IDS.has(id)

/** 開局的 3 位基本員工，各在自己的崗位上。 */
export function starterStaff(): HiredStaff[] {
  return STARTERS.map((s) => newHired(s.id, s.wage, 0, s.post))
}

/** 應徵來的員工人數（不含基本員工）；名額上限比的是這個數字。 */
export const hiredCount = (staff: readonly HiredStaff[]): number => staff.filter((s) => !isStarter(s.id)).length

const BY_ID = new Map(EMPLOYEES.map((e) => [e.id, e]))
export const employeeById = (id: string): Employee | undefined => BY_ID.get(id)

/** 可面試的人選：全部 20 位員工扣掉已在職的（解僱後可再次面試）。 */
export function availableApplicants(hired: readonly HiredStaff[]): Employee[] {
  const taken = new Set(hired.map((h) => h.id))
  return EMPLOYEES.filter((e) => !taken.has(e.id))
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
  if (hiredCount(staff) >= MAX_STAFF) return { ok: false, error: `員工名額已滿（最多 ${MAX_STAFF} 位），請先解僱一位` }
  if (!Number.isInteger(wage) || wage < 1) return { ok: false, error: '薪水不正確' }
  return { ok: true, staff: [...staff, newHired(employeeId, wage, day)] }
}

/** 解僱；不在職的 id 原樣回傳，基本員工不能解僱。 */
export function fire(staff: readonly HiredStaff[], employeeId: string): HiredStaff[] {
  if (isStarter(employeeId)) return [...staff]
  return staff.filter((s) => s.id !== employeeId)
}

/** 目前在職員工每日薪水合計（尚未計入每日支出）。 */
export function totalStaffWage(staff: readonly HiredStaff[]): number {
  return staff.reduce((s, h) => s + h.wage, 0)
}
