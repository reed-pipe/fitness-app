/**
 * IRON LOG - 个人力量训练记录
 * 使用微信云开发存储数据
 */

const cloudDB = require('./utils/cloud-db.js')

App({
  globalData: {
    // 用户信息
    userInfo: null,

    // 当前主题
    theme: 'light',

    // 云开发是否初始化
    cloudReady: false,

    // 用户设置缓存
    userSettings: null,

    // 预设训练动作库
    exercises: {
      chest: [
        { id: 'bench_press', name: '卧推', unit: 'kg', tips: '挺胸沉肩，杠铃下放至胸口，肘部约45度' },
        { id: 'incline_press', name: '上斜卧推', unit: 'kg', tips: '斜板30-45度，针对上胸，下放至锁骨下方' },
        { id: 'decline_press', name: '下斜卧推', unit: 'kg', tips: '斜板15-30度下斜，针对下胸' },
        { id: 'dumbbell_fly', name: '哑铃飞鸟', unit: 'kg', tips: '手臂微屈，感受胸肌拉伸，顶峰收缩' },
        { id: 'cable_crossover', name: '龙门架夹胸', unit: 'kg', tips: '保持手臂微屈，全程控制，感受胸肌收缩' },
        { id: 'dips', name: '双杠臂屈伸', unit: 'kg', tips: '身体前倾针对胸肌，直立针对三头' }
      ],
      back: [
        { id: 'deadlift', name: '硬拉', unit: 'kg', tips: '核心收紧，背部挺直，臀部发力，杠铃贴腿' },
        { id: 'pull_up', name: '引体向上', unit: 'kg', tips: '全程控制，下巴过杆，感受背阔肌发力' },
        { id: 'lat_pulldown', name: '高位下拉', unit: 'kg', tips: '挺胸，下拉至锁骨，感受背阔肌收缩' },
        { id: 'barbell_row', name: '杠铃划船', unit: 'kg', tips: '俯身45度，拉向腹部，挤压肩胛骨' },
        { id: 'seated_row', name: '坐姿划船', unit: 'kg', tips: '挺胸，拉向腹部，感受背部收缩' },
        { id: 't_bar_row', name: 'T杠划船', unit: 'kg', tips: '挺胸俯身，拉向胸口下方，挤压背部' }
      ],
      legs: [
        { id: 'squat', name: '深蹲', unit: 'kg', tips: '膝盖与脚尖同向，蹲至大腿平行或更低，核心收紧' },
        { id: 'leg_press', name: '腿举', unit: 'kg', tips: '脚放中高位，下放时膝盖不要内扣' },
        { id: 'leg_extension', name: '腿屈伸', unit: 'kg', tips: '顶峰收缩1秒，控制下放速度' },
        { id: 'leg_curl', name: '腿弯举', unit: 'kg', tips: '收缩腘绳肌，顶峰停顿，控制离心' },
        { id: 'calf_raise', name: '提踵', unit: 'kg', tips: '全程控制，顶峰挤压小腿，充分拉伸' },
        { id: 'lunge', name: '箭步蹲', unit: 'kg', tips: '前膝不超脚尖，后膝接近地面，保持平衡' }
      ],
      shoulders: [
        { id: 'overhead_press', name: '推举', unit: 'kg', tips: '核心收紧，杠铃沿直线上推，不要过度后仰' },
        { id: 'lateral_raise', name: '侧平举', unit: 'kg', tips: '小指略高于拇指，抬至肩膀高度，控制下放' },
        { id: 'front_raise', name: '前平举', unit: 'kg', tips: '手臂微屈，抬至眼睛高度，针对前束' },
        { id: 'rear_delt_fly', name: '俯身飞鸟', unit: 'kg', tips: '俯身与地面平行，向两侧展开，挤压后束' },
        { id: 'face_pull', name: '面拉', unit: 'kg', tips: '拉向面部，外旋手臂，挤压后束和斜方肌' },
        { id: 'shrug', name: '耸肩', unit: 'kg', tips: '垂直向上耸肩，顶峰停顿，针对斜方肌' }
      ],
      arms: [
        { id: 'barbell_curl', name: '杠铃弯举', unit: 'kg', tips: '大臂固定，只弯曲肘部，顶峰挤压二头' },
        { id: 'dumbbell_curl', name: '哑铃弯举', unit: 'kg', tips: '可加入旋转，大臂固定，感受二头收缩' },
        { id: 'hammer_curl', name: '锤式弯举', unit: 'kg', tips: '掌心相对，针对肱肌和前臂' },
        { id: 'tricep_pushdown', name: '三头下压', unit: 'kg', tips: '大臂固定于体侧，完全伸直手臂，挤压三头' },
        { id: 'skull_crusher', name: '仰卧臂屈伸', unit: 'kg', tips: '大臂垂直，只弯曲肘部，杠铃下放至额头上方' },
        { id: 'close_grip_press', name: '窄握卧推', unit: 'kg', tips: '窄于肩宽握距，肘部贴近身体，针对三头' }
      ],
      core: [
        { id: 'plank', name: '平板支撑', unit: 'sec', tips: '身体成一条直线，核心收紧，不要塌腰或翘臀' },
        { id: 'crunch', name: '卷腹', unit: 'reps', tips: '下背部贴地，卷起上背，感受腹肌收缩' },
        { id: 'leg_raise', name: '悬垂举腿', unit: 'reps', tips: '控制摆动，腿抬至与地面平行或更高' },
        { id: 'cable_crunch', name: '绳索卷腹', unit: 'kg', tips: '跪姿，卷曲上身，感受腹肌收缩' },
        { id: 'russian_twist', name: '俄罗斯转体', unit: 'kg', tips: '双脚离地，左右转动躯干，针对侧腹' }
      ]
    },

    // 部位中文映射
    muscleGroups: {
      chest: '胸',
      back: '背',
      legs: '腿',
      shoulders: '肩',
      arms: '臂',
      core: '核心'
    },

    // 预设训练模板
    templates: [
      {
        id: 'push',
        name: '推日训练',
        emoji: '💪',
        muscles: ['chest', 'shoulders', 'arms'],
        exercises: ['bench_press', 'incline_press', 'overhead_press', 'lateral_raise', 'tricep_pushdown']
      },
      {
        id: 'pull',
        name: '拉日训练',
        emoji: '🏋️',
        muscles: ['back', 'arms'],
        exercises: ['deadlift', 'pull_up', 'barbell_row', 'barbell_curl', 'face_pull']
      },
      {
        id: 'legs',
        name: '腿日训练',
        emoji: '🦵',
        muscles: ['legs', 'core'],
        exercises: ['squat', 'leg_press', 'leg_extension', 'leg_curl', 'calf_raise']
      },
      {
        id: 'upper',
        name: '上肢训练',
        emoji: '👆',
        muscles: ['chest', 'back', 'shoulders', 'arms'],
        exercises: ['bench_press', 'barbell_row', 'overhead_press', 'barbell_curl', 'tricep_pushdown']
      },
      {
        id: 'lower',
        name: '下肢训练',
        emoji: '👇',
        muscles: ['legs', 'core'],
        exercises: ['squat', 'deadlift', 'leg_press', 'leg_curl', 'calf_raise']
      }
    ]
  },

  onLaunch() {
    // 初始化云开发
    this.initCloud()
  },

  // 初始化云开发
  async initCloud() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
      return
    }

    try {
      wx.cloud.init({
        env: 'cloud1-0gxherm512302621',
        traceUser: true
      })

      this.globalData.cloudReady = true
      cloudDB.initDB()

      // 加载用户设置
      await this.loadUserSettings()

      console.log('云开发初始化成功')
    } catch (e) {
      console.error('云开发初始化失败:', e)
    }
  },

  // 加载用户设置
  async loadUserSettings() {
    try {
      const settings = await cloudDB.getUserSettings()
      this.globalData.userSettings = settings
      this.globalData.theme = settings.theme || 'light'
    } catch (e) {
      console.error('加载用户设置失败:', e)
    }
  },

  // 切换主题
  async toggleTheme() {
    const newTheme = this.globalData.theme === 'dark' ? 'light' : 'dark'
    this.globalData.theme = newTheme

    await cloudDB.updateUserSettings({ theme: newTheme })
    return newTheme
  },

  // 获取今日训练计划
  async getTodayPlan() {
    const settings = this.globalData.userSettings || await cloudDB.getUserSettings()
    const weekPlan = settings.weekPlan || {}
    const today = new Date().getDay()
    const templateId = weekPlan[today]
    if (!templateId) return null

    // 查找模板
    let template = this.globalData.templates.find(t => t.id === templateId)
    if (!template) {
      const customTemplates = await cloudDB.getCustomTemplates()
      template = customTemplates.find(t => t.id === templateId || t._id === templateId)
    }
    return template
  },

  // 设置周训练计划
  async setWeekPlan(dayOfWeek, templateId) {
    await cloudDB.setWeekPlan(dayOfWeek, templateId)
    // 更新缓存
    if (this.globalData.userSettings) {
      this.globalData.userSettings.weekPlan = this.globalData.userSettings.weekPlan || {}
      this.globalData.userSettings.weekPlan[dayOfWeek] = templateId
    }
  },

  // 保存训练记录
  async saveWorkout(workout) {
    try {
      const id = await cloudDB.saveWorkout(workout)
      return id
    } catch (e) {
      console.error('保存训练记录失败:', e)
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none'
      })
      return null
    }
  },

  // 获取训练历史
  async getWorkoutHistory(limit = 30) {
    return await cloudDB.getWorkoutHistory(limit)
  },

  // 获取今日训练
  async getTodayWorkout() {
    return await cloudDB.getTodayWorkout()
  },

  // 获取动作历史最佳记录（从缓存读取）
  async getExercisePR(exerciseId) {
    return await cloudDB.getExercisePR(exerciseId)
  },

  // 获取所有动作的PR记录
  async getAllPRs() {
    return await cloudDB.getAllPRs()
  },

  // 获取本周训练统计
  async getWeekStats() {
    return await cloudDB.getWeekStats()
  },

  // 成就定义
  achievements: [
    { id: 'first_workout', name: '第一步', desc: '完成第一次训练', icon: '🎯', condition: { type: 'workouts', value: 1 } },
    { id: 'workouts_10', name: '初见成效', desc: '累计完成10次训练', icon: '💪', condition: { type: 'workouts', value: 10 } },
    { id: 'workouts_50', name: '坚持不懈', desc: '累计完成50次训练', icon: '🔥', condition: { type: 'workouts', value: 50 } },
    { id: 'workouts_100', name: '百炼成钢', desc: '累计完成100次训练', icon: '🏆', condition: { type: 'workouts', value: 100 } },
    { id: 'volume_10000', name: '万斤之力', desc: '累计容量达到10000kg', icon: '⚡', condition: { type: 'volume', value: 10000 } },
    { id: 'volume_50000', name: '力拔山兮', desc: '累计容量达到50000kg', icon: '🦁', condition: { type: 'volume', value: 50000 } },
    { id: 'volume_100000', name: '举重若轻', desc: '累计容量达到100000kg', icon: '👑', condition: { type: 'volume', value: 100000 } },
    { id: 'streak_4', name: '习惯养成', desc: '连续训练4周', icon: '📅', condition: { type: 'streak', value: 4 } },
    { id: 'streak_12', name: '三月有成', desc: '连续训练12周', icon: '🌟', condition: { type: 'streak', value: 12 } }
  ],

  // 检查并解锁成就
  async checkAchievements() {
    const unlockedIds = await cloudDB.getUnlockedAchievements()
    const { totalWorkouts, totalVolume } = await cloudDB.getTotalStats()
    const streak = await cloudDB.calculateStreak()

    const newlyUnlocked = []

    for (const achievement of this.achievements) {
      if (unlockedIds.includes(achievement.id)) continue

      let unlocked = false
      const { type, value } = achievement.condition

      switch (type) {
        case 'workouts':
          unlocked = totalWorkouts >= value
          break
        case 'volume':
          unlocked = totalVolume >= value
          break
        case 'streak':
          unlocked = streak >= value
          break
      }

      if (unlocked) {
        await cloudDB.unlockAchievement(achievement.id)
        newlyUnlocked.push(achievement)
      }
    }

    return newlyUnlocked
  },

  // 获取所有成就状态
  async getAchievements() {
    const unlockedIds = await cloudDB.getUnlockedAchievements()
    return this.achievements.map(a => ({
      ...a,
      unlocked: unlockedIds.includes(a.id)
    }))
  },

  // 格式化重量显示
  formatWeight(weight) {
    return weight % 1 === 0 ? weight.toString() : weight.toFixed(1)
  },

  // 格式化日期
  formatDate(dateStr) {
    const date = new Date(dateStr)
    const month = date.getMonth() + 1
    const day = date.getDate()
    return `${month}.${day}`
  },

  // 获取动作的上次训练数据和建议重量
  async getExerciseSuggestion(exerciseId) {
    return await cloudDB.getExerciseSuggestion(exerciseId)
  },

  // ==================== 体重记录 ====================
  async saveBodyStat(stat) {
    return await cloudDB.saveBodyStat(stat)
  },

  async getBodyStats(limit = 30) {
    return await cloudDB.getBodyStats(limit)
  },

  async deleteBodyStat(id) {
    return await cloudDB.deleteBodyStat(id)
  },

  // ==================== 围度记录 ====================
  async saveBodyMeasurement(measurement) {
    return await cloudDB.saveBodyMeasurement(measurement)
  },

  async getBodyMeasurements(limit = 30) {
    return await cloudDB.getBodyMeasurements(limit)
  },

  // ==================== 自定义动作 ====================
  async getCustomExercises() {
    return await cloudDB.getCustomExercises()
  },

  async saveCustomExercise(exercise) {
    return await cloudDB.saveCustomExercise(exercise)
  },

  async deleteCustomExercise(id) {
    return await cloudDB.deleteCustomExercise(id)
  },

  // ==================== 自定义模板 ====================
  async getCustomTemplates() {
    return await cloudDB.getCustomTemplates()
  },

  async saveCustomTemplate(template) {
    return await cloudDB.saveCustomTemplate(template)
  },

  async updateCustomTemplate(id, updates) {
    return await cloudDB.updateCustomTemplate(id, updates)
  },

  async deleteCustomTemplate(id) {
    return await cloudDB.deleteCustomTemplate(id)
  },

  // ==================== 用户设置 ====================
  async getUserSettings() {
    if (this.globalData.userSettings) {
      return this.globalData.userSettings
    }
    const settings = await cloudDB.getUserSettings()
    this.globalData.userSettings = settings
    return settings
  },

  async updateUserSettings(updates) {
    const result = await cloudDB.updateUserSettings(updates)
    if (result && this.globalData.userSettings) {
      Object.assign(this.globalData.userSettings, updates)
    }
    return result
  }
})
