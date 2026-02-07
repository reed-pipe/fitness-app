/**
 * 常量配置文件
 * 集中管理所有魔法数字和配置常量
 */

// ==================== 时间相关 ====================
const TIME = {
  // 休息计时器选项（秒）
  REST_TIMER_OPTIONS: [60, 90, 120, 180],
  REST_TIMER_DEFAULT: 90,
  
  // 呼吸引导周期（毫秒）
  BREATH_INHALE: 4000,
  BREATH_HOLD: 2000,
  BREATH_EXHALE: 4000,
  
  // 动画时长（毫秒）
  ANIMATION_FAST: 100,
  ANIMATION_NORMAL: 200,
  ANIMATION_SLOW: 300,
  ANIMATION_REFRESH: 800,
  
  // 请求超时（毫秒）
  REQUEST_TIMEOUT: 10000,
  
  // 毫秒转换
  MS_PER_SECOND: 1000,
  MS_PER_MINUTE: 60000,
  MS_PER_HOUR: 3600000,
  MS_PER_DAY: 86400000,
  
  // 秒转换
  SECONDS_PER_MINUTE: 60,
  SECONDS_PER_HOUR: 3600
}

// ==================== 重量相关 ====================
const WEIGHT = {
  // 重量调整步长
  ADJUST_STEP: 2.5,
  ADJUST_STEP_SMALL: 1.25,
  ADJUST_STEP_LARGE: 5,
  
  // 单位
  UNIT_KG: 'KG',
  UNIT_LB: 'LB',
  
  // 换算比例
  KG_TO_LB: 2.20462,
  LB_TO_KG: 0.453592
}

// ==================== 分页相关 ====================
const PAGINATION = {
  DEFAULT_LIMIT: 20,
  HISTORY_LIMIT: 30,
  CALENDAR_HISTORY_LIMIT: 0, // 0 表示全部
  RECENT_WORKOUTS_LIMIT: 5,
  SUGGESTION_SEARCH_LIMIT: 20,
  PROGRESS_HISTORY_LIMIT: 10
}

// ==================== RPE 相关 ====================
const RPE = {
  VALUES: [6, 7, 8, 9, 10],
  MIN: 6,
  MAX: 10,
  LABELS: {
    6: '非常轻松',
    7: '轻松',
    8: '中等',
    9: '困难',
    10: '力竭'
  }
}

// ==================== 训练目标 ====================
const GOALS = {
  WEEKLY_OPTIONS: [2, 3, 4, 5, 6, 7],
  WEEKLY_DEFAULT: 4,
  WEEKLY_MIN: 2,
  WEEKLY_MAX: 7
}

// ==================== 提醒时间 ====================
const REMINDER = {
  TIME_OPTIONS: ['08:00', '12:00', '18:00', '20:00'],
  TIME_LABELS: ['早上 8:00', '中午 12:00', '下午 18:00', '晚上 20:00'],
  DEFAULT_TIME: '18:00'
}

// ==================== 重试配置 ====================
const RETRY = {
  MAX_ATTEMPTS: 3,
  DELAY_BASE: 1000, // 基础延迟（毫秒）
  DELAY_MULTIPLIER: 2 // 指数退避乘数
}

// ==================== 批量操作 ====================
const BATCH = {
  MAX_QUERY_SIZE: 100, // 云数据库单次查询限制
  MAX_WRITE_SIZE: 20   // 云数据库单次写入限制
}

// ==================== 纸屑动画 ====================
const CONFETTI = {
  PARTICLE_COUNT: 50,
  COLORS: ['#FF6B2C', '#FFD93D', '#6BCB77', '#4D96FF', '#FF6B6B', '#C9B1FF'],
  SIZE_MIN: 8,
  SIZE_MAX: 16,
  DURATION_MIN: 2,
  DURATION_MAX: 4
}

// ==================== 1RM 计算 ====================
const ONE_RM = {
  // Epley 公式系数
  EPLEY_COEFFICIENT: 30
}

// ==================== 雷达图 ====================
const RADAR = {
  CENTER_X: 50,
  CENTER_Y: 50,
  MAX_RADIUS: 40,
  MUSCLE_ORDER: ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'],
  MUSCLE_NAMES: {
    chest: '胸',
    back: '背',
    legs: '腿',
    shoulders: '肩',
    arms: '臂',
    core: '核心'
  }
}

// ==================== 分享图片 ====================
const SHARE_IMAGE = {
  WIDTH: 600,
  HEIGHT: 800,
  MAX_EXERCISES: 5
}

// ==================== 星期 ====================
const WEEKDAYS = {
  SHORT: ['日', '一', '二', '三', '四', '五', '六'],
  FULL: ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
}

// ==================== 数据验证规则 ====================
const VALIDATION = {
  WEIGHT: {
    MIN: 0,
    MAX: 1000 // 最大重量 1000kg
  },
  REPS: {
    MIN: 0,
    MAX: 100 // 最大次数 100
  },
  BODY_WEIGHT: {
    MIN: 20,
    MAX: 300 // 体重范围 20-300kg
  },
  MEASUREMENT: {
    MIN: 10,
    MAX: 200 // 围度范围 10-200cm
  },
  NAME: {
    MIN_LENGTH: 1,
    MAX_LENGTH: 50
  }
}

// ==================== 搜索配置 ====================
const SEARCH = {
  DEBOUNCE_DELAY: 300, // 防抖延迟（毫秒）
  MIN_KEYWORD_LENGTH: 1,
  MAX_RESULTS: 50
}

// ==================== 本地存储键 ====================
const STORAGE_KEYS = {
  LOCAL_WORKOUTS: 'local_workouts',
  PENDING_SYNC: 'pending_sync',
  LAST_SYNC_TIME: 'last_sync_time',
  FREQUENT_EXERCISES: 'frequent_exercises',
  RECENT_TEMPLATES: 'recent_templates',
  INCOMPLETE_WORKOUT: 'incomplete_workout'
}

// ==================== 错误消息 ====================
const ERROR_MESSAGES = {
  NETWORK_ERROR: '网络连接失败，请稍后重试',
  TIMEOUT_ERROR: '请求超时，请检查网络连接',
  VALIDATION_ERROR: '数据格式不正确',
  SAVE_FAILED: '保存失败，请重试',
  LOAD_FAILED: '加载失败，请重试',
  DELETE_FAILED: '删除失败，请重试',
  INVALID_WEIGHT: '请输入有效的重量',
  INVALID_REPS: '请输入有效的次数',
  INVALID_NAME: '名称长度应在1-50个字符之间',
  NO_DATA: '暂无数据'
}

// ==================== 成功消息 ====================
const SUCCESS_MESSAGES = {
  SAVED: '保存成功',
  DELETED: '删除成功',
  COPIED: '已复制',
  UPDATED: '更新成功'
}

module.exports = {
  TIME,
  WEIGHT,
  PAGINATION,
  RPE,
  GOALS,
  REMINDER,
  RETRY,
  BATCH,
  CONFETTI,
  ONE_RM,
  RADAR,
  SHARE_IMAGE,
  WEEKDAYS,
  VALIDATION,
  SEARCH,
  STORAGE_KEYS,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES
}
