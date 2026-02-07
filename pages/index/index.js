/**
 * IRON LOG - 首页逻辑
 */

const app = getApp()
const cloudDB = require('../../utils/cloud-db')
const { formatDate, formatVolume, calculateWorkoutStats } = require('../../utils/utils')

Page({
  data: {
    currentDate: '',
    weekStats: {
      workoutCount: 0,
      totalSets: 0,
      totalVolume: 0,
      musclesWorked: []
    },
    muscleList: [],
    templates: [],
    muscleGroups: {},
    recentWorkouts: [],
    todayWorkout: null,
    todayPlan: null, // 今日训练计划
    weeklyGoal: 4, // 每周训练目标
    goalProgress: 0, // 目标完成进度百分比

    // 每日激励语
    dailyQuote: '',
    dailyQuoteAuthor: '',

    // 新增：未完成训练（继续训练功能）
    incompleteWorkout: null,

    // 新增：今日推荐（基于训练历史和周计划）
    todayRecommendation: null,

    // 新增：上周对比
    weekComparison: null,

    // 新增：连续训练日历
    streakDays: 0,
    streakCalendar: [], // 最近14天的训练情况

    // 骨架屏
    isLoading: true
  },

  // 激励语库
  quotes: [
    { text: '每一次训练都是在投资自己', author: '阿诺德·施瓦辛格' },
    { text: '痛苦是暂时的，放弃是永远的', author: '兰斯·阿姆斯特朗' },
    { text: '没有捷径，只有坚持', author: '罗尼·库尔曼' },
    { text: '今天的汗水，明天的力量', author: '健身格言' },
    { text: '身体是灵魂的居所，保持它强壮', author: '苏格拉底' },
    { text: '训练不是为了完美，而是为了进步', author: '健身格言' },
    { text: '你唯一的对手是昨天的自己', author: '健身格言' },
    { text: '坚持是平凡走向卓越的桥梁', author: '健身格言' },
    { text: '强壮的意志创造强壮的身体', author: '托马斯·杰斐逊' },
    { text: '挑战极限，突破自我', author: '健身格言' },
    { text: '训练时流的每一滴汗都算数', author: '健身格言' },
    { text: '肌肉不会说谎，它记录你的努力', author: '健身格言' },
    { text: '今天练腿，明天称王', author: '健身格言' },
    { text: '举起的不只是铁，更是自信', author: '健身格言' },
    { text: '健身房里没有奇迹，只有日复一日', author: '健身格言' }
  ],

  onLoad() {
    this.initPage()
  },

  onShow() {
    this.refreshData()
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.refreshData()
    // 停止下拉刷新动画
    setTimeout(() => {
      wx.stopPullDownRefresh()
      wx.vibrateShort({ type: 'light' })
    }, 800)
  },

  // 初始化页面
  initPage() {
    // 设置日期
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')
    const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
    const weekDay = weekDays[now.getDay()]

    this.setData({
      currentDate: `${year}.${month}.${day} ${weekDay}`,
      templates: app.globalData.templates,
      muscleGroups: app.globalData.muscleGroups
    })

    // 初始化部位列表
    const muscleList = Object.entries(app.globalData.muscleGroups).map(([id, name]) => ({
      id,
      name,
      active: false
    }))
    this.setData({ muscleList })

    // 获取每日激励语
    this.getDailyQuote()
  },

  // 获取每日激励语（基于日期，每天固定一条）
  getDailyQuote() {
    const now = new Date()
    const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24))
    const quoteIndex = dayOfYear % this.quotes.length
    const quote = this.quotes[quoteIndex]

    this.setData({
      dailyQuote: quote.text,
      dailyQuoteAuthor: quote.author
    })
  },

  // 刷新数据
  async refreshData() {
    this.setData({ isLoading: true })

    try {
      // 并行获取数据
      const [weekStats, todayWorkout, todayPlan, settings, history, incompleteWorkout, streakHistory] = await Promise.all([
        app.getWeekStats(),
        app.getTodayWorkout(),
        app.getTodayPlan(),
        app.getUserSettings(),
        app.getWorkoutHistory(5),
        cloudDB.getIncompleteWorkout(),
        app.getWorkoutHistory(60) // 获取60天历史用于计算连续天数
      ])

      // 更新周统计
      this.setData({ weekStats })

      // 更新部位指示器
      const muscleList = this.data.muscleList.map(m => ({
        ...m,
        active: weekStats.musclesWorked.includes(m.id)
      }))
      this.setData({ muscleList })

      // 更新今日状态
      this.setData({ todayWorkout, todayPlan })

      // 更新未完成训练
      this.setData({ incompleteWorkout })

      // 更新训练目标
      const weeklyGoal = settings.weeklyGoal || 4
      const goalProgress = Math.min(100, Math.round((weekStats.workoutCount / weeklyGoal) * 100))
      this.setData({ weeklyGoal, goalProgress })

      // 生成今日推荐
      const todayRecommendation = this.generateRecommendation(weekStats, todayPlan, settings)
      this.setData({ todayRecommendation })

      // 处理最近训练
      const recentWorkouts = history.map(w => {
        const stats = calculateWorkoutStats(w.exercises)
        return {
          id: w._id || w.id,
          name: w.name || '自由训练',
          dateFormatted: formatDate(w.date),
          exerciseCount: w.exercises?.length || 0,
          totalSets: stats.totalSets,
          totalVolume: stats.totalVolume,
          totalVolumeFormatted: formatVolume(stats.totalVolume)
        }
      })
      this.setData({ recentWorkouts })

      // 计算连续训练天数和日历
      this.calculateStreak(streakHistory)
    } catch (e) {
      console.error('刷新数据失败:', e)
    } finally {
      this.setData({ isLoading: false })
    }
  },

  /**
   * 生成今日训练推荐
   * 基于周计划、训练历史、休息天数等因素
   */
  generateRecommendation(weekStats, todayPlan, settings) {
    // 如果有周计划，优先推荐周计划
    if (todayPlan) {
      return {
        type: 'plan',
        title: '今日计划',
        desc: todayPlan.name,
        template: todayPlan,
        reason: '按照周计划安排'
      }
    }

    // 分析哪些部位需要训练
    const allMuscles = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core']
    const trainedMuscles = weekStats.musclesWorked || []
    const untrainedMuscles = allMuscles.filter(m => !trainedMuscles.includes(m))

    // 如果有未训练的部位，推荐相关模板
    if (untrainedMuscles.length > 0) {
      const templates = app.globalData.templates
      const muscleGroups = app.globalData.muscleGroups

      // 找到包含未训练部位的模板
      for (const template of templates) {
        const templateMuscles = template.muscles || []
        const hasUntrainedMuscle = templateMuscles.some(m => untrainedMuscles.includes(m))
        if (hasUntrainedMuscle) {
          const targetMuscle = templateMuscles.find(m => untrainedMuscles.includes(m))
          return {
            type: 'suggest',
            title: '推荐训练',
            desc: template.name,
            template: template,
            reason: `本周还没练${muscleGroups[targetMuscle] || '这个部位'}`
          }
        }
      }
    }

    // 检查是否需要休息
    const daysThisWeek = weekStats.workoutCount || 0
    const goalPerWeek = settings.weeklyGoal || 4

    if (daysThisWeek >= goalPerWeek) {
      return {
        type: 'rest',
        title: '休息日',
        desc: '本周目标已达成',
        reason: '适当休息有助于恢复'
      }
    }

    // 默认推荐
    return {
      type: 'free',
      title: '自由训练',
      desc: '选择你喜欢的训练',
      reason: '根据状态自由安排'
    }
  },

  // 开始模板训练
  startWorkout(e) {
    const template = e.currentTarget.dataset.template
    wx.navigateTo({
      url: `/pages/workout/workout?templateId=${template.id}`
    })
  },

  // 开始自定义训练
  startCustomWorkout() {
    wx.navigateTo({
      url: '/pages/workout/workout'
    })
  },

  // 查看训练详情
  viewWorkout(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/workout/workout?viewId=${id}`
    })
  },

  // 跳转到统计页
  goToStats() {
    wx.switchTab({
      url: '/pages/stats/stats'
    })
  },

  // 开始今日计划
  startTodayPlan() {
    if (this.data.todayPlan) {
      wx.navigateTo({
        url: `/pages/workout/workout?templateId=${this.data.todayPlan.id}`
      })
    }
  },

  // 新增：继续未完成的训练
  continueWorkout() {
    if (this.data.incompleteWorkout) {
      wx.navigateTo({
        url: '/pages/workout/workout?continue=true'
      })
    }
  },

  // 新增：放弃未完成的训练
  discardIncompleteWorkout() {
    wx.showModal({
      title: '确认放弃',
      content: '确定要放弃这次未完成的训练吗？',
      confirmColor: '#FF6B2C',
      success: (res) => {
        if (res.confirm) {
          cloudDB.clearIncompleteWorkout()
          this.setData({ incompleteWorkout: null })
          wx.showToast({
            title: '已清除',
            icon: 'none'
          })
        }
      }
    })
  },

  // 新增：开始推荐训练
  startRecommendation() {
    const rec = this.data.todayRecommendation
    if (!rec) return

    if (rec.type === 'rest') {
      wx.showToast({
        title: '今天好好休息吧',
        icon: 'none'
      })
      return
    }

    if (rec.template) {
      wx.navigateTo({
        url: `/pages/workout/workout?templateId=${rec.template.id || rec.template._id}`
      })
    } else {
      wx.navigateTo({
        url: '/pages/workout/workout'
      })
    }
  },

  /**
   * 计算连续训练天数和生成日历数据
   */
  calculateStreak(history) {
    // 构建训练日期Set（只保留日期部分）
    const trainedDates = new Set()
    history.forEach(w => {
      if (w.date) {
        const d = new Date(w.date)
        trainedDates.add(d.toDateString())
      }
    })

    // 计算连续天数（从今天往回数）
    let streakDays = 0
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    for (let i = 0; i < 60; i++) {
      const checkDate = new Date(today)
      checkDate.setDate(today.getDate() - i)

      if (trainedDates.has(checkDate.toDateString())) {
        streakDays++
      } else if (i > 0) {
        // 如果不是今天，中断连续
        break
      }
      // i === 0 时（今天）如果没训练，继续检查昨天开始的连续
    }

    // 如果今天没训练但昨天有训练，从昨天开始计算
    if (!trainedDates.has(today.toDateString())) {
      streakDays = 0
      for (let i = 1; i < 60; i++) {
        const checkDate = new Date(today)
        checkDate.setDate(today.getDate() - i)
        if (trainedDates.has(checkDate.toDateString())) {
          streakDays++
        } else {
          break
        }
      }
    }

    // 生成最近14天的日历数据
    const weekDays = ['日', '一', '二', '三', '四', '五', '六']
    const calendarDays = []

    for (let i = 13; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      calendarDays.push({
        date: d.toDateString(),
        day: d.getDate(),
        weekday: weekDays[d.getDay()],
        trained: trainedDates.has(d.toDateString()),
        isToday: i === 0
      })
    }

    this.setData({
      streakDays,
      streakCalendar: calendarDays
    })
  },

  // 新增：点击部位查看详情
  onMuscleClick(e) {
    const muscle = e.currentTarget.dataset.muscle
    const isActive = e.currentTarget.dataset.active

    if (isActive) {
      wx.showToast({
        title: `本周已训练${this.data.muscleGroups[muscle.id]}部`,
        icon: 'none'
      })
    } else {
      // 找到包含该部位的模板
      const templates = this.data.templates
      const template = templates.find(t => (t.muscles || []).includes(muscle.id))

      if (template) {
        wx.showModal({
          title: `${this.data.muscleGroups[muscle.id]}部未训练`,
          content: `推荐使用"${template.name}"模板训练该部位`,
          confirmText: '去训练',
          confirmColor: '#FF6B2C',
          success: (res) => {
            if (res.confirm) {
              wx.navigateTo({
                url: `/pages/workout/workout?templateId=${template.id}`
              })
            }
          }
        })
      }
    }
  }
})
