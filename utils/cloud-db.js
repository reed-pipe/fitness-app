/**
 * 云数据库服务层
 * 封装所有云数据库操作，提供统一的数据访问接口
 */

const { RETRY, TIME, VALIDATION, ERROR_MESSAGES, BATCH } = require('./constants')
const { withTimeout, withRetry, validateWorkout, isValidWeight, isValidReps, calculateWorkoutStats } = require('./utils')

// 集合名称常量
const COLLECTIONS = {
  WORKOUTS: 'workouts',
  CUSTOM_EXERCISES: 'custom_exercises',
  BODY_STATS: 'body_stats',
  BODY_MEASUREMENTS: 'body_measurements',
  USER_SETTINGS: 'user_settings',
  CUSTOM_TEMPLATES: 'custom_templates',
  ACHIEVEMENTS: 'achievements',
  PR_CACHE: 'pr_cache'
}

// 数据库实例
let db = null

/**
 * 初始化数据库
 */
function initDB() {
  if (!db) {
    db = wx.cloud.database()
  }
  return db
}

/**
 * 获取集合引用
 */
function collection(name) {
  return initDB().collection(name)
}

// ==================== 请求包装器 ====================

/**
 * 带超时和重试的数据库请求包装器
 * @param {Function} operation - 数据库操作函数
 * @param {Object} options - 配置选项
 * @returns {Promise} 操作结果
 */
async function safeDBOperation(operation, options = {}) {
  const {
    timeout = TIME.REQUEST_TIMEOUT,
    retryCount = RETRY.MAX_ATTEMPTS,
    retryDelay = RETRY.DELAY_BASE,
    fallbackValue = null,
    throwError = false
  } = options

  try {
    return await withRetry(
      () => withTimeout(operation(), timeout),
      {
        maxAttempts: retryCount,
        delay: retryDelay,
        multiplier: RETRY.DELAY_MULTIPLIER,
        shouldRetry: (error) => {
          // 网络错误可重试，权限错误不重试
          const msg = error.message || error.errMsg || ''
          return !msg.includes('permission') && !msg.includes('auth')
        }
      }
    )
  } catch (error) {
    console.error('数据库操作失败:', error)
    if (throwError) throw error
    return fallbackValue
  }
}

// ==================== 训练记录 ====================

/**
 * 保存训练记录（带数据验证）
 * @param {Object} workout - 训练数据
 * @returns {Promise<string>} 记录ID
 */
async function saveWorkout(workout) {
  // 数据验证
  const validation = validateWorkout(workout)
  if (!validation.valid) {
    console.error('训练数据验证失败:', validation.errors)
    throw new Error(validation.errors.join(', '))
  }

  // 清理和规范化数据
  const cleanedWorkout = cleanWorkoutData(workout)
  cleanedWorkout.createTime = db.serverDate()

  const res = await safeDBOperation(
    () => collection(COLLECTIONS.WORKOUTS).add({ data: cleanedWorkout }),
    { throwError: true }
  )

  // 异步更新 PR 缓存（不阻塞主流程）
  updatePRCache(cleanedWorkout).catch(e => console.error('PR缓存更新失败:', e))

  return res._id
}

/**
 * 清理训练数据
 * @param {Object} workout - 原始训练数据
 * @returns {Object} 清理后的数据
 */
function cleanWorkoutData(workout) {
  return {
    date: workout.date || new Date().toISOString(),
    name: (workout.name || '').trim().slice(0, 50),
    duration: Math.max(0, parseInt(workout.duration) || 0),
    exercises: (workout.exercises || []).map(ex => ({
      id: ex.id,
      name: (ex.name || '').trim(),
      muscle: ex.muscle || '',
      note: (ex.note || '').trim().slice(0, 200),
      sets: (ex.sets || []).map(set => ({
        weight: Math.min(Math.max(0, parseFloat(set.weight) || 0), 1000),
        reps: Math.min(Math.max(0, parseInt(set.reps) || 0), 100),
        rpe: set.rpe ? Math.min(Math.max(6, parseInt(set.rpe)), 10) : null,
        isWarmup: !!set.isWarmup,
        completed: set.completed !== false
      }))
    }))
  }
}

/**
 * 获取训练历史
 * @param {number} limit - 限制数量，0 表示全部
 * @param {number} skip - 跳过数量，用于分页
 * @returns {Promise<Array>} 训练记录数组
 */
async function getWorkoutHistory(limit = 30, skip = 0) {
  return await safeDBOperation(
    async () => {
      let query = collection(COLLECTIONS.WORKOUTS)
        .orderBy('date', 'desc')
        .skip(skip)

      if (limit > 0) {
        query = query.limit(limit)
      }

      const res = await query.get()
      return res.data
    },
    { fallbackValue: [] }
  )
}

/**
 * 按时间段获取训练历史（优化大数据量查询）
 * @param {string} period - 时间段 'week' | 'month' | 'year'
 * @returns {Promise<Array>} 训练记录数组
 */
async function getWorkoutHistoryByPeriod(period = 'week') {
  return await safeDBOperation(
    async () => {
      const now = new Date()
      let startDate

      switch (period) {
        case 'week':
          startDate = new Date(now)
          startDate.setDate(now.getDate() - now.getDay())
          startDate.setHours(0, 0, 0, 0)
          break
        case 'month':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1)
          break
        case 'year':
          startDate = new Date(now.getFullYear(), 0, 1)
          break
        default:
          startDate = new Date(now)
          startDate.setDate(now.getDate() - 7)
      }

      const res = await collection(COLLECTIONS.WORKOUTS)
        .where({
          date: db.command.gte(startDate.toISOString())
        })
        .orderBy('date', 'desc')
        .get()

      return res.data
    },
    { fallbackValue: [] }
  )
}

/**
 * 获取今日训练
 * @returns {Promise<Object|null>} 今日训练记录
 */
async function getTodayWorkout() {
  return await safeDBOperation(
    async () => {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const tomorrow = new Date(today)
      tomorrow.setDate(tomorrow.getDate() + 1)

      const res = await collection(COLLECTIONS.WORKOUTS)
        .where({
          date: db.command.gte(today.toISOString()).and(db.command.lt(tomorrow.toISOString()))
        })
        .orderBy('date', 'desc')
        .limit(1)
        .get()

      return res.data[0] || null
    },
    { fallbackValue: null }
  )
}

/**
 * 获取未完成的训练（用于继续训练功能）
 * @returns {Promise<Object|null>} 未完成的训练
 */
async function getIncompleteWorkout() {
  // 从本地存储获取
  try {
    const incomplete = wx.getStorageSync('incomplete_workout')
    if (incomplete && incomplete.exercises && incomplete.exercises.length > 0) {
      // 检查是否是今天的
      const savedDate = new Date(incomplete.savedAt)
      const today = new Date()
      if (savedDate.toDateString() === today.toDateString()) {
        return incomplete
      }
      // 不是今天的，清除
      wx.removeStorageSync('incomplete_workout')
    }
  } catch (e) {
    console.error('获取未完成训练失败:', e)
  }
  return null
}

/**
 * 保存未完成的训练到本地
 * @param {Object} workout - 训练数据
 */
function saveIncompleteWorkout(workout) {
  try {
    wx.setStorageSync('incomplete_workout', {
      ...workout,
      savedAt: new Date().toISOString()
    })
  } catch (e) {
    console.error('保存未完成训练失败:', e)
  }
}

/**
 * 清除未完成的训练
 */
function clearIncompleteWorkout() {
  try {
    wx.removeStorageSync('incomplete_workout')
  } catch (e) {
    console.error('清除未完成训练失败:', e)
  }
}

/**
 * 获取本周训练统计
 * @returns {Promise<Object>} 统计数据
 */
async function getWeekStats() {
  return await safeDBOperation(
    async () => {
      const now = new Date()
      const weekStart = new Date(now)
      weekStart.setDate(now.getDate() - now.getDay())
      weekStart.setHours(0, 0, 0, 0)

      const res = await collection(COLLECTIONS.WORKOUTS)
        .where({
          date: db.command.gte(weekStart.toISOString())
        })
        .get()

      const weekWorkouts = res.data
      let totalSets = 0
      let totalVolume = 0
      let totalReps = 0
      const musclesWorked = new Set()
      const dailyWorkouts = {}

      weekWorkouts.forEach(workout => {
        const dateKey = new Date(workout.date).toDateString()
        dailyWorkouts[dateKey] = true

        workout.exercises?.forEach(ex => {
          if (ex.muscle) musclesWorked.add(ex.muscle)
          ex.sets?.forEach(set => {
            totalSets++
            totalReps += (set.reps || 0)
            totalVolume += (set.weight || 0) * (set.reps || 0)
          })
        })
      })

      return {
        workoutCount: weekWorkouts.length,
        activeDays: Object.keys(dailyWorkouts).length,
        totalSets,
        totalReps,
        totalVolume,
        musclesWorked: Array.from(musclesWorked),
        workouts: weekWorkouts
      }
    },
    { fallbackValue: { workoutCount: 0, activeDays: 0, totalSets: 0, totalReps: 0, totalVolume: 0, musclesWorked: [], workouts: [] } }
  )
}

/**
 * 删除训练记录
 * @param {string} id - 记录ID
 * @returns {Promise<boolean>} 是否成功
 */
async function deleteWorkout(id) {
  return await safeDBOperation(
    async () => {
      await collection(COLLECTIONS.WORKOUTS).doc(id).remove()
      return true
    },
    { fallbackValue: false }
  )
}

// ==================== PR 缓存 ====================

/**
 * 更新 PR 缓存（训练完成后调用）
 */
async function updatePRCache(workout) {
  try {
    for (const ex of workout.exercises || []) {
      const exerciseId = ex.id
      let maxWeight = 0
      let maxVolume = 0
      let bestSet = null

      ex.sets?.forEach(set => {
        if (set.weight > maxWeight) maxWeight = set.weight
        const volume = set.weight * set.reps
        if (volume > maxVolume) maxVolume = volume
        if (!bestSet || set.weight > bestSet.weight) {
          bestSet = set
        }
      })

      // 获取现有缓存
      const existing = await collection(COLLECTIONS.PR_CACHE)
        .where({ exerciseId })
        .limit(1)
        .get()

      const current = existing.data[0]

      // 计算新的 1RM
      let estimated1RM = 0
      if (bestSet && bestSet.weight && bestSet.reps) {
        estimated1RM = Math.round(bestSet.weight * (1 + bestSet.reps / 30))
      }

      if (current) {
        // 更新缓存（只有更大时才更新）
        const updates = {}
        if (maxWeight > (current.maxWeight || 0)) updates.maxWeight = maxWeight
        if (maxVolume > (current.maxVolume || 0)) updates.maxVolume = maxVolume
        if (estimated1RM > (current.estimated1RM || 0)) {
          updates.estimated1RM = estimated1RM
          updates.bestSet = bestSet
        }

        if (Object.keys(updates).length > 0) {
          updates.updateTime = db.serverDate()
          await collection(COLLECTIONS.PR_CACHE).doc(current._id).update({
            data: updates
          })
        }
      } else {
        // 创建新缓存
        await collection(COLLECTIONS.PR_CACHE).add({
          data: {
            exerciseId,
            exerciseName: ex.name,
            muscle: ex.muscle,
            maxWeight,
            maxVolume,
            estimated1RM,
            bestSet,
            createTime: db.serverDate()
          }
        })
      }
    }
  } catch (e) {
    console.error('更新 PR 缓存失败:', e)
  }
}

/**
 * 获取动作 PR（从缓存读取，O(1)）
 * @param {string} exerciseId - 动作ID
 * @returns {Promise<Object>} PR数据
 */
async function getExercisePR(exerciseId) {
  return await safeDBOperation(
    async () => {
      const res = await collection(COLLECTIONS.PR_CACHE)
        .where({ exerciseId })
        .limit(1)
        .get()

      if (res.data[0]) {
        const pr = res.data[0]
        return {
          maxWeight: pr.maxWeight || 0,
          maxVolume: pr.maxVolume || 0,
          estimated1RM: pr.estimated1RM || 0
        }
      }
      return { maxWeight: 0, maxVolume: 0, estimated1RM: 0 }
    },
    { fallbackValue: { maxWeight: 0, maxVolume: 0, estimated1RM: 0 } }
  )
}

/**
 * 批量获取多个动作的 PR（优化 N+1 查询问题）
 * @param {Array<string>} exerciseIds - 动作ID数组
 * @returns {Promise<Object>} 以动作ID为key的PR对象
 */
async function getMultiplePRs(exerciseIds) {
  if (!exerciseIds || exerciseIds.length === 0) {
    return {}
  }

  return await safeDBOperation(
    async () => {
      // 分批查询，避免超过单次查询限制
      const batchSize = BATCH.MAX_QUERY_SIZE
      const results = {}

      for (let i = 0; i < exerciseIds.length; i += batchSize) {
        const batch = exerciseIds.slice(i, i + batchSize)
        const res = await collection(COLLECTIONS.PR_CACHE)
          .where({
            exerciseId: db.command.in(batch)
          })
          .get()

        res.data.forEach(pr => {
          results[pr.exerciseId] = {
            maxWeight: pr.maxWeight || 0,
            maxVolume: pr.maxVolume || 0,
            estimated1RM: pr.estimated1RM || 0
          }
        })
      }

      // 填充没有PR的动作
      exerciseIds.forEach(id => {
        if (!results[id]) {
          results[id] = { maxWeight: 0, maxVolume: 0, estimated1RM: 0 }
        }
      })

      return results
    },
    { fallbackValue: exerciseIds.reduce((acc, id) => {
      acc[id] = { maxWeight: 0, maxVolume: 0, estimated1RM: 0 }
      return acc
    }, {}) }
  )
}

/**
 * 获取所有 PR
 */
async function getAllPRs() {
  try {
    const res = await collection(COLLECTIONS.PR_CACHE)
      .where({
        maxWeight: db.command.gt(0)
      })
      .get()

    return res.data.map(pr => ({
      id: pr.exerciseId,
      name: pr.exerciseName,
      muscle: pr.muscle,
      maxWeight: pr.maxWeight,
      maxReps: pr.maxReps || 0,
      estimated1RM: pr.estimated1RM
    }))
  } catch (e) {
    console.error('获取所有 PR 失败:', e)
    return []
  }
}

// ==================== 用户设置 ====================

/**
 * 获取用户设置
 */
async function getUserSettings() {
  try {
    const res = await collection(COLLECTIONS.USER_SETTINGS).limit(1).get()

    if (res.data[0]) {
      return res.data[0]
    }

    // 创建默认设置
    const defaultSettings = {
      restTimerDefault: 90,
      weightUnit: 'KG',
      theme: 'light',
      weeklyGoal: 4,
      weekPlan: { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null },
      createTime: db.serverDate()
    }

    const addRes = await collection(COLLECTIONS.USER_SETTINGS).add({
      data: defaultSettings
    })

    defaultSettings._id = addRes._id
    return defaultSettings
  } catch (e) {
    console.error('获取用户设置失败:', e)
    // 返回默认设置
    return {
      restTimerDefault: 90,
      weightUnit: 'KG',
      theme: 'light',
      weeklyGoal: 4,
      weekPlan: { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null }
    }
  }
}

/**
 * 更新用户设置
 */
async function updateUserSettings(updates) {
  try {
    const settings = await getUserSettings()
    updates.updateTime = db.serverDate()

    await collection(COLLECTIONS.USER_SETTINGS).doc(settings._id).update({
      data: updates
    })
    return true
  } catch (e) {
    console.error('更新用户设置失败:', e)
    return false
  }
}

/**
 * 设置周计划
 */
async function setWeekPlan(dayOfWeek, templateId) {
  try {
    const settings = await getUserSettings()
    const weekPlan = settings.weekPlan || {}
    weekPlan[dayOfWeek] = templateId

    await collection(COLLECTIONS.USER_SETTINGS).doc(settings._id).update({
      data: {
        weekPlan,
        updateTime: db.serverDate()
      }
    })
    return true
  } catch (e) {
    console.error('设置周计划失败:', e)
    return false
  }
}

// ==================== 体重记录 ====================

/**
 * 保存体重记录
 */
async function saveBodyStat(stat) {
  try {
    stat.createTime = db.serverDate()
    const res = await collection(COLLECTIONS.BODY_STATS).add({
      data: stat
    })
    return res._id
  } catch (e) {
    console.error('保存体重记录失败:', e)
    throw e
  }
}

/**
 * 获取体重记录
 */
async function getBodyStats(limit = 30) {
  try {
    let query = collection(COLLECTIONS.BODY_STATS)
      .orderBy('date', 'desc')

    if (limit > 0) {
      query = query.limit(limit)
    }

    const res = await query.get()
    return res.data
  } catch (e) {
    console.error('获取体重记录失败:', e)
    return []
  }
}

/**
 * 删除体重记录
 */
async function deleteBodyStat(id) {
  try {
    await collection(COLLECTIONS.BODY_STATS).doc(id).remove()
    return true
  } catch (e) {
    console.error('删除体重记录失败:', e)
    return false
  }
}

// ==================== 围度记录 ====================

/**
 * 保存围度记录
 */
async function saveBodyMeasurement(measurement) {
  try {
    measurement.createTime = db.serverDate()
    const res = await collection(COLLECTIONS.BODY_MEASUREMENTS).add({
      data: measurement
    })
    return res._id
  } catch (e) {
    console.error('保存围度记录失败:', e)
    throw e
  }
}

/**
 * 获取围度记录
 */
async function getBodyMeasurements(limit = 30) {
  try {
    let query = collection(COLLECTIONS.BODY_MEASUREMENTS)
      .orderBy('date', 'desc')

    if (limit > 0) {
      query = query.limit(limit)
    }

    const res = await query.get()
    return res.data
  } catch (e) {
    console.error('获取围度记录失败:', e)
    return []
  }
}

// ==================== 自定义动作 ====================

/**
 * 保存自定义动作
 */
async function saveCustomExercise(exercise) {
  try {
    exercise.createTime = db.serverDate()
    const res = await collection(COLLECTIONS.CUSTOM_EXERCISES).add({
      data: exercise
    })
    return res._id
  } catch (e) {
    console.error('保存自定义动作失败:', e)
    throw e
  }
}

/**
 * 获取自定义动作
 */
async function getCustomExercises() {
  try {
    const res = await collection(COLLECTIONS.CUSTOM_EXERCISES).get()
    return res.data
  } catch (e) {
    console.error('获取自定义动作失败:', e)
    return []
  }
}

/**
 * 删除自定义动作
 */
async function deleteCustomExercise(id) {
  try {
    await collection(COLLECTIONS.CUSTOM_EXERCISES).doc(id).remove()
    return true
  } catch (e) {
    console.error('删除自定义动作失败:', e)
    return false
  }
}

// ==================== 自定义模板 ====================

/**
 * 保存自定义模板
 */
async function saveCustomTemplate(template) {
  try {
    template.createTime = db.serverDate()
    const res = await collection(COLLECTIONS.CUSTOM_TEMPLATES).add({
      data: template
    })
    return res._id
  } catch (e) {
    console.error('保存自定义模板失败:', e)
    throw e
  }
}

/**
 * 获取自定义模板
 */
async function getCustomTemplates() {
  try {
    const res = await collection(COLLECTIONS.CUSTOM_TEMPLATES).get()
    return res.data
  } catch (e) {
    console.error('获取自定义模板失败:', e)
    return []
  }
}

/**
 * 更新自定义模板
 */
async function updateCustomTemplate(id, updates) {
  try {
    updates.updateTime = db.serverDate()
    await collection(COLLECTIONS.CUSTOM_TEMPLATES).doc(id).update({
      data: updates
    })
    return true
  } catch (e) {
    console.error('更新自定义模板失败:', e)
    return false
  }
}

/**
 * 删除自定义模板
 */
async function deleteCustomTemplate(id) {
  try {
    await collection(COLLECTIONS.CUSTOM_TEMPLATES).doc(id).remove()
    return true
  } catch (e) {
    console.error('删除自定义模板失败:', e)
    return false
  }
}

// ==================== 成就 ====================

/**
 * 获取已解锁成就
 */
async function getUnlockedAchievements() {
  try {
    const res = await collection(COLLECTIONS.ACHIEVEMENTS).get()
    return res.data.map(a => a.achievementId)
  } catch (e) {
    console.error('获取已解锁成就失败:', e)
    return []
  }
}

/**
 * 解锁成就
 */
async function unlockAchievement(achievementId) {
  try {
    // 检查是否已解锁
    const existing = await collection(COLLECTIONS.ACHIEVEMENTS)
      .where({ achievementId })
      .limit(1)
      .get()

    if (existing.data.length > 0) {
      return false // 已解锁
    }

    await collection(COLLECTIONS.ACHIEVEMENTS).add({
      data: {
        achievementId,
        unlockTime: db.serverDate()
      }
    })
    return true
  } catch (e) {
    console.error('解锁成就失败:', e)
    return false
  }
}

// ==================== 辅助方法 ====================

/**
 * 获取动作建议（上次训练数据）
 */
async function getExerciseSuggestion(exerciseId) {
  try {
    // 查找最近包含该动作的训练
    const res = await collection(COLLECTIONS.WORKOUTS)
      .orderBy('date', 'desc')
      .limit(20)
      .get()

    for (const workout of res.data) {
      const exercise = workout.exercises?.find(ex => ex.id === exerciseId)
      if (exercise && exercise.sets?.length > 0) {
        const lastSets = exercise.sets.filter(s => !s.isWarmup)
        if (lastSets.length === 0) continue

        const maxSet = lastSets.reduce((max, set) =>
          (set.weight || 0) > (max.weight || 0) ? set : max, lastSets[0])

        const lastWeight = maxSet.weight || 0
        const lastReps = maxSet.reps || 0
        const suggestedWeight = lastWeight > 0 ? lastWeight + 2.5 : null

        return {
          lastWeight,
          lastReps,
          suggestedWeight,
          lastDate: workout.date
        }
      }
    }

    return { lastWeight: null, lastReps: null, suggestedWeight: null }
  } catch (e) {
    console.error('获取动作建议失败:', e)
    return { lastWeight: null, lastReps: null, suggestedWeight: null }
  }
}

/**
 * 计算连续训练周数
 */
async function calculateStreak() {
  try {
    const res = await collection(COLLECTIONS.WORKOUTS)
      .orderBy('date', 'desc')
      .get()

    const history = res.data
    if (history.length === 0) return 0

    const trainedDates = new Set()
    history.forEach(w => {
      const d = new Date(w.date)
      trainedDates.add(d.toDateString())
    })

    const now = new Date()
    let currentWeeks = 0
    let checkDate = new Date(now)

    while (true) {
      const weekStart = new Date(checkDate)
      weekStart.setDate(checkDate.getDate() - checkDate.getDay())
      weekStart.setHours(0, 0, 0, 0)

      const weekEnd = new Date(weekStart)
      weekEnd.setDate(weekStart.getDate() + 7)

      let hasTraining = false
      trainedDates.forEach(dateStr => {
        const d = new Date(dateStr)
        if (d >= weekStart && d < weekEnd) {
          hasTraining = true
        }
      })

      if (hasTraining) {
        currentWeeks++
        checkDate = new Date(weekStart)
        checkDate.setDate(checkDate.getDate() - 1)
      } else {
        if (currentWeeks === 0 && checkDate.getDay() < 3) {
          checkDate = new Date(weekStart)
          checkDate.setDate(checkDate.getDate() - 1)
          continue
        }
        break
      }
    }

    return currentWeeks
  } catch (e) {
    console.error('计算连续周数失败:', e)
    return 0
  }
}

/**
 * 获取总训练统计（用于成就检查）
 */
async function getTotalStats() {
  try {
    const res = await collection(COLLECTIONS.WORKOUTS).get()
    const history = res.data

    let totalVolume = 0
    history.forEach(workout => {
      workout.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          totalVolume += (set.weight || 0) * (set.reps || 0)
        })
      })
    })

    return {
      totalWorkouts: history.length,
      totalVolume
    }
  } catch (e) {
    console.error('获取总统计失败:', e)
    return { totalWorkouts: 0, totalVolume: 0 }
  }
}

module.exports = {
  COLLECTIONS,
  initDB,
  // 训练记录
  saveWorkout,
  getWorkoutHistory,
  getWorkoutHistoryByPeriod,
  getTodayWorkout,
  getWeekStats,
  deleteWorkout,
  // 未完成训练
  getIncompleteWorkout,
  saveIncompleteWorkout,
  clearIncompleteWorkout,
  // PR
  getExercisePR,
  getMultiplePRs,
  getAllPRs,
  updatePRCache,
  // 用户设置
  getUserSettings,
  updateUserSettings,
  setWeekPlan,
  // 体重记录
  saveBodyStat,
  getBodyStats,
  deleteBodyStat,
  // 围度记录
  saveBodyMeasurement,
  getBodyMeasurements,
  // 自定义动作
  saveCustomExercise,
  getCustomExercises,
  deleteCustomExercise,
  // 自定义模板
  saveCustomTemplate,
  getCustomTemplates,
  updateCustomTemplate,
  deleteCustomTemplate,
  // 成就
  getUnlockedAchievements,
  unlockAchievement,
  // 辅助
  getExerciseSuggestion,
  calculateStreak,
  getTotalStats,
  // 工具
  safeDBOperation
}
