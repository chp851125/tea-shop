// 客群的營業行為特性（與口味喜好分開放，不動 customers.ts）。

/** 價格敏感度：越大，價格超過參考價時扣得越重（沒列出為 1）。 */
export const PRICE_SENSITIVITY: Readonly<Record<string, number>> = {
  kid: 1.4,
  high_schooler: 1.5,
  college_student: 1.3,
  grandpa: 1.2,
  grandma: 1.2,
  housewife: 1.2,
  delivery_rider: 1.2,
  office_worker: 0.8,
  engineer: 0.8,
  food_blogger: 0.7,
  new_dad: 0.9,
  exam_student: 1.2,
  varsity_player: 1.3,
  dance_club: 1.2,
  esports_kid: 1.3,
  teacher: 0.8,
  pickup_dad: 0.9,
  welder: 0.9,
  trucker: 0.8,
  line_lead: 1.1,
  qc: 0.9,
  canteen: 1.2,
}
