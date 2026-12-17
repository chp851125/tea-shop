import type { SugarLevel } from './scoring'

/** 經典配方：茶底、材料、作法、糖度全部相同即命中（份量、冰熱不限）。 */
export interface ClassicRecipe {
  id: string
  name: string
  /** 解鎖等級：只用此等級（含以下）可取得的茶底、材料、作法 */
  level: number
  baseTeaId: string
  ingredientIds: readonly string[]
  sugar: SugarLevel
  /** 作法 id；省略代表一般 */
  methodId?: string
}

/** 各店鋪等級的材料數上限（LV3 規格未明列，暫與 LV2 相同；LV5 暫與 LV4 相同） */
export const MAX_INGREDIENTS_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 3,
  2: 4,
  3: 4,
  4: 5,
  5: 5,
}

const c = (
  id: string,
  name: string,
  level: number,
  baseTeaId: string,
  ingredientIds: string[],
  sugar: SugarLevel,
  methodId?: string,
): ClassicRecipe => ({ id, name, level, baseTeaId, ingredientIds, sugar, ...(methodId ? { methodId } : {}) })

export const CLASSIC_RECIPES: readonly ClassicRecipe[] = [
  // LV1（25）
  c('c01', '晨露檸檬水', 1, 'water', ['lemon'], 'half'),
  c('c02', '冬瓜檸檬磚', 1, 'water', ['lemon', 'winter_melon_sugar'], 'less'),
  c('c03', '橙光綠茶', 1, 'green_tea', ['orange'], 'less'),
  c('c04', '夏瓜沁涼', 1, 'water', ['watermelon'], 'micro'),
  c('c05', '瓜葡雙拼', 1, 'water', ['watermelon', 'grape'], 'half'),
  c('c06', '芒果涼茶', 1, 'green_tea', ['mango'], 'less'),
  c('c07', '蕉香紅茶', 1, 'black_tea', ['banana'], 'half'),
  c('c08', '青蘋翠綠', 1, 'green_tea', ['green_apple'], 'half'),
  c('c09', '芭樂清露', 1, 'water', ['guava'], 'half'),
  c('c10', '木瓜蔗露', 1, 'water', ['papaya', 'sugarcane'], 'micro'),
  c('c11', '蔗香麥茶', 1, 'barley_tea', ['sugarcane'], 'none'),
  c('c12', '紅豆麥香', 1, 'barley_tea', ['red_bean'], 'half'),
  c('c13', '綠豆消暑湯', 1, 'water', ['mung_bean', 'winter_melon_sugar'], 'less'),
  c('c14', '芋香紅茶', 1, 'black_tea', ['taro'], 'less'),
  c('c15', '可可暖紅', 1, 'black_tea', ['cocoa'], 'half'),
  c('c16', '蛋黃糖茶', 1, 'black_tea', ['egg', 'brown_sugar'], 'less'),
  c('c17', '黑糖焙紅', 1, 'black_tea', ['brown_sugar'], 'full'),
  c('c18', '酵香檸檬', 1, 'water', ['lemon', 'yeast_drink'], 'less'),
  c('c19', '椰果青茶園', 1, 'green_tea', ['nata_de_coco'], 'half'),
  c('c20', '愛玉檸夏', 1, 'water', ['aiyu', 'lemon'], 'less'),
  c('c21', '粉條黑糖茶', 1, 'black_tea', ['starch_noodle', 'brown_sugar'], 'less'),
  c('c22', '楊桃甘蔗汁', 1, 'water', ['starfruit', 'sugarcane'], 'none'),
  c('c23', '葡萄椰果茶', 1, 'green_tea', ['grape', 'nata_de_coco'], 'micro'),
  c('c24', '紅橙蔬果飲', 1, 'water', ['carrot', 'orange', 'green_apple'], 'none'),
  c('c25', '番茄蜜露', 1, 'water', ['tomato', 'winter_melon_sugar'], 'less'),
  // LV2（20）
  c('c26', '蜜檸綠茶', 2, 'green_tea', ['lemon', 'honey'], 'half'),
  c('c27', '百香青翠', 2, 'green_tea', ['passion_fruit'], 'less'),
  c('c28', '梅香綠茶', 2, 'green_tea', ['plum'], 'half'),
  c('c29', '莓紅煉乳', 2, 'water', ['strawberry', 'condensed_milk'], 'less'),
  c('c30', '桂花烏龍韻', 2, 'oolong', ['osmanthus'], 'micro'),
  c('c31', '琥珀波霸牛乳', 2, 'water', ['brown_sugar', 'fresh_milk', 'boba'], 'less'),
  c('c32', '芋香牛乳', 2, 'water', ['taro', 'fresh_milk'], 'less'),
  c('c33', '珠珠奶茶', 2, 'milk_tea', ['tapioca_pearl'], 'half'),
  c('c34', '花生奶茶', 2, 'milk_tea', ['peanut'], 'less'),
  c('c35', '杏仁暖奶茶', 2, 'milk_tea', ['almond'], 'half'),
  c('c36', '鮮奶紅茶', 2, 'black_tea', ['fresh_milk'], 'less'),
  c('c37', '薑蜜暖紅', 2, 'black_tea', ['ginger', 'honey'], 'less'),
  c('c38', '菊蜜清飲', 2, 'water', ['chrysanthemum', 'honey'], 'less'),
  c('c39', '仙草花生牛乳', 2, 'water', ['grass_jelly', 'fresh_milk', 'honey', 'peanut'], 'half'),
  c('c40', '鳳梨青茶', 2, 'qing_tea', ['pineapple'], 'half'),
  c('c41', '莓果烏龍', 2, 'oolong', ['cranberry'], 'half'),
  c('c42', '芋圓雙拼奶茶', 2, 'milk_tea', ['taro_ball', 'boba'], 'less'),
  c('c43', '地瓜黑糖牛乳', 2, 'water', ['sweet_potato_ball', 'fresh_milk', 'brown_sugar'], 'less'),
  c('c44', '寒天百香青', 2, 'qing_tea', ['agar', 'passion_fruit'], 'micro'),
  c('c45', '胚芽蜜牛乳', 2, 'water', ['wheat_germ', 'fresh_milk', 'honey'], 'half'),
  // LV3（18）
  c('c46', '金桔蜜檸', 3, 'water', ['kumquat', 'lemon', 'honey'], 'half'),
  c('c47', '芒果優格飲', 3, 'water', ['mango', 'yogurt'], 'less'),
  c('c48', '荔枝玫瑰綠', 3, 'green_tea', ['lychee', 'rose'], 'less'),
  c('c49', '焦糖布丁奶茶', 3, 'milk_tea', ['caramel', 'pudding'], 'less'),
  c('c50', '烏梅古早露', 3, 'water', ['smoked_plum', 'brown_sugar'], 'less'),
  c('c51', '茉香綠茶', 3, 'green_tea', ['jasmine'], 'micro'),
  c('c52', '洛神蜜飲', 3, 'water', ['roselle', 'honey'], 'less'),
  c('c53', '薄荷檸綠', 3, 'green_tea', ['mint', 'lemon'], 'micro'),
  c('c54', '蜜桃烏龍', 3, 'oolong', ['peach'], 'half'),
  c('c55', '奇異青蘋茶', 3, 'green_tea', ['kiwi', 'green_apple'], 'half'),
  c('c56', '柚蜜綠茶', 3, 'green_tea', ['grapefruit', 'honey'], 'less'),
  c('c57', '藍莓優格露', 3, 'water', ['blueberry', 'yogurt'], 'less'),
  c('c58', '暖心咖啡牛乳', 3, 'coffee', ['fresh_milk'], 'half'),
  c('c59', '焦糖咖啡', 3, 'coffee', ['caramel'], 'less'),
  c('c60', '鐵觀音玫瑰', 3, 'tieguanyin', ['rose'], 'micro'),
  c('c61', '豆花紅豆湯', 3, 'douhua', ['red_bean', 'brown_sugar'], 'less'),
  c('c62', '紅酒莓果', 3, 'water', ['red_wine', 'cranberry', 'blueberry'], 'half'),
  c('c63', '燕麥暖紅茶', 3, 'black_tea', ['oat_milk'], 'half'),
  // LV4（10）
  c('c64', '海鹽西瓜沙', 4, 'water', ['watermelon', 'sea_salt'], 'micro', 'blended'),
  c('c65', '桂圓薑暖茶', 4, 'black_tea', ['longan', 'ginger'], 'less'),
  c('c66', '酪梨蜜牛乳沙', 4, 'water', ['avocado', 'fresh_milk', 'honey'], 'half', 'blended'),
  c('c67', '芒果西米優格沙', 4, 'water', ['mango', 'sago', 'yogurt'], 'less', 'blended'),
  c('c68', '芝麻黑糖牛乳沙', 4, 'water', ['sesame', 'brown_sugar', 'fresh_milk'], 'less', 'blended'),
  c('c69', '黑芝麻奶茶', 4, 'milk_tea', ['sesame', 'brown_sugar'], 'less'),
  c('c70', '香草雪糕紅茶', 4, 'black_tea', ['vanilla', 'ice_cream'], 'half'),
  c('c71', '情人蜜果茶', 4, 'green_tea', ['lovers_fruit', 'honey'], 'less'),
  c('c72', '繽紛果園沙', 4, 'water', ['mango', 'pineapple', 'kiwi', 'passion_fruit', 'banana'], 'half', 'blended'),
  c('c73', '芋圓香草奶霜', 4, 'milk_tea', ['taro', 'taro_ball', 'vanilla', 'brown_sugar', 'ice_cream'], 'less', 'blended'),
  // LV5（7）
  c('c74', '抹茶紅豆雪泡', 5, 'water', ['matcha', 'red_bean'], 'less', 'slush'),
  c('c75', '蘭桂烏龍', 5, 'oolong', ['orchid', 'osmanthus', 'honey'], 'half'),
  c('c76', '雲頂黑糖烏龍', 5, 'oolong', ['cheese_foam', 'brown_sugar'], 'less'),
  c('c77', '醉金桔', 5, 'water', ['brandy', 'kumquat', 'lemon', 'honey'], 'half'),
  c('c78', '莓果蔗香雪泡', 5, 'water', ['blueberry', 'cranberry', 'sugarcane'], 'less', 'slush'),
  c('c79', '抹茶雲頂', 5, 'green_tea', ['matcha', 'cheese_foam'], 'micro'),
  c('c80', '熱帶四重雪泡', 5, 'water', ['mango', 'pineapple', 'passion_fruit', 'nata_de_coco'], 'less', 'slush'),
]
