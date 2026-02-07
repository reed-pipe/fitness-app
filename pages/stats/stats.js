/**
 * IRON LOG - 统计页面逻辑
 */

const app = getApp()
const { formatDateChinese, debounce } = require('../../utils/utils')

Page({
  data: {
    periods: [
      { id: 'week', name: '本周' },
      { id: 'month', name: '本月' },
      { id: 'year', name: '本年' }
    ],
    currentPeriod: 'week',

    stats: {
      workoutCount: 0,
      totalSets: 0,
      totalVolume: 0,
      volumeChange: null, // 与上个周期对比
      volumeChangePercent: null
    },

    // 连续训练统计
    streak: {
      currentWeeks: 0,
      totalDays: 0
    },

    muscleStats: [],
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    currentMonth: '',
    calendarDays: [],
    workoutHistory: [],

    // 图表类型切换
    chartType: 'radar',
    radarData: [],
    radarPoints: '',
    balanceScore: 0,

    // 分享功能
    showShareModal: false,
    shareImagePath: '',
    shareWorkoutData: null,

    // 训练对比
    showCompareModal: false,
    compareWorkout1: null,
    compareWorkout2: null,
    compareResult: null,

    // 新增：趋势线图数据
    trendData: [],
    trendMax: 0,
    showTrendChart: false,

    // 新增：强度分布
    intensityData: [],
    showIntensityChart: false,

    // 新增：深度对比（按动作）
    exerciseCompareData: [],

    // 数据加载状态
    isLoading: false
  },

  onLoad() {
    this.initCalendar()
    // 缓存历史数据，避免重复查询
    this._historyCache = null
    this._historyCacheTime = 0
  },

  // 空操作函数，用于阻止事件冒泡
  noop() {},

  onShow() {
    this.refreshData()
  },

  // 选择周期
  selectPeriod(e) {
    const period = e.currentTarget.dataset.period
    this.setData({ currentPeriod: period })
    this.refreshData()
  },

  // 获取历史数据（带缓存）
  async getHistoryWithCache(forceRefresh = false) {
    const now = Date.now()
    const CACHE_DURATION = 30000 // 30秒缓存

    if (!forceRefresh && this._historyCache && (now - this._historyCacheTime) < CACHE_DURATION) {
      return this._historyCache
    }

    this._historyCache = await app.getWorkoutHistory(0)
    this._historyCacheTime = now
    return this._historyCache
  },

  // 刷新数据
  async refreshData() {
    this.setData({ isLoading: true })

    try {
      // 清除缓存以获取最新数据
      await this.getHistoryWithCache(true)

      await Promise.all([
        this.calculateStats(),
        this.calculateMuscleStats(),
        this.calculateRadarData(),
        this.calculateStreak(),
        this.loadHistory(),
        this.calculateTrendData(),
        this.calculateIntensityData()
      ])
    } catch (e) {
      console.error('刷新数据失败:', e)
    } finally {
      this.setData({ isLoading: false })
    }
  },

  /**
   * 计算趋势线数据（最近7天/30天的容量变化）
   */
  async calculateTrendData() {
    const history = await this.getHistoryWithCache()
    const now = new Date()
    const days = this.data.currentPeriod === 'week' ? 7 : 30

    // 生成日期范围
    const dateRange = []
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      d.setHours(0, 0, 0, 0)
      dateRange.push({
        date: d,
        dateKey: d.toDateString(),
        label: this.data.currentPeriod === 'week'
          ? ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
          : `${d.getMonth() + 1}/${d.getDate()}`,
        volume: 0,
        workouts: 0
      })
    }

    // 统计每天的容量
    history.forEach(workout => {
      const wDate = new Date(workout.date)
      wDate.setHours(0, 0, 0, 0)
      const dateKey = wDate.toDateString()

      const dayData = dateRange.find(d => d.dateKey === dateKey)
      if (dayData) {
        let volume = 0
        workout.exercises?.forEach(ex => {
          ex.sets?.forEach(set => {
            volume += (set.weight || 0) * (set.reps || 0)
          })
        })
        dayData.volume += volume
        dayData.workouts++
      }
    })

    // 计算最大值和百分比
    const maxVolume = Math.max(...dateRange.map(d => d.volume), 1)
    dateRange.forEach(d => {
      d.heightPercent = Math.round((d.volume / maxVolume) * 100)
      d.volumeFormatted = d.volume > 999 ? Math.round(d.volume / 1000) + 'k' : d.volume
    })

    this.setData({
      trendData: dateRange,
      trendMax: maxVolume
    })
  },

  /**
   * 计算训练强度分布（基于RPE）
   */
  async calculateIntensityData() {
    const history = await this.getHistoryWithCache()

    // RPE 分布统计
    const rpeDistribution = {
      easy: { label: '轻松', range: '6-7', count: 0, color: '#4CAF50' },
      moderate: { label: '中等', range: '7.5-8', count: 0, color: '#FF9800' },
      hard: { label: '困难', range: '8.5-9', count: 0, color: '#FF5722' },
      max: { label: '极限', range: '9.5-10', count: 0, color: '#F44336' },
      unknown: { label: '未记录', range: '-', count: 0, color: '#9E9E9E' }
    }

    let totalSets = 0

    history.forEach(workout => {
      workout.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          if (set.isWarmup) return

          totalSets++
          const rpe = set.rpe

          if (!rpe) {
            rpeDistribution.unknown.count++
          } else if (rpe <= 7) {
            rpeDistribution.easy.count++
          } else if (rpe <= 8) {
            rpeDistribution.moderate.count++
          } else if (rpe <= 9) {
            rpeDistribution.hard.count++
          } else {
            rpeDistribution.max.count++
          }
        })
      })
    })

    // 计算百分比
    const intensityData = Object.entries(rpeDistribution)
      .filter(([, data]) => data.count > 0)
      .map(([key, data]) => ({
        id: key,
        ...data,
        percent: totalSets > 0 ? Math.round((data.count / totalSets) * 100) : 0
      }))

    this.setData({ intensityData })
  },

  // 切换趋势图显示
  toggleTrendChart() {
    this.setData({ showTrendChart: !this.data.showTrendChart })
  },

  // 切换强度分布显示
  toggleIntensityChart() {
    this.setData({ showIntensityChart: !this.data.showIntensityChart })
  },

  // 切换图表类型
  setChartType(e) {
    const type = e.currentTarget.dataset.type
    this.setData({ chartType: type })
  },

  // 计算雷达图数据
  async calculateRadarData() {
    const muscleOrder = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core']
    const muscleNames = { chest: '胸', back: '背', legs: '腿', shoulders: '肩', arms: '臂', core: '核心' }
    const history = await this.getHistoryWithCache()

    // 统计各部位组数
    const muscleSets = {}
    muscleOrder.forEach(m => muscleSets[m] = 0)

    history.forEach(workout => {
      workout.exercises?.forEach(ex => {
        if (ex.muscle && muscleSets[ex.muscle] !== undefined) {
          muscleSets[ex.muscle] += ex.sets?.length || 0
        }
      })
    })

    // 找最大值
    const maxSets = Math.max(...Object.values(muscleSets), 1)

    // 计算雷达图数据点（六边形布局）
    const centerX = 50
    const centerY = 50
    const maxRadius = 40 // 最大半径百分比
    const radarData = []
    const points = []

    muscleOrder.forEach((muscle, i) => {
      const angle = (Math.PI / 2) + (i * 2 * Math.PI / 6) // 从顶部开始
      const ratio = muscleSets[muscle] / maxSets
      const r = maxRadius * ratio

      const x = centerX + r * Math.cos(-angle)
      const y = centerY + r * Math.sin(-angle)

      radarData.push({
        id: muscle,
        name: muscleNames[muscle],
        sets: muscleSets[muscle],
        x: x,
        y: y
      })

      points.push(`${x}% ${y}%`)
    })

    // 计算平衡度（标准差越小越平衡）
    const values = Object.values(muscleSets)
    const total = values.reduce((a, b) => a + b, 0)

    // 如果没有任何训练记录，平衡度为0
    let balanceScore = 0
    if (total > 0) {
      const avg = total / values.length
      const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length
      const stdDev = Math.sqrt(variance)
      const maxStdDev = avg || 1 // 避免除以0
      balanceScore = Math.round(Math.max(0, 100 - (stdDev / maxStdDev) * 100))
    }

    this.setData({
      radarData,
      radarPoints: points.join(', '),
      balanceScore
    })
  },

  // 计算统计数据
  async calculateStats() {
    const history = await this.getHistoryWithCache()
    const now = new Date()
    let startDate, prevStartDate, prevEndDate

    switch (this.data.currentPeriod) {
      case 'week':
        startDate = new Date(now)
        startDate.setDate(now.getDate() - now.getDay())
        startDate.setHours(0, 0, 0, 0)
        // 上周
        prevEndDate = new Date(startDate)
        prevStartDate = new Date(startDate)
        prevStartDate.setDate(prevStartDate.getDate() - 7)
        break
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1)
        // 上月
        prevStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
        prevEndDate = new Date(startDate) // 使用本月第一天作为上月结束边界
        break
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1)
        // 去年
        prevStartDate = new Date(now.getFullYear() - 1, 0, 1)
        prevEndDate = new Date(startDate) // 使用今年第一天作为去年结束边界
        break
    }

    // 本期数据
    const filtered = history.filter(w => new Date(w.date) >= startDate)
    let totalSets = 0
    let totalVolume = 0
    filtered.forEach(workout => {
      workout.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          totalSets++
          totalVolume += (set.weight || 0) * (set.reps || 0)
        })
      })
    })

    // 上期数据（用于对比）
    const prevFiltered = history.filter(w => {
      const d = new Date(w.date)
      return d >= prevStartDate && d < prevEndDate
    })
    let prevVolume = 0
    prevFiltered.forEach(workout => {
      workout.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          prevVolume += (set.weight || 0) * (set.reps || 0)
        })
      })
    })

    // 计算变化
    let volumeChange = null
    let volumeChangePercent = null
    if (prevVolume > 0) {
      volumeChange = totalVolume - prevVolume
      volumeChangePercent = Math.round((volumeChange / prevVolume) * 100)
    }

    this.setData({
      stats: {
        workoutCount: filtered.length,
        totalSets,
        totalVolume,
        volumeChange,
        volumeChangePercent
      }
    })
  },

  // 计算连续训练统计
  async calculateStreak() {
    const history = await this.getHistoryWithCache()
    if (history.length === 0) {
      this.setData({ streak: { currentWeeks: 0, totalDays: 0 } })
      return
    }

    // 获取所有训练日期（去重）
    const trainedDates = new Set()
    history.forEach(w => {
      const d = new Date(w.date)
      trainedDates.add(d.toDateString())
    })

    const totalDays = trainedDates.length

    // 计算连续训练周数（每周至少训练一次算作连续）
    const now = new Date()
    let currentWeeks = 0
    let checkDate = new Date(now)

    // 从本周开始往前检查
    while (true) {
      // 获取该周的周日
      const weekStart = new Date(checkDate)
      weekStart.setDate(checkDate.getDate() - checkDate.getDay())
      weekStart.setHours(0, 0, 0, 0)

      const weekEnd = new Date(weekStart)
      weekEnd.setDate(weekStart.getDate() + 7)

      // 检查该周是否有训练
      let hasTraining = false
      trainedDates.forEach(dateStr => {
        const d = new Date(dateStr)
        if (d >= weekStart && d < weekEnd) {
          hasTraining = true
        }
      })

      if (hasTraining) {
        currentWeeks++
        // 移动到上一周
        checkDate = new Date(weekStart)
        checkDate.setDate(checkDate.getDate() - 1)
      } else {
        // 如果当前周没有训练但是本周刚开始，给一次机会
        if (currentWeeks === 0 && checkDate.getDay() < 3) {
          checkDate = new Date(weekStart)
          checkDate.setDate(checkDate.getDate() - 1)
          continue
        }
        break
      }
    }

    this.setData({ streak: { currentWeeks, totalDays } })
  },

  // 计算部位统计
  async calculateMuscleStats() {
    const history = await this.getHistoryWithCache()
    const muscleSets = {}
    let maxSets = 0

    // 初始化
    Object.keys(app.globalData.muscleGroups).forEach(muscle => {
      muscleSets[muscle] = 0
    })

    // 统计
    history.forEach(workout => {
      workout.exercises?.forEach(ex => {
        if (ex.muscle && muscleSets[ex.muscle] !== undefined) {
          muscleSets[ex.muscle] += ex.sets?.length || 0
        }
      })
    })

    // 找最大值
    Object.values(muscleSets).forEach(sets => {
      if (sets > maxSets) maxSets = sets
    })

    // 格式化
    const muscleStats = Object.entries(app.globalData.muscleGroups).map(([id, name]) => ({
      id,
      name,
      sets: muscleSets[id],
      percentage: maxSets > 0 ? (muscleSets[id] / maxSets) * 100 : 0
    }))

    this.setData({ muscleStats })
  },

  // 初始化日历
  initCalendar() {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth()

    this.setData({
      currentMonth: `${year}年${month + 1}月`
    })

    this.renderCalendar(year, month)
  },

  // 渲染日历
  async renderCalendar(year, month) {
    const history = await this.getHistoryWithCache()
    const trainedDays = new Set()

    history.forEach(w => {
      const d = new Date(w.date)
      if (d.getFullYear() === year && d.getMonth() === month) {
        trainedDays.add(d.getDate())
      }
    })

    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const today = new Date()
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month

    const calendarDays = []

    // 填充空白
    for (let i = 0; i < firstDay; i++) {
      calendarDays.push({ empty: true })
    }

    // 填充日期
    for (let day = 1; day <= daysInMonth; day++) {
      calendarDays.push({
        day,
        trained: trainedDays.has(day),
        today: isCurrentMonth && today.getDate() === day
      })
    }

    this.setData({ calendarDays })
  },

  // 加载训练历史
  async loadHistory() {
    const allHistory = await this.getHistoryWithCache()
    const history = allHistory.slice(0, 20) // 取最近20条
    const workoutHistory = history.map(w => {
      const date = new Date(w.date)

      let totalSets = 0
      let totalVolume = 0

      w.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          totalSets++
          totalVolume += (set.weight || 0) * (set.reps || 0)
        })
      })

      const minutes = Math.floor((w.duration || 0) / 60)

      return {
        id: w._id || w.id,
        name: w.name || '自由训练',
        day: date.getDate(),
        month: `${date.getMonth() + 1}月`,
        durationFormatted: `${minutes} 分钟`,
        exerciseCount: w.exercises?.length || 0,
        totalSets,
        totalVolume
      }
    })

    this.setData({ workoutHistory })
  },

  // 查看训练详情
  viewWorkout(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/workout/workout?viewId=${id}`
    })
  },

  // 复制训练
  copyWorkout(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/workout/workout?copyId=${id}`
    })
  },

  // 分享训练
  async shareWorkout(e) {
    const id = e.currentTarget.dataset.id
    const history = await this.getHistoryWithCache()
    const workout = history.find(w => w._id === id || w.id === id)
    if (!workout) return

    this.setData({
      showShareModal: true,
      shareImagePath: '',
      shareWorkoutData: workout
    })

    // 延迟生成图片
    setTimeout(() => {
      this.generateShareImage(workout)
    }, 100)
  },

  // 生成分享图片（美化版）
  generateShareImage(workout) {
    const ctx = wx.createCanvasContext('shareCanvas')
    const width = 600
    const height = 800

    // 渐变背景
    const gradient = ctx.createLinearGradient(0, 0, width, height)
    gradient.addColorStop(0, '#1A1A2E')
    gradient.addColorStop(0.5, '#16213E')
    gradient.addColorStop(1, '#0F3460')
    ctx.setFillStyle(gradient)
    ctx.fillRect(0, 0, width, height)

    // 装饰圆形
    ctx.setFillStyle('rgba(255, 107, 44, 0.1)')
    ctx.beginPath()
    ctx.arc(-50, -50, 200, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(width + 50, height + 50, 250, 0, Math.PI * 2)
    ctx.fill()

    // 顶部装饰线
    ctx.setStrokeStyle('#FF6B2C')
    ctx.setLineWidth(4)
    ctx.beginPath()
    ctx.moveTo(50, 50)
    ctx.lineTo(200, 50)
    ctx.stroke()

    // APP 标识
    ctx.setFillStyle('#FF6B2C')
    ctx.setFontSize(20)
    ctx.setTextAlign('left')
    ctx.fillText('IRON LOG', 50, 90)

    // 训练完成标志
    ctx.setFillStyle('#FFFFFF')
    ctx.setFontSize(18)
    ctx.fillText('WORKOUT COMPLETE', 50, 120)

    // 训练名称
    ctx.setFillStyle('#FFFFFF')
    ctx.setFontSize(42)
    ctx.setTextAlign('left')
    ctx.fillText(workout.name || '自由训练', 50, 180)

    // 日期
    const date = new Date(workout.date)
    const dateStr = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
    ctx.setFillStyle('rgba(255, 255, 255, 0.6)')
    ctx.setFontSize(22)
    ctx.fillText(dateStr, 50, 220)

    // 统计数据
    let totalSets = 0
    let totalVolume = 0
    workout.exercises?.forEach(ex => {
      ex.sets?.forEach(set => {
        totalSets++
        totalVolume += (set.weight || 0) * (set.reps || 0)
      })
    })
    const minutes = Math.floor((workout.duration || 0) / 60)

    // 数据卡片区域
    const cardY = 260
    const cardWidth = (width - 120) / 3
    const cardHeight = 120
    const cardGap = 10

    // 动作数卡片
    this.drawStatCard(ctx, 50, cardY, cardWidth, cardHeight, workout.exercises?.length || 0, '动作', '#FF6B2C')
    // 组数卡片
    this.drawStatCard(ctx, 50 + cardWidth + cardGap, cardY, cardWidth, cardHeight, totalSets, '组数', '#4CAF50')
    // 容量卡片
    const volumeStr = totalVolume > 999 ? Math.round(totalVolume / 1000) + 'K' : String(totalVolume)
    this.drawStatCard(ctx, 50 + (cardWidth + cardGap) * 2, cardY, cardWidth, cardHeight, volumeStr, 'KG', '#2196F3')

    // 时长
    ctx.setFillStyle('rgba(255, 255, 255, 0.8)')
    ctx.setFontSize(24)
    ctx.setTextAlign('center')
    ctx.fillText(`⏱ 训练时长 ${minutes} 分钟`, width / 2, cardY + cardHeight + 50)

    // 动作列表区域
    const listY = 470
    ctx.setFillStyle('rgba(255, 255, 255, 0.05)')
    this.roundRect(ctx, 40, listY - 20, width - 80, 260, 16)
    ctx.fill()

    ctx.setFillStyle('#FF6B2C')
    ctx.setFontSize(20)
    ctx.setTextAlign('left')
    ctx.fillText('训练动作', 60, listY + 10)

    let y = listY + 50
    const maxItems = 5
    const exercises = workout.exercises?.slice(0, maxItems) || []

    exercises.forEach((ex) => {
      const setsCount = ex.sets?.length || 0
      const maxWeight = Math.max(...(ex.sets?.map(s => s.weight) || [0]))

      ctx.setFillStyle('#FFFFFF')
      ctx.setFontSize(22)
      ctx.fillText(ex.name, 60, y)

      ctx.setFillStyle('rgba(255, 255, 255, 0.6)')
      ctx.setTextAlign('right')
      ctx.fillText(`${setsCount}组 × ${maxWeight}kg`, width - 60, y)
      ctx.setTextAlign('left')

      y += 38
    })

    if ((workout.exercises?.length || 0) > maxItems) {
      ctx.setFillStyle('rgba(255, 255, 255, 0.4)')
      ctx.setFontSize(18)
      ctx.fillText(`+${workout.exercises.length - maxItems} 个动作`, 60, y)
    }

    // 底部水印区域
    ctx.setFillStyle('rgba(255, 107, 44, 0.2)')
    this.roundRect(ctx, 40, height - 70, width - 80, 50, 25)
    ctx.fill()

    ctx.setFillStyle('#FF6B2C')
    ctx.setFontSize(18)
    ctx.setTextAlign('center')
    ctx.fillText('💪 铁血训练 · 记录每一次进步', width / 2, height - 38)

    ctx.draw(false, () => {
      setTimeout(() => {
        wx.canvasToTempFilePath({
          canvasId: 'shareCanvas',
          success: (res) => {
            this.setData({ shareImagePath: res.tempFilePath })
          },
          fail: (err) => {
            console.error('生成图片失败', err)
            wx.showToast({
              title: '生成图片失败',
              icon: 'none'
            })
          }
        })
      }, 200)
    })
  },

  // 绘制统计卡片
  drawStatCard(ctx, x, y, w, h, value, label, color) {
    // 卡片背景
    ctx.setFillStyle('rgba(255, 255, 255, 0.1)')
    this.roundRect(ctx, x, y, w, h, 12)
    ctx.fill()

    // 顶部装饰线
    ctx.setFillStyle(color)
    this.roundRect(ctx, x, y, w, 4, 2)
    ctx.fill()

    // 数值
    ctx.setFillStyle('#FFFFFF')
    ctx.setFontSize(36)
    ctx.setTextAlign('center')
    ctx.fillText(String(value), x + w / 2, y + 55)

    // 标签
    ctx.setFillStyle('rgba(255, 255, 255, 0.6)')
    ctx.setFontSize(18)
    ctx.fillText(label, x + w / 2, y + 85)
  },

  // 绘制圆角矩形
  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.arcTo(x + w, y, x + w, y + r, r)
    ctx.lineTo(x + w, y + h - r)
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
    ctx.lineTo(x + r, y + h)
    ctx.arcTo(x, y + h, x, y + h - r, r)
    ctx.lineTo(x, y + r)
    ctx.arcTo(x, y, x + r, y, r)
    ctx.closePath()
  },

  // 隐藏分享弹窗
  hideShareModal() {
    this.setData({ showShareModal: false })
  },

  // 显示训练对比
  async showCompare(e) {
    const id = e.currentTarget.dataset.id
    const history = await this.getHistoryWithCache()
    const workout = history.find(w => w._id === id || w.id === id)
    if (!workout) return

    // 找到同名训练进行对比
    const currentId = workout._id || workout.id
    const sameNameWorkouts = history.filter(w => w.name === workout.name && (w._id || w.id) !== currentId)

    if (sameNameWorkouts.length === 0) {
      wx.showToast({ title: '没有同名训练可对比', icon: 'none' })
      return
    }

    // 取最近的一次同名训练
    const prevWorkout = sameNameWorkouts[0]

    // 计算对比数据
    const compareResult = this.calculateCompare(workout, prevWorkout)

    // 计算按动作的深度对比
    const exerciseCompareData = this.calculateExerciseCompare(workout, prevWorkout)

    this.setData({
      showCompareModal: true,
      compareWorkout1: workout,
      compareWorkout2: prevWorkout,
      compareResult,
      exerciseCompareData
    })
  },

  /**
   * 计算按动作的详细对比
   */
  calculateExerciseCompare(current, previous) {
    const currentExMap = {}
    const prevExMap = {}

    // 构建动作映射
    current.exercises?.forEach(ex => {
      let totalVolume = 0
      let maxWeight = 0
      let totalReps = 0
      let setCount = 0

      ex.sets?.forEach(set => {
        if (!set.isWarmup && set.weight && set.reps) {
          totalVolume += set.weight * set.reps
          maxWeight = Math.max(maxWeight, set.weight)
          totalReps += set.reps
          setCount++
        }
      })

      currentExMap[ex.id] = {
        name: ex.name,
        totalVolume,
        maxWeight,
        totalReps,
        setCount
      }
    })

    previous.exercises?.forEach(ex => {
      let totalVolume = 0
      let maxWeight = 0
      let totalReps = 0
      let setCount = 0

      ex.sets?.forEach(set => {
        if (!set.isWarmup && set.weight && set.reps) {
          totalVolume += set.weight * set.reps
          maxWeight = Math.max(maxWeight, set.weight)
          totalReps += set.reps
          setCount++
        }
      })

      prevExMap[ex.id] = {
        name: ex.name,
        totalVolume,
        maxWeight,
        totalReps,
        setCount
      }
    })

    // 合并对比
    const allExIds = new Set([...Object.keys(currentExMap), ...Object.keys(prevExMap)])
    const compareData = []

    allExIds.forEach(id => {
      const curr = currentExMap[id]
      const prev = prevExMap[id]

      if (curr && prev) {
        // 两次都有该动作
        compareData.push({
          id,
          name: curr.name,
          currentVolume: curr.totalVolume,
          prevVolume: prev.totalVolume,
          volumeChange: curr.totalVolume - prev.totalVolume,
          currentMaxWeight: curr.maxWeight,
          prevMaxWeight: prev.maxWeight,
          weightChange: curr.maxWeight - prev.maxWeight,
          isNew: false,
          isRemoved: false
        })
      } else if (curr) {
        // 新增动作
        compareData.push({
          id,
          name: curr.name,
          currentVolume: curr.totalVolume,
          prevVolume: 0,
          volumeChange: curr.totalVolume,
          currentMaxWeight: curr.maxWeight,
          prevMaxWeight: 0,
          weightChange: 0,
          isNew: true,
          isRemoved: false
        })
      } else if (prev) {
        // 移除的动作
        compareData.push({
          id,
          name: prev.name,
          currentVolume: 0,
          prevVolume: prev.totalVolume,
          volumeChange: -prev.totalVolume,
          currentMaxWeight: 0,
          prevMaxWeight: prev.maxWeight,
          weightChange: 0,
          isNew: false,
          isRemoved: true
        })
      }
    })

    // 按容量变化排序
    return compareData.sort((a, b) => b.volumeChange - a.volumeChange)
  },

  // 计算训练对比
  calculateCompare(current, previous) {
    const getStats = (workout) => {
      let totalSets = 0
      let totalVolume = 0
      let totalReps = 0
      workout.exercises?.forEach(ex => {
        ex.sets?.forEach(set => {
          if (!set.isWarmup) {
            totalSets++
            totalVolume += (set.weight || 0) * (set.reps || 0)
            totalReps += set.reps || 0
          }
        })
      })
      return { totalSets, totalVolume, totalReps, duration: workout.duration || 0 }
    }

    const currentStats = getStats(current)
    const prevStats = getStats(previous)

    return {
      volumeChange: currentStats.totalVolume - prevStats.totalVolume,
      volumeChangePercent: prevStats.totalVolume > 0
        ? Math.round((currentStats.totalVolume - prevStats.totalVolume) / prevStats.totalVolume * 100)
        : 0,
      setsChange: currentStats.totalSets - prevStats.totalSets,
      repsChange: currentStats.totalReps - prevStats.totalReps,
      durationChange: currentStats.duration - prevStats.duration,
      currentStats,
      prevStats
    }
  },

  // 隐藏对比弹窗
  hideCompareModal() {
    this.setData({ showCompareModal: false })
  },

  // 保存分享图片到相册
  saveShareImage() {
    if (!this.data.shareImagePath) {
      wx.showToast({
        title: '图片还在生成中',
        icon: 'none'
      })
      return
    }

    wx.saveImageToPhotosAlbum({
      filePath: this.data.shareImagePath,
      success: () => {
        wx.showToast({
          title: '已保存到相册',
          icon: 'success'
        })
        this.setData({ showShareModal: false })
      },
      fail: (err) => {
        if (err.errMsg.includes('auth deny')) {
          wx.showModal({
            title: '需要授权',
            content: '请允许保存图片到相册',
            success: (res) => {
              if (res.confirm) {
                wx.openSetting()
              }
            }
          })
        } else {
          wx.showToast({
            title: '保存失败',
            icon: 'none'
          })
        }
      }
    })
  }
})
