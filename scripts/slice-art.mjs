// 美術合圖去背與切割：讀 art/（原圖保留），輸出到 public/art/<分類>/<id>.webp
// 用法：node scripts/slice-art.mjs
// 合圖內容與順序見 docs/gemini-art-prompts.md；洋紅底 #FF00FF 去背、依空白帶切格、再裁到內容邊界。
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const SRC = 'art'
const OUT = 'public/art'

// ---------- 切割規格（順序 = 由左到右、由上到下） ----------
const ING = [
  ['lemon', 'orange', 'watermelon', 'grape', 'mango', 'banana', 'green_apple', 'guava', 'papaya'],
  ['starfruit', 'sugarcane', 'tomato', 'carrot', 'asparagus', 'red_bean', 'mung_bean', 'taro', 'cocoa'],
  ['winter_melon_sugar', 'egg', 'yeast_drink', 'nata_de_coco', 'aiyu', 'starch_noodle', 'brown_sugar', 'pineapple', 'strawberry'],
  ['passion_fruit', 'plum', 'durian', 'honey', 'condensed_milk', 'tapioca_pearl', 'grass_jelly', 'peanut', 'almond'],
  ['wheat_germ', 'chrysanthemum', 'ginger', 'fresh_milk', 'boba', 'taro_ball', 'sweet_potato_ball', 'agar', 'osmanthus'],
  ['cranberry', 'peach', 'pomegranate', 'kumquat', 'smoked_plum', 'kiwi', 'cantaloupe', 'grapefruit', 'blueberry'],
  ['lychee', 'jasmine', 'roselle', 'mint', 'pudding', 'hot_grass_jelly', 'red_wine', 'oat_milk', 'yogurt'],
  ['aloe', 'caramel', 'rose', 'perfume_lemon', 'dragon_fruit', 'mulberry', 'loquat', 'lovers_fruit', 'avocado'],
  ['longan', 'sago', 'sesame', 'ice_cream', 'sea_salt', 'vanilla', 'matcha', 'orchid', 'brandy'],
  ['garlic', 'cheese_foam', 'water', 'black_tea', 'green_tea', 'milk_tea', 'coffee', 'douhua', 'barley_tea'],
  ['oolong', 'qing_tea', 'tieguanyin'],
  ['marble_soda', 'popping_candy', 'salt_plum', 'maltose'],
]
const CUST = [
  ['kid', 'high_schooler', 'college_student', 'office_worker'],
  ['engineer', 'housewife', 'expectant_mom', 'grandpa'],
  ['grandma', 'fitness_coach', 'dieter', 'delivery_rider'],
  ['night_nurse', 'ball_uncle', 'food_blogger', 'ant_man'],
  ['house_husband', 'new_dad', 'yoga_auntie'],
  ['exam_student', 'varsity_player', 'dance_club', 'esports_kid'],
  ['teacher', 'pickup_dad', 'forklift', 'welder'],
  ['trucker', 'line_lead', 'qc', 'canteen'],
]
/** 背影原圖朝右的客人：切圖時左右翻面，讓所有背影都朝左 */
const FLOP = new Set(['exam_student', 'teacher', 'night_nurse'])
const EMPLOYEES = [
  'lin_xiaotang', 'chen_yaqing', 'huang_meifeng', 'zhang_yutong', 'wu_peishan', 'cai_xinyi', 'xu_jialing', 'zheng_xinyan', 'liu_jingyi', 'qiu_kexin',
  'wang_dawei', 'li_junhong', 'zhao_zhihao', 'sun_bohan', 'zhou_zirui', 'xiao_chengen', 'xie_zonghan', 'hong_haoran', 'zhong_guohua', 'guo_shengwen',
]

/** [來源檔, 輸出資料夾, id 清單, 輸出最長邊, 強制格狀 [欄, 列]（空白帶切不開的合圖）] */
const SHEETS = [
  ...ING.map((ids, i) => [`ingredients-${String(i + 1).padStart(2, '0')}`, 'ingredients', ids, 192]),
  ...CUST.map((ids, i) => [`customers-${String(i + 1).padStart(2, '0')}`, 'customers', ids, 480, i === 2 || i > 4 ? [4, 1] : undefined]),
  ...CUST.map((ids, i) => [`customers-back-${String(i + 1).padStart(2, '0')}`, 'customers-back', ids, 480, i === 2 ? { cuts: [361, 665, 973] } : [ids.length, 1]]),
  ['cups', 'cups', ['tall', 'blended', 'slush', 'hot', 'lid', 'straw'], 384, [6, 1]],
  ['toppings', 'toppings', ['tapioca_pearl', 'boba', 'nata_de_coco', 'grass_jelly', 'pudding', 'red_bean', 'taro_ball', 'sweet_potato_ball', 'cheese_foam'], 256],
  ['equipment-basic', 'equipment', ['mixer-1', 'mixer-2', 'mixer-3', 'shaker-1', 'shaker-2', 'shaker-3', 'sealer-1', 'sealer-2', 'sealer-3', 'register-1', 'register-2', 'register-3'], 256, [3, 4]],
  // 制服人物手臂相連，空白帶切不開：以 1344 寬原圖的人物間隙手動指定切線
  ['uniforms', 'uniforms', ['1', '2', '3', '4', '5'], 480, { cuts: [300, 545, 790, 1030] }],
  ['shops', 'shops', ['1', '2', '3', '4', '5'], 480],
  ['shops-iso', 'shops-iso', ['1', '2', '3', '4', '5'], 480, { cuts: [243, 461, 741, 1032] }],
  ['marketing', 'marketing', ['mascot', 'truck', 'signboard', 'flyer', 'tasting_stall', 'stamp_card'], 256],
  ['items', 'items', ['energy_drink', 'massage_chair', 'cold_medicine', 'lucky_charm', 'staff_snack', 'textbook', 'lucky_cat', 'umbrella'], 192],
  ['items-02', 'items', ['herbal_patch', 'focus_tea', 'charm_balm', 'ice_pack', 'flyer_pack', 'street_banner', 'clean_kit', 'soft_apron', 'silver_bell', 'spa_ticket', 'herbal_tea', 'care_kit'], 192, [4, 3]],
  ['marketing-02', 'marketing', ['half_price', 'discount', 'online_ad', 'influencer', 'sponsor'], 256, [5, 1]],
  ['maintenance', 'maintenance', ['cleaning', 'fire', 'security', 'repair', 'water', 'pest', 'aircon', 'insurance'], 192, [4, 2]],
  ['weather', 'weather', ['sunny', 'cloudy', 'rainy'], 128, [3, 1]],
  ['contests', 'contests', ['service', 'hygiene', 'summer_ice', 'creative', 'winter_hot', 'grand'], 192, [3, 2]],
  ['toolbar', 'ui', ['book', 'marketing', 'interview', 'backpack'], 128, [4, 1]],
  ['events-01', 'events', ['water_outage', 'power_outage', 'price_hike', 'cold_snap', 'heat_wave', 'typhoon', 'inspection', 'fire'], 256, [4, 2]],
  // 這兩張原圖在圖案下方多畫了中文字：只取圖案的高度範圍
  ['events-02', 'events', ['theft', 'breakdown', 'construction', 'influencer_visit', 'tv_interview', 'rude_customer', 'group_order', 'fair'], 256, { cols: 4, rows: [[60, 314], [400, 656]] }],
  ['events-03', 'events', ['food_news', 'rival_sale', 'poach', 'staff_leave', 'school_opening', 'sports_day', 'field_trip', 'health_week'], 256, { cols: 4, rows: [[60, 314], [400, 656]] }],
  ['events-04', 'events', ['club_show', 'rush_order', 'payday', 'air_alert', 'line_stop', 'safety_week'], 256, [4, 2]],
  ['icons', 'ui', ['mix', 'price', 'staff', 'shop', 'settings', 'report', 'save', 'trophy', 'coin'], 128],
]
const BACKGROUNDS = { 'bg-residential-wide': 'residential', 'bg-school-wide': 'school', 'bg-business-wide': 'business', 'bg-industrial-wide': 'industrial' }

// ---------- 去背 ----------
const KEY = [254, 2, 254]
const T0 = 70 // 洋紅度低於此：完全不透明
const T1 = 190 // 高於此：完全透明

/** raw RGB → raw RGBA（洋紅度 = min(r,b) − g；邊緣做反混色去除洋紅暈） */
function keyOut(data, w, h) {
  const out = Buffer.alloc(w * h * 4)
  for (let i = 0, j = 0; i < w * h * 3; i += 3, j += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const m = Math.min(r, b) - g
    const a = m <= T0 ? 1 : m >= T1 ? 0 : (T1 - m) / (T1 - T0)
    let R = r, G = g, B = b
    if (a > 0 && a < 1) {
      R = Math.max(0, Math.min(255, (r - (1 - a) * KEY[0]) / a))
      G = Math.max(0, Math.min(255, (g - (1 - a) * KEY[1]) / a))
      B = Math.max(0, Math.min(255, (b - (1 - a) * KEY[2]) / a))
    }
    out[j] = R; out[j + 1] = G; out[j + 2] = B; out[j + 3] = Math.round(a * 255)
  }
  return out
}

/** 去紫邊的分類：主體本身沒有洋紅色的圖。 */
const DESPILL = new Set(['shops', 'shops-iso', 'customers', 'customers-back', 'uniforms'])

/** 透明邊緣往內 3 px 的殘留洋紅染色改成中性色（細桿子、輪廓線最明顯）。 */
function despillEdges(rgba, w, h) {
  const R = 3
  const alpha = Buffer.alloc(w * h)
  for (let i = 0; i < w * h; i++) alpha[i] = rgba[i * 4 + 3]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = (y * w + x) * 4
    const m = Math.min(rgba[j], rgba[j + 2]) - rgba[j + 1]
    if (alpha[y * w + x] === 0 || m <= 0) continue
    let edge = false
    for (let dy = -R; dy <= R && !edge; dy++) for (let dx = -R; dx <= R; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && alpha[ny * w + nx] < 128) { edge = true; break }
    }
    if (edge) { rgba[j] -= m; rgba[j + 2] -= m }
  }
}

/** 沿一軸找有內容的區段（空白帶 ≥ minGap 才分開）。 */
function segments(counts, minGap) {
  const segs = []
  let start = -1, gap = 0
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > 0) {
      if (start < 0) start = i
      gap = 0
    } else if (start >= 0) {
      gap++
      if (gap >= minGap) { segs.push([start, i - gap + 1]); start = -1; gap = 0 }
    }
  }
  if (start >= 0) segs.push([start, counts.length - gap])
  return segs
}

function splitBoxes(rgba, w, h, minGap) {
  const solid = (x, y) => rgba[(y * w + x) * 4 + 3] > 40
  const rowCount = new Array(h).fill(0)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) rowCount[y]++
  // 忽略雜點：整列少於 3 px 視為空
  const rows = segments(rowCount.map((c) => (c >= 3 ? c : 0)), minGap).filter(([a, b]) => b - a > 12)
  const boxes = []
  for (const [y0, y1] of rows) {
    const colCount = new Array(w).fill(0)
    for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) if (solid(x, y)) colCount[x]++
    for (const [x0, x1] of segments(colCount.map((c) => (c >= 3 ? c : 0)), minGap).filter(([a, b]) => b - a > 12)) {
      boxes.push({ x0, x1, y0, y1 })
    }
  }
  return boxes
}

/** 以格狀切（均分）。 */
function gridBoxes(w, h, cols, rows) {
  const boxes = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    boxes.push({ x0: Math.floor((c * w) / cols), x1: Math.floor(((c + 1) * w) / cols), y0: Math.floor((r * h) / rows), y1: Math.floor(((r + 1) * h) / rows) })
  }
  return boxes
}

/** 清掉裁切範圍內面積小於最大塊 5% 的殘塊（鄰人被切斷的手、雜點）。 */
function dropSpecks(rgba, w, box) {
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0
  const label = new Int32Array(bw * bh).fill(-1)
  const areas = []
  const at = (x, y) => ((box.y0 + y) * w + box.x0 + x) * 4 + 3
  for (let sy = 0; sy < bh; sy++) for (let sx = 0; sx < bw; sx++) {
    if (label[sy * bw + sx] >= 0 || rgba[at(sx, sy)] <= 40) continue
    const id = areas.length
    let n = 0
    const stack = [[sx, sy]]
    label[sy * bw + sx] = id
    while (stack.length) {
      const [x, y] = stack.pop()
      n++
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= bw || ny >= bh || label[ny * bw + nx] >= 0 || rgba[at(nx, ny)] <= 40) continue
        label[ny * bw + nx] = id
        stack.push([nx, ny])
      }
    }
    areas.push(n)
  }
  const max = Math.max(...areas)
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const l = label[y * bw + x]
    if (l >= 0 && areas[l] < max * 0.05) rgba[at(x, y)] = 0
  }
}

async function cropSave(rgba, w, h, box, file, maxSide, clean, flop = false) {
  if (clean) dropSpecks(rgba, w, box)
  const img = sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract({ left: box.x0, top: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0 })
  const trimmed = await img.flop(flop).png().toBuffer()
  await sharp(trimmed)
    .trim({ threshold: 8 })
    .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 95 })
    .toFile(file)
}

let problems = 0
async function main() {
  for (const [name, dir, ids, maxSide, forceGrid] of SHEETS) {
    const src = path.join(SRC, `${name}.webp`)
    if (!fs.existsSync(src)) { console.warn(`略過（沒有原圖）：${src}`); problems++; continue }
    const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const { width: w, height: h } = info
    const rgba = keyOut(data, w, h)
    if (DESPILL.has(dir)) despillEdges(rgba, w, h)
    let boxes, how
    if (forceGrid && forceGrid.cuts) {
      const xs = [0, ...forceGrid.cuts.map((c) => Math.round((c * w) / 1344)), w]
      boxes = xs.slice(0, -1).map((x0, i) => ({ x0, x1: xs[i + 1], y0: 0, y1: h }))
      how = '手動切線'
    } else if (forceGrid && forceGrid.rows) {
      boxes = forceGrid.rows.flatMap(([y0, y1]) => gridBoxes(w, h, forceGrid.cols, 1).map((b) => ({ ...b, y0, y1 })))
      how = '指定列高'
    } else if (forceGrid && forceGrid[1] === 1) {
      // 單列合圖：整張當一列，只沿欄方向找空白帶（避開殘留雜點造成的假分列）；數量不符才退回均分
      const colCount = new Array(w).fill(0)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 40) colCount[x]++
      const segs = segments(colCount.map((c) => (c >= 3 ? c : 0)), 10).filter(([a, b]) => b - a > 12)
      if (segs.length === ids.length) {
        boxes = segs.map(([x0, x1]) => ({ x0, x1, y0: 0, y1: h }))
        how = '單列空白帶'
      } else {
        console.warn(`  ⚠ ${name}：單列切出 ${segs.length} 塊，改用均分格狀`)
        boxes = gridBoxes(w, h, forceGrid[0], 1)
        how = '均分格狀'
      }
    } else if (forceGrid) {
      boxes = gridBoxes(w, h, forceGrid[0], forceGrid[1])
      how = `格狀 ${forceGrid[0]}×${forceGrid[1]}`
    } else {
      boxes = splitBoxes(rgba, w, h, 14)
      how = '空白帶'
      if (boxes.length !== ids.length) {
        console.warn(`  ⚠ ${name}：空白帶切出 ${boxes.length} 塊，預期 ${ids.length}，請改用 forceGrid`)
        problems++
        continue
      }
    }
    fs.mkdirSync(path.join(OUT, dir), { recursive: true })
    for (let i = 0; i < ids.length; i++) await cropSave(rgba, w, h, boxes[i], path.join(OUT, dir, `${ids[i]}.webp`), maxSide, Boolean(forceGrid && forceGrid.cuts), dir === 'customers-back' && FLOP.has(ids[i]))
    console.log(`${name} → ${dir}/ ${ids.length} 張（${how}）`)
  }
  // 員工立繪（單張）
  fs.mkdirSync(path.join(OUT, 'characters'), { recursive: true })
  for (const id of EMPLOYEES) {
    const src = path.join(SRC, `${id}.webp`)
    if (!fs.existsSync(src)) { console.warn(`略過（沒有原圖）：${src}`); problems++; continue }
    const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const rgba = keyOut(data, info.width, info.height)
    await cropSave(rgba, info.width, info.height, { x0: 0, x1: info.width, y0: 0, y1: info.height }, path.join(OUT, 'characters', `${id}.webp`), 512)
  }
  console.log(`characters/ ${EMPLOYEES.length} 張`)
  // 背景（不去背，直接轉存）
  fs.mkdirSync(path.join(OUT, 'backgrounds'), { recursive: true })
  for (const [file, id] of Object.entries(BACKGROUNDS)) {
    await sharp(path.join(SRC, `${file}.webp`)).resize({ width: 1344, withoutEnlargement: true }).webp({ quality: 85 }).toFile(path.join(OUT, 'backgrounds', `${id}.webp`))
  }
  console.log(`backgrounds/ ${Object.keys(BACKGROUNDS).length} 張`)
  if (problems) console.warn(`有 ${problems} 個問題，請檢查`)
}
main()
