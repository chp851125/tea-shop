/** 口味偏好五項（0–10）；null 代表「-」，該項不計分。 */
import type { DistrictId } from './districts'

export interface TastePrefs {
  sweet: number | null
  sour: number | null
  bitter: number | null
  rich: number | null
  aroma: number | null
}

export type Gender = 'male' | 'female'

export interface CustomerSegment {
  id: string
  name: string
  /** 固定性別；未指定則每次抽出時男女各半（供日後換立繪） */
  gender?: Gender
  prefs: TastePrefs
  /** 不會點含酒飲料（含試飲員） */
  noAlcohol: boolean
  /** 地區專屬客群：只在這一區出現（含試飲員） */
  district?: DistrictId
}

const p = (
  sweet: number | null,
  sour: number | null,
  bitter: number | null,
  rich: number | null,
  aroma: number | null,
): TastePrefs => ({ sweet, sour, bitter, rich, aroma })

// 喜好順序：甜、酸、苦、濃、香
export const CUSTOMER_SEGMENTS: readonly CustomerSegment[] = [
  { id: 'kid', name: '小朋友', prefs: p(7, 1, 0, 4, 6), noAlcohol: true },
  { id: 'high_schooler', name: '高中生', prefs: p(8, 2, 0, 7, 5), noAlcohol: true },
  { id: 'college_student', name: '大學生', prefs: p(6, 3, 1, 6, 6), noAlcohol: false },
  { id: 'office_worker', name: '上班族', prefs: p(3, 2, 4, 4, 6), noAlcohol: false },
  { id: 'engineer', name: '工程師', prefs: p(4, null, 5, 5, 4), noAlcohol: false },
  { id: 'housewife', name: '主婦', gender: 'female', prefs: p(4, 4, 1, 3, 6), noAlcohol: false },
  { id: 'expectant_mom', name: '孕媽咪', gender: 'female', prefs: p(4, 5, 0, 3, 4), noAlcohol: true },
  { id: 'grandpa', name: '阿公', gender: 'male', prefs: p(3, 1, 4, 4, 5), noAlcohol: false },
  { id: 'grandma', name: '阿嬤', gender: 'female', prefs: p(4, 1, 1, 5, 6), noAlcohol: false },
  { id: 'fitness_coach', name: '健身教練', prefs: p(1, 3, 2, 3, 4), noAlcohol: false },
  { id: 'dieter', name: '減肥中的人', prefs: p(2, 4, 1, 2, 6), noAlcohol: false },
  { id: 'delivery_rider', name: '外送員', prefs: p(6, 4, null, 4, 3), noAlcohol: false },
  { id: 'night_nurse', name: '夜班護理師', prefs: p(5, 2, 3, 5, 7), noAlcohol: false },
  { id: 'ball_uncle', name: '打球大叔', gender: 'male', prefs: p(5, 5, 1, 2, 3), noAlcohol: false },
  { id: 'food_blogger', name: '美食部落客', prefs: p(5, 4, 3, 5, 9), noAlcohol: false },
  { id: 'ant_man', name: '螞蟻人', prefs: p(10, 1, 0, 7, 5), noAlcohol: false },
  { id: 'house_husband', name: '顧家煮夫', gender: 'male', prefs: p(4, 3, 3, 5, 5), noAlcohol: false },
  { id: 'new_dad', name: '新手爸爸', gender: 'male', prefs: p(5, 2, 4, 6, 4), noAlcohol: false },
  { id: 'yoga_auntie', name: '瑜珈阿姨', gender: 'female', prefs: p(2, 3, 1, 2, 7), noAlcohol: false },
  // 文教區專屬（男女各三）
  { id: 'exam_student', name: '考生', gender: 'female', prefs: p(5, 4, 3, 4, 7), noAlcohol: true, district: 'school' },
  { id: 'varsity_player', name: '籃球隊員', gender: 'male', prefs: p(6, 5, 0, 2, 3), noAlcohol: true, district: 'school' },
  { id: 'dance_club', name: '熱舞社員', gender: 'female', prefs: p(8, 4, 0, 5, 8), noAlcohol: true, district: 'school' },
  { id: 'esports_kid', name: '電競社員', gender: 'male', prefs: p(9, 1, 1, 7, 3), noAlcohol: true, district: 'school' },
  { id: 'teacher', name: '班導師', gender: 'female', prefs: p(3, 2, 5, 4, 6), noAlcohol: false, district: 'school' },
  { id: 'pickup_dad', name: '接送爸爸', gender: 'male', prefs: p(3, 3, 2, 3, 4), noAlcohol: false, district: 'school' },
  // 工業區專屬（男女各三）
  { id: 'forklift', name: '堆高機手', gender: 'male', prefs: p(9, 2, 1, 8, 4), noAlcohol: true, district: 'industrial' },
  { id: 'welder', name: '焊接師傅', gender: 'male', prefs: p(7, 7, 1, 5, 4), noAlcohol: false, district: 'industrial' },
  { id: 'trucker', name: '貨車司機', gender: 'male', prefs: p(4, 1, 8, 7, 6), noAlcohol: true, district: 'industrial' },
  { id: 'line_lead', name: '產線班長', gender: 'female', prefs: p(8, 3, 3, 8, 6), noAlcohol: false, district: 'industrial' },
  { id: 'qc', name: '品管員', gender: 'female', prefs: p(4, 4, 6, 6, 8), noAlcohol: false, district: 'industrial' },
  { id: 'canteen', name: '團膳阿姨', gender: 'female', prefs: p(9, 2, 2, 9, 7), noAlcohol: false, district: 'industrial' },
]
