/**
 * 铁血训练 - 工具函数库
 * 集中管理所有公共工具函数，减少代码重复
 */

const { TIME, WEIGHT, VALIDATION, ONE_RM, WEEKDAYS, SEARCH } = require('./constants')

// ==================== 日期格式化 ====================

/**
 * 格式化日期为 M.D 格式
 * @param {string|Date} dateStr - 日期字符串或 Date 对象
 * @returns {string} 格式化后的日期 如 "1.15"
 */
function formatDate(dateStr) {
  const date = new Date(dateStr)
  const month = date.getMonth() + 1
  const day = date.getDate()
  return `${month}.${day}`
}

/**
 * 格式化日期为 YYYY.M.D 周X 格式
 * @param {string|Date} dateStr - 日期字符串或 Date 对象
 * @returns {string} 格式化后的日期 如 "2024.1.15 周一"
 */
function formatDateFull(dateStr) {
  const date = new Date(dateStr)
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const weekDay = WEEKDAYS.FULL[date.getDay()]
  return `${year}.${month}.${day} ${weekDay}`
}

/**
 * 格式化日期为 M月D日 格式
 * @param {string|Date} dateStr - 日期字符串或 Date 对象
 * @returns {string} 格式化后的日期 如 "1月15日"
 */
function formatDateChinese(dateStr) {
  const date = new Date(dateStr)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

/**
 * 格式化日期为 YYYY-MM-DD 格式（用于数据存储）
 * @param {Date} date - Date 对象
 * @returns {string} 格式化后的日期 如 "2024-01-15"
 */
function formatDateISO(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * 获取今天的日期范围（用于数据库查询）
 * @returns {Object} { start: Date, end: Date }
 */
function getTodayRange() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return { start: today, end: tomorrow }
}

/**
 * 获取本周的日期范围
 * @returns {Object} { start: Date, end: Date }
 */
function getWeekRange() {
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - now.getDay())
  weekStart.setHours(0, 0, 0, 0)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekStart.getDate() + 7)
  return { start: weekStart, end: weekEnd }
}

/**
 * 获取本月的日期范围
 * @returns {Object} { start: Date, end: Date }
 */
function getMonthRange() {
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  return { start: monthStart, end: monthEnd }
}

/**
 * 计算两个日期之间的天数
 * @param {Date} date1
 * @param {Date} date2
 * @returns {number} 天数差
 */
function daysBetween(date1, date2) {
  const oneDay = TIME.MS_PER_DAY
  return Math.floor(Math.abs(date2 - date1) / oneDay)
}

// ==================== 时间格式化 ====================

/**
 * 格式化秒数为 MM:SS 格式
 * @param {number} seconds - 秒数
 * @returns {string} 格式化后的时间 如 "05:30"
 */
function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

/**
 * 格式化秒数为 Xh Xm 格式
 * @param {number} seconds - 秒数
 * @returns {string} 格式化后的时间 如 "1h 30m"
 */
function formatDurationText(seconds) {
  const hours = Math.floor(seconds / TIME.SECONDS_PER_HOUR)
  const mins = Math.floor((seconds % TIME.SECONDS_PER_HOUR) / TIME.SECONDS_PER_MINUTE)

  if (hours > 0) {
    return `${hours}h ${mins}m`
  }
  return `${mins}m`
}

/**
 * 格式化秒数为中文描述
 * @param {number} seconds - 秒数
 * @returns {string} 格式化后的时间 如 "1小时30分钟"
 */
function formatDurationChinese(seconds) {
  const hours = Math.floor(seconds / TIME.SECONDS_PER_HOUR)
  const mins = Math.floor((seconds % TIME.SECONDS_PER_HOUR) / TIME.SECONDS_PER_MINUTE)

  if (hours > 0) {
    return mins > 0 ? `${hours}小时${mins}分钟` : `${hours}小时`
  }
  return `${mins}分钟`
}

// ==================== 重量格式化 ====================

/**
 * 格式化重量显示（去除不必要的小数）
 * @param {number} weight - 重量值
 * @returns {string} 格式化后的重量
 */
function formatWeight(weight) {
  if (weight === null || weight === undefined || isNaN(weight)) {
    return '0'
  }
  return weight % 1 === 0 ? weight.toString() : weight.toFixed(1)
}

/**
 * 格式化容量显示（自动选择单位）
 * @param {number} volume - 容量值（kg）
 * @returns {string} 格式化后的容量 如 "12.5k" 或 "500"
 */
function formatVolume(volume) {
  if (volume >= 1000) {
    const k = volume / 1000
    return k % 1 === 0 ? `${k}k` : `${k.toFixed(1)}k`
  }
  return volume.toString()
}

/**
 * 安全的重量调整（避免浮点数精度问题）
 * @param {number} currentWeight - 当前重量
 * @param {number} delta - 调整值
 * @returns {number} 调整后的重量
 */
function adjustWeight(currentWeight, delta) {
  const newWeight = Math.max(0, currentWeight + delta)
  return parseFloat(newWeight.toFixed(1))
}

/**
 * 重量单位转换
 * @param {number} value - 重量值
 * @param {string} from - 源单位 'KG' | 'LB'
 * @param {string} to - 目标单位 'KG' | 'LB'
 * @returns {number} 转换后的重量
 */
function convertWeight(value, from, to) {
  if (from === to) return value
  if (from === 'KG' && to === 'LB') {
    return parseFloat((value * WEIGHT.KG_TO_LB).toFixed(1))
  }
  if (from === 'LB' && to === 'KG') {
    return parseFloat((value * WEIGHT.LB_TO_KG).toFixed(1))
  }
  return value
}

// ==================== 训练统计计算 ====================

/**
 * 计算训练统计数据（通用方法，避免重复代码）
 * @param {Array} exercises - 动作数组
 * @param {Object} options - 可选配置 { excludeWarmup: boolean }
 * @returns {Object} { totalSets, totalVolume, totalReps }
 */
function calculateWorkoutStats(exercises, options = {}) {
  const { excludeWarmup = false } = options
  let totalSets = 0
  let totalVolume = 0
  let totalReps = 0

  exercises?.forEach(ex => {
    ex.sets?.forEach(set => {
      if (excludeWarmup && set.isWarmup) return
      if (!set.completed && set.completed !== undefined) return

      totalSets++
      totalReps += (set.reps || 0)
      totalVolume += (set.weight || 0) * (set.reps || 0)
    })
  })

  return { totalSets, totalVolume, totalReps }
}

/**
 * 计算多个训练的统计汇总
 * @param {Array} workouts - 训练记录数组
 * @returns {Object} { totalSets, totalVolume, musclesWorked }
 */
function calculateMultiWorkoutStats(workouts) {
  let totalSets = 0
  let totalVolume = 0
  const musclesWorked = new Set()

  workouts?.forEach(workout => {
    workout.exercises?.forEach(ex => {
      if (ex.muscle) musclesWorked.add(ex.muscle)
      ex.sets?.forEach(set => {
        totalSets++
        totalVolume += (set.weight || 0) * (set.reps || 0)
      })
    })
  })

  return {
    totalSets,
    totalVolume,
    musclesWorked: Array.from(musclesWorked)
  }
}

/**
 * 计算估算 1RM（Epley 公式）
 * @param {number} weight - 重量
 * @param {number} reps - 次数
 * @returns {number} 估算的 1RM
 */
function calculate1RM(weight, reps) {
  if (!weight || !reps || reps <= 0) return 0
  if (reps === 1) return weight
  return Math.round(weight * (1 + reps / ONE_RM.EPLEY_COEFFICIENT))
}

/**
 * 获取动作的最大重量和最佳组
 * @param {Array} sets - 组数组
 * @returns {Object} { maxWeight, maxVolume, bestSet }
 */
function getExerciseBests(sets) {
  let maxWeight = 0
  let maxVolume = 0
  let bestSet = null

  sets?.forEach(set => {
    if (set.isWarmup) return

    const weight = set.weight || 0
    const volume = weight * (set.reps || 0)

    if (weight > maxWeight) {
      maxWeight = weight
    }
    if (volume > maxVolume) {
      maxVolume = volume
    }
    if (!bestSet || weight > (bestSet.weight || 0)) {
      bestSet = set
    }
  })

  return { maxWeight, maxVolume, bestSet }
}

// ==================== 数据验证 ====================

/**
 * 验证训练数据结构
 * @param {Object} workout - 训练数据
 * @returns {Object} { valid: boolean, errors: string[] }
 */
function validateWorkout(workout) {
  const errors = []

  if (!workout) {
    return { valid: false, errors: ['训练数据不能为空'] }
  }

  if (!workout.name || typeof workout.name !== 'string') {
    errors.push('训练名称不能为空')
  }

  if (!Array.isArray(workout.exercises)) {
    errors.push('动作列表格式错误')
  } else {
    workout.exercises.forEach((ex, i) => {
      if (!ex.id || !ex.name) {
        errors.push(`第 ${i + 1} 个动作缺少必要信息`)
      }
      if (!Array.isArray(ex.sets)) {
        errors.push(`第 ${i + 1} 个动作的组数据格式错误`)
      }
    })
  }

  return { valid: errors.length === 0, errors }
}

/**
 * 验证重量值
 * @param {*} value - 要验证的值
 * @returns {boolean} 是否有效
 */
function isValidWeight(value) {
  const num = parseFloat(value)
  return !isNaN(num) && num >= VALIDATION.WEIGHT.MIN && num <= VALIDATION.WEIGHT.MAX
}

/**
 * 验证次数值
 * @param {*} value - 要验证的值
 * @returns {boolean} 是否有效
 */
function isValidReps(value) {
  const num = parseInt(value, 10)
  return !isNaN(num) && num >= VALIDATION.REPS.MIN && num <= VALIDATION.REPS.MAX
}

/**
 * 验证动作名称
 * @param {string} name - 动作名称
 * @returns {Object} { valid: boolean, error: string }
 */
function validateExerciseName(name) {
  if (!name || typeof name !== 'string') {
    return { valid: false, error: '请输入动作名称' }
  }

  const trimmed = name.trim()
  if (trimmed.length < VALIDATION.NAME.MIN_LENGTH) {
    return { valid: false, error: '动作名称不能为空' }
  }
  if (trimmed.length > VALIDATION.NAME.MAX_LENGTH) {
    return { valid: false, error: `动作名称不能超过${VALIDATION.NAME.MAX_LENGTH}个字符` }
  }

  // 允许中文、字母、数字、空格、横线
  const validPattern = /^[\u4e00-\u9fff\w\s-]+$/
  if (!validPattern.test(trimmed)) {
    return { valid: false, error: '动作名称包含非法字符' }
  }

  return { valid: true, error: null }
}

// ==================== 防抖节流 ====================

/**
 * 防抖函数
 * @param {Function} fn - 要防抖的函数
 * @param {number} delay - 延迟时间（毫秒）
 * @returns {Function} 防抖后的函数
 */
function debounce(fn, delay = SEARCH.DEBOUNCE_DELAY) {
  let timer = null
  return function(...args) {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      fn.apply(this, args)
    }, delay)
  }
}

/**
 * 节流函数
 * @param {Function} fn - 要节流的函数
 * @param {number} limit - 间隔时间（毫秒）
 * @returns {Function} 节流后的函数
 */
function throttle(fn, limit = 300) {
  let inThrottle = false
  return function(...args) {
    if (!inThrottle) {
      fn.apply(this, args)
      inThrottle = true
      setTimeout(() => {
        inThrottle = false
      }, limit)
    }
  }
}

// ==================== Promise 工具 ====================

/**
 * 带超时的 Promise 包装
 * @param {Promise} promise - 原始 Promise
 * @param {number} ms - 超时时间（毫秒）
 * @param {string} errorMessage - 超时错误消息
 * @returns {Promise} 带超时的 Promise
 */
function withTimeout(promise, ms = TIME.REQUEST_TIMEOUT, errorMessage = '请求超时') {
  const timeout = new Promise((_, reject) => {
    setTimeout(() => reject(new Error(errorMessage)), ms)
  })
  return Promise.race([promise, timeout])
}

/**
 * 带重试的 Promise 执行
 * @param {Function} fn - 返回 Promise 的函数
 * @param {Object} options - 配置选项
 * @returns {Promise} 重试后的结果
 */
async function withRetry(fn, options = {}) {
  const {
    maxAttempts = 3,
    delay = 1000,
    multiplier = 2,
    shouldRetry = (error) => true
  } = options

  let lastError
  let currentDelay = delay

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error

      if (attempt === maxAttempts || !shouldRetry(error)) {
        throw error
      }

      await sleep(currentDelay)
      currentDelay *= multiplier
    }
  }

  throw lastError
}

/**
 * 延迟执行
 * @param {number} ms - 延迟时间（毫秒）
 * @returns {Promise} 延迟 Promise
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// ==================== 数组工具 ====================

/**
 * 数组去重
 * @param {Array} arr - 原数组
 * @param {string|Function} key - 去重键或函数
 * @returns {Array} 去重后的数组
 */
function uniqueBy(arr, key) {
  const seen = new Set()
  return arr.filter(item => {
    const k = typeof key === 'function' ? key(item) : item[key]
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * 数组分组
 * @param {Array} arr - 原数组
 * @param {string|Function} key - 分组键或函数
 * @returns {Object} 分组后的对象
 */
function groupBy(arr, key) {
  return arr.reduce((groups, item) => {
    const k = typeof key === 'function' ? key(item) : item[key]
    if (!groups[k]) groups[k] = []
    groups[k].push(item)
    return groups
  }, {})
}

/**
 * 按属性排序数组
 * @param {Array} arr - 原数组
 * @param {string} key - 排序键
 * @param {string} order - 排序方向 'asc' | 'desc'
 * @returns {Array} 排序后的新数组
 */
function sortBy(arr, key, order = 'asc') {
  return [...arr].sort((a, b) => {
    const valA = a[key]
    const valB = b[key]
    const comparison = valA < valB ? -1 : valA > valB ? 1 : 0
    return order === 'desc' ? -comparison : comparison
  })
}

// ==================== 深拷贝 ====================

/**
 * 深拷贝对象（简单版本，不处理特殊类型）
 * @param {*} obj - 要拷贝的对象
 * @returns {*} 拷贝后的对象
 */
function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') return obj
  if (Array.isArray(obj)) return obj.map(deepClone)

  const cloned = {}
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      cloned[key] = deepClone(obj[key])
    }
  }
  return cloned
}

// ==================== ID 生成 ====================

/**
 * 生成唯一 ID
 * @param {string} prefix - ID 前缀
 * @returns {string} 唯一 ID
 */
function generateId(prefix = '') {
  const timestamp = Date.now().toString(36)
  const randomPart = Math.random().toString(36).substring(2, 8)
  return prefix ? `${prefix}_${timestamp}${randomPart}` : `${timestamp}${randomPart}`
}

// ==================== 导出 ====================

module.exports = {
  // 日期格式化
  formatDate,
  formatDateFull,
  formatDateChinese,
  formatDateISO,
  getTodayRange,
  getWeekRange,
  getMonthRange,
  daysBetween,

  // 时间格式化
  formatDuration,
  formatDurationText,
  formatDurationChinese,

  // 重量格式化
  formatWeight,
  formatVolume,
  adjustWeight,
  convertWeight,

  // 训练统计
  calculateWorkoutStats,
  calculateMultiWorkoutStats,
  calculate1RM,
  getExerciseBests,

  // 数据验证
  validateWorkout,
  isValidWeight,
  isValidReps,
  validateExerciseName,

  // 防抖节流
  debounce,
  throttle,

  // Promise 工具
  withTimeout,
  withRetry,
  sleep,

  // 数组工具
  uniqueBy,
  groupBy,
  sortBy,

  // 其他
  deepClone,
  generateId
}
