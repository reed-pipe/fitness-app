/**
 * IRON LOG - 个人页面逻辑
 */

const app = getApp()
const { formatDateChinese } = require('../../utils/utils')

Page({
  data: {
    avatarText: 'L',
    joinDate: '',
    allTimeStats: {
      workouts: 0,
      sets: 0,
      volume: 0
    },
    currentWeight: null,
    weightChange: null,
    weightHistory: [], // 体重趋势数据
    settings: {
      restTimerDefault: 90,
      weightUnit: 'KG',
      weeklyGoal: 4,
      reminderEnabled: false,
      reminderTime: '18:00'
    },
    showWeightModal: false,
    weightInput: '',

    // 身体围度
    latestMeasurements: null,
    showMeasurementModal: false,
    measurementInput: {
      chest: '',
      arm: '',
      waist: '',
      thigh: ''
    },

    // 成就系统
    achievements: [],
    unlockedCount: 0,
    totalAchievements: 0,

    // 主题
    currentTheme: 'light',

    // 新增：体重历史列表
    showWeightHistoryModal: false,
    allWeightHistory: [],

    // 新增：围度趋势
    measurementTrend: null,

    // 新增：成就解锁动画
    showAchievementUnlock: false,
    newUnlockedAchievement: null,

    // 新增：数据导出
    isExporting: false
  },

  // 空操作函数，用于阻止事件冒泡
  noop() {},

  onLoad() {
    this.initProfile()
  },

  onShow() {
    this.refreshData()
    this.applyTheme()
  },

  // 初始化个人信息
  async initProfile() {
    // 加载设置
    const settings = await app.getUserSettings()
    this.setData({
      settings,
      joinDate: settings.joinDate
        ? `${new Date(settings.joinDate).getFullYear()}年${new Date(settings.joinDate).getMonth() + 1}月`
        : `${new Date().getFullYear()}年${new Date().getMonth() + 1}月`
    })
  },

  // 刷新数据
  async refreshData() {
    await Promise.all([
      this.calculateAllTimeStats(),
      this.loadWeightData(),
      this.loadMeasurements(),
      this.loadAchievements()
    ])
  },

  // 加载成就数据
  async loadAchievements() {
    // 记录之前解锁的数量
    const prevUnlockedCount = this.data.unlockedCount

    const achievements = await app.getAchievements()
    const unlockedCount = achievements.filter(a => a.unlocked).length

    this.setData({
      achievements,
      unlockedCount,
      totalAchievements: achievements.length
    })

    // 检查是否有新解锁的成就
    if (prevUnlockedCount > 0 && unlockedCount > prevUnlockedCount) {
      // 找到新解锁的成就
      const newlyUnlocked = achievements.find(a => a.unlocked && a.justUnlocked)
      if (newlyUnlocked) {
        this.showAchievementAnimation(newlyUnlocked)
      }
    }
  },

  /**
   * 显示成就解锁动画
   */
  showAchievementAnimation(achievement) {
    this.setData({
      showAchievementUnlock: true,
      newUnlockedAchievement: achievement
    })

    // 震动反馈
    wx.vibrateShort({ type: 'heavy' })

    // 3秒后自动关闭
    setTimeout(() => {
      this.hideAchievementAnimation()
    }, 3000)
  },

  /**
   * 隐藏成就解锁动画
   */
  hideAchievementAnimation() {
    this.setData({
      showAchievementUnlock: false,
      newUnlockedAchievement: null
    })
  },

  // 计算全部统计
  async calculateAllTimeStats() {
    const history = await app.getWorkoutHistory(0) // 获取所有记录
    let totalSets = 0
    let totalVolume = 0

    history.forEach(workout => {
      workout.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          totalSets++
          totalVolume += (set.weight || 0) * (set.reps || 0)
        })
      })
    })

    this.setData({
      allTimeStats: {
        workouts: history.length,
        sets: totalSets,
        volume: totalVolume
      }
    })
  },

  // 加载体重数据
  async loadWeightData() {
    const bodyStats = await app.getBodyStats(0)
    if (bodyStats.length === 0) {
      this.setData({
        currentWeight: null,
        weightChange: null,
        weightHistory: []
      })
      return
    }

    // 已按日期排序（云数据库查询时已排序）
    const currentWeight = bodyStats[0].weight

    // 计算一周前的变化
    let weightChange = null
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 7)

    const weekAgoRecord = bodyStats.find(s => new Date(s.date) <= weekAgo)
    if (weekAgoRecord) {
      weightChange = parseFloat((currentWeight - weekAgoRecord.weight).toFixed(1))
    }

    // 生成趋势图数据（最近10条）
    const recentStats = bodyStats.slice(0, 10).reverse()
    const maxWeight = Math.max(...recentStats.map(s => s.weight))
    const minWeight = Math.min(...recentStats.map(s => s.weight))
    const range = maxWeight - minWeight || 1

    const weightHistory = recentStats.map(s => {
      const date = new Date(s.date)
      return {
        weight: s.weight,
        dateShort: `${date.getMonth() + 1}/${date.getDate()}`,
        heightPercent: Math.round(((s.weight - minWeight) / range) * 60 + 20) // 20-80%范围
      }
    })

    this.setData({
      currentWeight,
      weightChange,
      weightHistory
    })
  },

  // 显示体重输入
  addWeight() {
    this.setData({
      showWeightModal: true,
      weightInput: this.data.currentWeight ? String(this.data.currentWeight) : ''
    })
  },

  // 隐藏体重输入
  hideWeightModal() {
    this.setData({ showWeightModal: false })
  },

  // 体重输入
  onWeightInput(e) {
    this.setData({ weightInput: e.detail.value })
  },

  // 保存体重
  async saveWeight() {
    const weight = parseFloat(this.data.weightInput)
    if (isNaN(weight) || weight <= 0) {
      wx.showToast({
        title: '请输入有效体重',
        icon: 'none'
      })
      return
    }

    try {
      await app.saveBodyStat({
        weight,
        date: new Date().toISOString()
      })

      this.setData({ showWeightModal: false })
      await this.loadWeightData()

      wx.showToast({
        title: '体重已保存',
        icon: 'success'
      })
    } catch (e) {
      wx.showToast({
        title: '保存失败',
        icon: 'none'
      })
    }
  },

  /**
   * 显示体重历史列表
   */
  async showWeightHistory() {
    const bodyStats = await app.getBodyStats(0)

    const allWeightHistory = bodyStats.map(s => {
      const date = new Date(s.date)
      return {
        _id: s._id,
        weight: s.weight,
        dateFull: formatDateChinese(date),
        dateShort: `${date.getMonth() + 1}/${date.getDate()}`
      }
    })

    this.setData({
      showWeightHistoryModal: true,
      allWeightHistory
    })
  },

  /**
   * 隐藏体重历史列表
   */
  hideWeightHistory() {
    this.setData({ showWeightHistoryModal: false })
  },

  /**
   * 删除体重记录
   */
  async deleteWeightRecord(e) {
    const id = e.currentTarget.dataset.id

    wx.showModal({
      title: '删除确认',
      content: '确定删除这条体重记录？',
      confirmText: '删除',
      confirmColor: '#FF3B30',
      success: async (res) => {
        if (res.confirm) {
          try {
            await app.deleteBodyStat(id)

            // 刷新列表
            const allWeightHistory = this.data.allWeightHistory.filter(w => w._id !== id)
            this.setData({ allWeightHistory })

            // 刷新体重数据
            await this.loadWeightData()

            wx.showToast({ title: '已删除', icon: 'success' })
          } catch (e) {
            wx.showToast({ title: '删除失败', icon: 'none' })
          }
        }
      }
    })
  },

  // 加载身体围度数据
  async loadMeasurements() {
    const measurements = await app.getBodyMeasurements(10) // 获取更多记录用于计算趋势
    if (measurements.length === 0) {
      this.setData({ latestMeasurements: null, measurementTrend: null })
      return
    }

    const latest = measurements[0]

    // 格式化日期
    const date = new Date(latest.date)
    const dateFormatted = `${date.getMonth() + 1}月${date.getDate()}日`

    // 计算趋势（与上次记录对比）
    let measurementTrend = null
    if (measurements.length >= 2) {
      const previous = measurements[1]
      measurementTrend = {
        chest: latest.chest && previous.chest ? parseFloat((latest.chest - previous.chest).toFixed(1)) : null,
        arm: latest.arm && previous.arm ? parseFloat((latest.arm - previous.arm).toFixed(1)) : null,
        waist: latest.waist && previous.waist ? parseFloat((latest.waist - previous.waist).toFixed(1)) : null,
        thigh: latest.thigh && previous.thigh ? parseFloat((latest.thigh - previous.thigh).toFixed(1)) : null
      }
    }

    this.setData({
      latestMeasurements: {
        ...latest,
        dateFormatted
      },
      measurementTrend
    })
  },

  // 显示围度输入弹窗
  showMeasurementModal() {
    const latest = this.data.latestMeasurements || {}
    this.setData({
      showMeasurementModal: true,
      measurementInput: {
        chest: latest.chest ? String(latest.chest) : '',
        arm: latest.arm ? String(latest.arm) : '',
        waist: latest.waist ? String(latest.waist) : '',
        thigh: latest.thigh ? String(latest.thigh) : ''
      }
    })
  },

  // 隐藏围度输入弹窗
  hideMeasurementModal() {
    this.setData({ showMeasurementModal: false })
  },

  // 围度输入
  onMeasurementInput(e) {
    const field = e.currentTarget.dataset.field
    const value = e.detail.value
    this.setData({
      [`measurementInput.${field}`]: value
    })
  },

  // 保存围度数据
  async saveMeasurement() {
    const input = this.data.measurementInput
    const measurement = {
      chest: parseFloat(input.chest) || null,
      arm: parseFloat(input.arm) || null,
      waist: parseFloat(input.waist) || null,
      thigh: parseFloat(input.thigh) || null,
      date: new Date().toISOString()
    }

    // 检查是否至少有一个有效值
    if (!measurement.chest && !measurement.arm && !measurement.waist && !measurement.thigh) {
      wx.showToast({
        title: '请至少输入一项数据',
        icon: 'none'
      })
      return
    }

    try {
      await app.saveBodyMeasurement(measurement)

      this.setData({ showMeasurementModal: false })
      await this.loadMeasurements()

      wx.showToast({
        title: '围度已保存',
        icon: 'success'
      })
    } catch (e) {
      wx.showToast({
        title: '保存失败',
        icon: 'none'
      })
    }
  },

  // 设置休息时间
  setRestTimer() {
    wx.showActionSheet({
      itemList: ['60 秒', '90 秒', '120 秒', '180 秒'],
      success: async (res) => {
        const times = [60, 90, 120, 180]
        const restTimerDefault = times[res.tapIndex]

        await app.updateUserSettings({ restTimerDefault })
        const settings = { ...this.data.settings, restTimerDefault }
        this.setData({ settings })

        wx.showToast({
          title: `休息时间: ${restTimerDefault}秒`,
          icon: 'none'
        })
      }
    })
  },

  // 设置重量单位
  setWeightUnit() {
    wx.showActionSheet({
      itemList: ['KG (公斤)', 'LB (磅)'],
      success: async (res) => {
        const units = ['KG', 'LB']
        const weightUnit = units[res.tapIndex]

        await app.updateUserSettings({ weightUnit })
        const settings = { ...this.data.settings, weightUnit }
        this.setData({ settings })

        wx.showToast({
          title: `重量单位: ${weightUnit}`,
          icon: 'none'
        })
      }
    })
  },

  // 设置每周训练目标
  setWeeklyGoal() {
    wx.showActionSheet({
      itemList: ['2 次/周', '3 次/周', '4 次/周', '5 次/周', '6 次/周', '7 次/周'],
      success: async (res) => {
        const goals = [2, 3, 4, 5, 6, 7]
        const weeklyGoal = goals[res.tapIndex]

        await app.updateUserSettings({ weeklyGoal })
        const settings = { ...this.data.settings, weeklyGoal }
        this.setData({ settings })

        wx.showToast({
          title: `目标: ${weeklyGoal}次/周`,
          icon: 'none'
        })
      }
    })
  },

  // 设置训练提醒
  setReminder() {
    const that = this
    wx.showActionSheet({
      itemList: ['开启提醒', '关闭提醒', '设置提醒时间'],
      success: async (res) => {
        if (res.tapIndex === 0) {
          // 开启提醒
          await app.updateUserSettings({ reminderEnabled: true })
          const settings = { ...that.data.settings, reminderEnabled: true }
          that.setData({ settings })
          wx.showToast({ title: '提醒已开启', icon: 'success' })
        } else if (res.tapIndex === 1) {
          // 关闭提醒
          await app.updateUserSettings({ reminderEnabled: false })
          const settings = { ...that.data.settings, reminderEnabled: false }
          that.setData({ settings })
          wx.showToast({ title: '提醒已关闭', icon: 'none' })
        } else {
          // 设置时间
          that.setReminderTime()
        }
      }
    })
  },

  // 设置提醒时间
  setReminderTime() {
    wx.showActionSheet({
      itemList: ['早上 8:00', '中午 12:00', '下午 18:00', '晚上 20:00'],
      success: async (res) => {
        const times = ['08:00', '12:00', '18:00', '20:00']
        const reminderTime = times[res.tapIndex]

        await app.updateUserSettings({ reminderTime })
        const settings = { ...this.data.settings, reminderTime }
        this.setData({ settings })

        wx.showToast({
          title: `提醒时间: ${reminderTime}`,
          icon: 'none'
        })
      }
    })
  },

  // 切换主题
  async toggleTheme() {
    const newTheme = await app.toggleTheme()
    const settings = { ...this.data.settings, theme: newTheme }
    this.setData({ settings })

    wx.showToast({
      title: newTheme === 'dark' ? '已切换深色模式' : '已切换亮色模式',
      icon: 'none'
    })

    // 刷新当前页面主题
    this.applyTheme()
  },

  // 应用主题
  applyTheme() {
    const theme = app.globalData.theme || 'light'
    // 微信小程序中需要在页面级别设置 class
    // 这里通过 setData 触发页面重新渲染
    this.setData({ currentTheme: theme })
  },

  /**
   * 导出训练数据
   */
  async exportData() {
    wx.showActionSheet({
      itemList: ['导出训练记录 (JSON)', '导出体重记录 (CSV)', '分享数据摘要'],
      success: async (res) => {
        this.setData({ isExporting: true })

        try {
          switch (res.tapIndex) {
            case 0:
              await this.exportWorkoutJSON()
              break
            case 1:
              await this.exportWeightCSV()
              break
            case 2:
              await this.shareDataSummary()
              break
          }
        } catch (e) {
          console.error('导出失败:', e)
          wx.showToast({ title: '导出失败', icon: 'none' })
        } finally {
          this.setData({ isExporting: false })
        }
      }
    })
  },

  /**
   * 导出训练记录为JSON
   */
  async exportWorkoutJSON() {
    const history = await app.getWorkoutHistory(0)

    if (history.length === 0) {
      wx.showToast({ title: '暂无训练记录', icon: 'none' })
      return
    }

    // 构建导出数据
    const exportData = {
      exportDate: new Date().toISOString(),
      appVersion: '1.0.0',
      totalWorkouts: history.length,
      workouts: history.map(w => ({
        name: w.name,
        date: w.date,
        duration: w.duration,
        exercises: w.exercises?.map(ex => ({
          name: ex.name,
          muscle: ex.muscle,
          sets: ex.sets?.map(s => ({
            weight: s.weight,
            reps: s.reps,
            rpe: s.rpe,
            isWarmup: s.isWarmup
          }))
        }))
      }))
    }

    // 写入临时文件
    const filePath = `${wx.env.USER_DATA_PATH}/ironlog_workouts_${Date.now()}.json`
    const fileManager = wx.getFileSystemManager()

    fileManager.writeFile({
      filePath,
      data: JSON.stringify(exportData, null, 2),
      encoding: 'utf8',
      success: () => {
        wx.shareFileMessage({
          filePath,
          success: () => {
            wx.showToast({ title: '导出成功', icon: 'success' })
          },
          fail: () => {
            // 如果分享失败，尝试保存到剪贴板
            wx.setClipboardData({
              data: JSON.stringify(exportData, null, 2),
              success: () => {
                wx.showToast({ title: '已复制到剪贴板', icon: 'success' })
              }
            })
          }
        })
      },
      fail: (err) => {
        console.error('写入文件失败:', err)
        wx.showToast({ title: '导出失败', icon: 'none' })
      }
    })
  },

  /**
   * 导出体重记录为CSV
   */
  async exportWeightCSV() {
    const bodyStats = await app.getBodyStats(0)

    if (bodyStats.length === 0) {
      wx.showToast({ title: '暂无体重记录', icon: 'none' })
      return
    }

    // 构建CSV数据
    const csvHeader = '日期,体重(kg)'
    const csvRows = bodyStats.map(s => {
      const date = new Date(s.date)
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      return `${dateStr},${s.weight}`
    })

    const csvContent = [csvHeader, ...csvRows].join('\n')

    // 写入临时文件
    const filePath = `${wx.env.USER_DATA_PATH}/ironlog_weight_${Date.now()}.csv`
    const fileManager = wx.getFileSystemManager()

    fileManager.writeFile({
      filePath,
      data: csvContent,
      encoding: 'utf8',
      success: () => {
        wx.shareFileMessage({
          filePath,
          success: () => {
            wx.showToast({ title: '导出成功', icon: 'success' })
          },
          fail: () => {
            wx.setClipboardData({
              data: csvContent,
              success: () => {
                wx.showToast({ title: '已复制到剪贴板', icon: 'success' })
              }
            })
          }
        })
      }
    })
  },

  /**
   * 分享数据摘要
   */
  async shareDataSummary() {
    const stats = this.data.allTimeStats
    const weight = this.data.currentWeight
    const streak = await this.getStreakInfo()

    let summary = `🏋️ 铁血训练 - 我的健身数据\n\n`
    summary += `📊 累计数据\n`
    summary += `· 训练次数: ${stats.workouts} 次\n`
    summary += `· 总组数: ${stats.sets} 组\n`
    summary += `· 总容量: ${stats.volume} kg\n`

    if (weight) {
      summary += `\n⚖️ 当前体重: ${weight} kg\n`
    }

    if (streak > 0) {
      summary += `\n🔥 连续训练: ${streak} 周\n`
    }

    summary += `\n💪 使用铁血训练记录每一次进步！`

    wx.setClipboardData({
      data: summary,
      success: () => {
        wx.showToast({ title: '已复制，可粘贴分享', icon: 'success' })
      }
    })
  },

  /**
   * 获取连续训练周数
   */
  async getStreakInfo() {
    const history = await app.getWorkoutHistory(0)
    if (history.length === 0) return 0

    const trainedDates = new Set()
    history.forEach(w => {
      const d = new Date(w.date)
      trainedDates.add(d.toDateString())
    })

    let currentWeeks = 0
    let checkDate = new Date()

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
  }
})
