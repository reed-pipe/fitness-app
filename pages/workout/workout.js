/**
 * IRON LOG - 训练页面逻辑
 */

const app = getApp()
const cloudDB = require('../../utils/cloud-db')
const { debounce, formatWeight, validateExerciseName, calculateWorkoutStats, generateId } = require('../../utils/utils')
const { SEARCH, VALIDATION } = require('../../utils/constants')

Page({
  data: {
    // 训练状态
    isTraining: false,
    workoutName: '',
    startTime: null,
    duration: 0,
    formatDuration: '00:00',

    // 训练数据
    exercises: [],
    totalSets: 0,
    totalVolume: 0,

    // 休息计时器
    showRestTimer: false,
    restTime: 90,
    restTimeDisplay: '01:30',
    restProgress: 100,

    // 动作选择器
    showPicker: false,
    currentMuscle: 'chest',
    muscleList: [],
    filteredExercises: [],

    // 模板ID
    templateId: null,

    // PR 庆祝弹窗
    showPRModal: false,
    prData: {},

    // 自定义动作
    showCustomModal: false,
    customExercise: {
      name: '',
      muscle: 'chest'
    },

    // 动作搜索
    searchKeyword: '',

    // 超级组
    supersetMode: false,
    supersetTargetIndex: null,

    // 快速添加模式
    quickAddMode: false,
    addedExerciseIds: [], // 已添加的动作ID列表

    // 快捷输入（支持80×8格式）
    quickSetInputs: {}, // 每个动作的快捷输入值 { exerciseIndex: '80×8' }

    // 庆祝动画
    showCelebration: false,
    celebrationData: {
      totalVolume: 0,
      totalSets: 0,
      duration: 0,
      isNewPR: false
    },
    confettiItems: [], // 纸屑粒子

    // 呼吸引导
    breathPhase: 'inhale', // inhale, hold, exhale
    breathProgress: 0,
    breathText: '吸气'
  },

  // 计时器引用
  durationTimer: null,
  restTimer: null,
  breathTimer: null,

  // 空操作函数，用于阻止事件冒泡
  noop() {},

  onLoad(options) {
    this.initMuscleList()

    // 初始化防抖搜索
    this.debouncedSearch = debounce((keyword) => {
      this.doFilterExercises(keyword)
    }, SEARCH.DEBOUNCE_DELAY)

    if (options.templateId) {
      this.loadTemplate(options.templateId)
    }

    if (options.viewId) {
      this.loadWorkout(options.viewId)
    }

    if (options.copyId) {
      this.copyWorkout(options.copyId)
    }

    // 继续未完成的训练
    if (options.continue === 'true') {
      this.continueIncompleteWorkout()
    }
  },

  onUnload() {
    this.clearTimers()
    // 如果正在训练且有数据，保存为未完成训练
    if (this.data.isTraining && this.data.exercises.length > 0) {
      this.saveIncompleteWorkout()
    }
  },

  onHide() {
    // 切换到后台时也保存进度
    if (this.data.isTraining && this.data.exercises.length > 0) {
      this.saveIncompleteWorkout()
    }
  },

  /**
   * 保存未完成的训练到本地
   */
  saveIncompleteWorkout() {
    const incompleteData = {
      name: this.data.workoutName || '训练进行中',
      exercises: this.data.exercises,
      startTime: this.data.startTime,
      duration: this.data.duration,
      templateId: this.data.templateId
    }
    cloudDB.saveIncompleteWorkout(incompleteData)
  },

  /**
   * 继续未完成的训练
   */
  async continueIncompleteWorkout() {
    const incomplete = await cloudDB.getIncompleteWorkout()
    if (!incomplete) {
      wx.showToast({ title: '没有找到未完成的训练', icon: 'none' })
      return
    }

    this.setData({
      workoutName: incomplete.name || '继续训练',
      exercises: incomplete.exercises || [],
      templateId: incomplete.templateId,
      isTraining: true,
      startTime: incomplete.startTime || Date.now(),
      duration: incomplete.duration || 0
    })

    this.startDurationTimer()
    this.updateStats()

    // 清除本地保存的未完成训练
    cloudDB.clearIncompleteWorkout()

    wx.showToast({ title: '已恢复训练', icon: 'success' })
  },

  // 初始化部位列表
  initMuscleList() {
    const muscleList = Object.entries(app.globalData.muscleGroups).map(([id, name]) => ({
      id,
      name
    }))
    this.setData({ muscleList })
    this.filterExercises('chest')
  },

  // 加载训练模板
  async loadTemplate(templateId) {
    // 先从预设模板中查找，再从自定义模板中查找
    let template = app.globalData.templates.find(t => t.id === templateId)
    if (!template) {
      const customTemplates = await app.getCustomTemplates()
      template = customTemplates.find(t => t.id === templateId || t._id === templateId)
    }
    if (!template) return

    // 获取自定义动作列表
    const customExercises = await app.getCustomExercises()

    const exercises = []
    for (const exId of template.exercises) {
      // 先在预设动作中查找
      let found = false
      for (const [muscle, exList] of Object.entries(app.globalData.exercises)) {
        const exercise = exList.find(e => e.id === exId)
        if (exercise) {
          const [pr, suggestion] = await Promise.all([
            app.getExercisePR(exId),
            app.getExerciseSuggestion(exId)
          ])
          exercises.push({
            ...exercise,
            muscle,
            pr: pr.maxWeight || null,
            suggestion,
            sets: [
              { weight: '', reps: '', completed: false, prevWeight: pr.maxWeight || null, isWarmup: false, rpe: null }
            ]
          })
          found = true
          break
        }
      }

      // 如果没找到，在自定义动作中查找
      if (!found) {
        const customEx = customExercises.find(e => e.id === exId)
        if (customEx) {
          const [pr, suggestion] = await Promise.all([
            app.getExercisePR(exId),
            app.getExerciseSuggestion(exId)
          ])
          exercises.push({
            ...customEx,
            pr: pr.maxWeight || null,
            suggestion,
            sets: [
              { weight: '', reps: '', completed: false, prevWeight: pr.maxWeight || null, isWarmup: false, rpe: null }
            ]
          })
        }
      }
    }

    this.setData({
      workoutName: template.name,
      exercises,
      templateId
    })
    this.updateStats()
  },

  // 加载历史训练记录（查看模式）
  async loadWorkout(workoutId) {
    const history = await app.getWorkoutHistory()
    const workout = history.find(w => w._id === workoutId || w.id === workoutId)
    if (!workout) return

    this.setData({
      workoutName: workout.name,
      exercises: workout.exercises,
      isTraining: false
    })
    this.updateStats()

    wx.setNavigationBarTitle({ title: '训练详情' })
  },

  // 复制历史训练作为新训练模板
  async copyWorkout(workoutId) {
    const history = await app.getWorkoutHistory()
    const workout = history.find(w => w._id === workoutId || w.id === workoutId)
    if (!workout) return

    // 复制动作但重置组数状态
    const exercises = []
    for (const ex of workout.exercises) {
      const pr = await app.getExercisePR(ex.id)
      exercises.push({
        ...ex,
        pr: pr.maxWeight || null,
        note: '', // 清空笔记
        sets: ex.sets.map(set => ({
          weight: set.weight,
          reps: set.reps,
          completed: false,
          prevWeight: set.weight // 上次使用的重量
        }))
      })
    }

    this.setData({
      workoutName: workout.name,
      exercises,
      isTraining: false
    })
    this.updateStats()

    wx.setNavigationBarTitle({ title: '开始训练' })
    wx.showToast({
      title: '已复制训练模板',
      icon: 'success'
    })
  },

  // 开始训练
  startTraining() {
    this.setData({
      isTraining: true,
      startTime: Date.now()
    })
    this.startDurationTimer()

    // 保持屏幕常亮
    wx.setKeepScreenOn({ keepScreenOn: true })

    // 震动反馈
    this.vibrateLight()
  },

  // 开始计时
  startDurationTimer() {
    this.durationTimer = setInterval(() => {
      const duration = Math.floor((Date.now() - this.data.startTime) / 1000)
      const minutes = Math.floor(duration / 60).toString().padStart(2, '0')
      const seconds = (duration % 60).toString().padStart(2, '0')
      this.setData({
        duration,
        formatDuration: `${minutes}:${seconds}`
      })
    }, 1000)
  },

  // 清除计时器
  clearTimers() {
    if (this.durationTimer) {
      clearInterval(this.durationTimer)
      this.durationTimer = null
    }
    if (this.restTimer) {
      clearInterval(this.restTimer)
      this.restTimer = null
    }
    if (this.breathTimer) {
      clearInterval(this.breathTimer)
      this.breathTimer = null
    }
    // 关闭屏幕常亮
    wx.setKeepScreenOn({ keepScreenOn: false })
  },

  // 震动反馈 - 轻触
  vibrateLight() {
    wx.vibrateShort({ type: 'light' })
  },

  // 震动反馈 - 中等
  vibrateMedium() {
    wx.vibrateShort({ type: 'medium' })
  },

  // 震动反馈 - 重
  vibrateHeavy() {
    wx.vibrateShort({ type: 'heavy' })
  },

  // 更新训练统计（热身组不计入容量）
  updateStats() {
    let totalSets = 0
    let totalVolume = 0

    this.data.exercises.forEach(ex => {
      ex.sets.forEach(set => {
        if (set.completed) {
          totalSets++
          // 热身组不计入容量统计
          if (!set.isWarmup) {
            totalVolume += (parseFloat(set.weight) || 0) * (parseInt(set.reps, 10) || 0)
          }
        }
      })
    })

    this.setData({ totalSets, totalVolume })
  },

  // 显示动作选择器
  showExercisePicker() {
    // 记录当前已添加的动作ID
    const addedExerciseIds = this.data.exercises.map(e => e.id)
    this.setData({
      showPicker: true,
      quickAddMode: true, // 默认开启快速添加模式
      addedExerciseIds
    })
  },

  // 隐藏动作选择器
  hidePicker() {
    this.setData({
      showPicker: false,
      quickAddMode: false,
      addedExerciseIds: []
    })
  },

  // 完成添加（快速添加模式）
  finishAddingExercises() {
    this.hidePicker()
  },

  // 选择部位
  selectMuscle(e) {
    const muscle = e.currentTarget.dataset.muscle
    this.setData({ currentMuscle: muscle })
    this.filterExercises(muscle)
  },

  // 筛选动作（包括自定义动作和搜索）
  async filterExercises(muscle) {
    const keyword = this.data.searchKeyword.toLowerCase().trim()
    const customExercises = await app.getCustomExercises()

    let exercises = []

    if (keyword) {
      // 搜索模式：搜索所有部位的动作
      Object.entries(app.globalData.exercises).forEach(([m, exList]) => {
        exList.forEach(ex => {
          if (ex.name.toLowerCase().includes(keyword)) {
            exercises.push({ ...ex, muscle: m })
          }
        })
      })
      // 搜索自定义动作
      customExercises.forEach(ex => {
        if (ex.name.toLowerCase().includes(keyword)) {
          exercises.push({ ...ex, isCustom: true })
        }
      })
    } else {
      // 普通模式：按部位筛选
      const builtinExercises = app.globalData.exercises[muscle] || []
      const filteredCustom = customExercises
        .filter(e => e.muscle === muscle)
        .map(e => ({ ...e, isCustom: true }))
      exercises = [...builtinExercises, ...filteredCustom]
    }

    this.setData({ filteredExercises: exercises })
  },

  // 搜索输入（使用防抖优化）
  onSearchInput(e) {
    const keyword = e.detail.value
    this.setData({ searchKeyword: keyword })
    // 使用防抖函数延迟搜索
    this.debouncedSearch(keyword)
  },

  /**
   * 实际执行搜索过滤（被防抖包装）
   */
  async doFilterExercises(keyword) {
    const customExercises = await app.getCustomExercises()
    const searchTerm = keyword.toLowerCase().trim()

    let exercises = []

    if (searchTerm) {
      // 搜索模式：搜索所有部位的动作
      Object.entries(app.globalData.exercises).forEach(([m, exList]) => {
        exList.forEach(ex => {
          if (ex.name.toLowerCase().includes(searchTerm)) {
            exercises.push({ ...ex, muscle: m })
          }
        })
      })
      // 搜索自定义动作
      customExercises.forEach(ex => {
        if (ex.name.toLowerCase().includes(searchTerm)) {
          exercises.push({ ...ex, isCustom: true })
        }
      })
    } else {
      // 普通模式：按当前部位筛选
      const muscle = this.data.currentMuscle
      const builtinExercises = app.globalData.exercises[muscle] || []
      const filteredCustom = customExercises
        .filter(e => e.muscle === muscle)
        .map(e => ({ ...e, isCustom: true }))
      exercises = [...builtinExercises, ...filteredCustom]
    }

    this.setData({ filteredExercises: exercises })
  },

  // 清除搜索
  clearSearch() {
    this.setData({ searchKeyword: '' })
    this.filterExercises(this.data.currentMuscle)
  },

  // 选择动作（支持快速添加模式）
  async selectExercise(e) {
    const exercise = e.currentTarget.dataset.exercise

    // 检查是否已添加
    if (this.data.addedExerciseIds.includes(exercise.id)) {
      wx.showToast({ title: '已添加该动作', icon: 'none' })
      return
    }

    const [pr, suggestion] = await Promise.all([
      app.getExercisePR(exercise.id),
      app.getExerciseSuggestion(exercise.id)
    ])

    const newExercise = {
      ...exercise,
      muscle: exercise.muscle || this.data.currentMuscle,
      pr: pr.maxWeight || null,
      suggestion, // 渐进超负荷建议
      sets: [
        {
          weight: '',
          reps: '',
          completed: false,
          prevWeight: pr.maxWeight || null,
          isWarmup: false, // 热身组标记
          rpe: null // RPE疲劳度
        }
      ]
    }

    const exercises = [...this.data.exercises]
    const addedExerciseIds = [...this.data.addedExerciseIds, exercise.id]

    // 超级组模式
    if (this.data.supersetMode && this.data.supersetTargetIndex !== null) {
      const targetIndex = this.data.supersetTargetIndex
      // 在目标动作后插入新动作
      const newIndex = targetIndex + 1
      newExercise.supersetWith = targetIndex
      exercises.splice(newIndex, 0, newExercise)
      exercises[targetIndex].supersetWith = newIndex

      this.setData({
        exercises,
        showPicker: false,
        supersetMode: false,
        supersetTargetIndex: null,
        addedExerciseIds: []
      })
      wx.showToast({ title: '已添加超级组', icon: 'success' })
    } else {
      exercises.push(newExercise)

      // 快速添加模式：不关闭选择器
      if (this.data.quickAddMode) {
        this.setData({
          exercises,
          addedExerciseIds
        })
        this.vibrateLight()
        wx.showToast({ title: `已添加 ${exercise.name}`, icon: 'none', duration: 800 })
      } else {
        this.setData({
          exercises,
          showPicker: false
        })
      }
    }
  },

  // 移除动作
  removeExercise(e) {
    const index = e.currentTarget.dataset.index
    wx.showModal({
      title: '删除动作',
      content: '确定删除这个动作及所有组数？',
      confirmText: '删除',
      confirmColor: '#FF3B30',
      success: (res) => {
        if (res.confirm) {
          const exercises = [...this.data.exercises]
          exercises.splice(index, 1)
          this.setData({ exercises })
          this.updateStats()
        }
      }
    })
  },

  // 添加组
  addSet(e) {
    const index = e.currentTarget.dataset.index
    const exercises = [...this.data.exercises]
    const lastSet = exercises[index].sets[exercises[index].sets.length - 1]

    exercises[index].sets.push({
      weight: lastSet?.weight || '',
      reps: lastSet?.reps || '',
      completed: false,
      prevWeight: lastSet?.prevWeight || null,
      isWarmup: false,
      rpe: null
    })

    this.setData({ exercises })
    this.vibrateLight()
    wx.showToast({ title: '已添加一组', icon: 'none', duration: 800 })
  },

  /**
   * 快速复制上一组数据到下一组
   */
  copySetToNext(e) {
    const { exercise, set } = e.currentTarget.dataset
    const exercises = [...this.data.exercises]
    const currentSet = exercises[exercise].sets[set]
    const nextSetIndex = set + 1

    // 如果下一组不存在，先添加一组
    if (nextSetIndex >= exercises[exercise].sets.length) {
      exercises[exercise].sets.push({
        weight: currentSet.weight,
        reps: currentSet.reps,
        completed: false,
        prevWeight: currentSet.prevWeight,
        isWarmup: false,
        rpe: null
      })
    } else {
      // 复制数据到下一组
      exercises[exercise].sets[nextSetIndex].weight = currentSet.weight
      exercises[exercise].sets[nextSetIndex].reps = currentSet.reps
    }

    this.setData({ exercises })
    this.vibrateLight()
    wx.showToast({ title: '已复制到下一组', icon: 'none', duration: 800 })
  },

  /**
   * 批量填充所有组（使用第一组数据）
   */
  fillAllSets(e) {
    const index = e.currentTarget.dataset.index
    const exercises = [...this.data.exercises]
    const firstSet = exercises[index].sets[0]

    if (!firstSet.weight && !firstSet.reps) {
      wx.showToast({ title: '请先填写第一组数据', icon: 'none' })
      return
    }

    exercises[index].sets.forEach((set, i) => {
      if (i > 0 && !set.completed) {
        set.weight = firstSet.weight
        set.reps = firstSet.reps
      }
    })

    this.setData({ exercises })
    this.vibrateLight()
    wx.showToast({ title: '已填充所有组', icon: 'none', duration: 800 })
  },

  // 切换热身组
  toggleWarmup(e) {
    const { exercise, set } = e.currentTarget.dataset
    const exercises = [...this.data.exercises]
    exercises[exercise].sets[set].isWarmup = !exercises[exercise].sets[set].isWarmup
    this.setData({ exercises })
    this.updateStats()
  },

  // 设置 RPE
  setRPE(e) {
    const { exercise, set } = e.currentTarget.dataset
    const rpeValues = [6, 7, 8, 9, 10]
    wx.showActionSheet({
      itemList: rpeValues.map(r => `RPE ${r}`),
      success: (res) => {
        const exercises = [...this.data.exercises]
        exercises[exercise].sets[set].rpe = rpeValues[res.tapIndex]
        this.setData({ exercises })
      }
    })
  },

  // 使用建议重量
  useSuggestedWeight(e) {
    const index = e.currentTarget.dataset.index
    const exercises = [...this.data.exercises]
    const suggestion = exercises[index].suggestion
    if (suggestion?.suggestedWeight) {
      // 为第一个未完成的正式组设置建议重量
      const setIndex = exercises[index].sets.findIndex(s => !s.completed && !s.isWarmup)
      if (setIndex !== -1) {
        exercises[index].sets[setIndex].weight = suggestion.suggestedWeight.toString()
        this.setData({ exercises })
        wx.showToast({ title: '已填入建议重量', icon: 'none' })
      }
    }
  },

  // 开始添加超级组
  startSuperset(e) {
    const index = e.currentTarget.dataset.index
    this.setData({
      supersetMode: true,
      supersetTargetIndex: index,
      showPicker: true
    })
    wx.showToast({ title: '请选择超级组动作', icon: 'none' })
  },

  // 取消超级组
  cancelSuperset(e) {
    const index = e.currentTarget.dataset.index
    const exercises = [...this.data.exercises]
    // 找到与此动作配对的超级组动作并取消
    if (exercises[index].supersetWith !== undefined) {
      const pairedIndex = exercises[index].supersetWith
      if (exercises[pairedIndex]) {
        delete exercises[pairedIndex].supersetWith
      }
      delete exercises[index].supersetWith
      this.setData({ exercises })
      wx.showToast({ title: '已取消超级组', icon: 'none' })
    }
  },

  // 输入组数据
  onSetInput(e) {
    const { exercise, set, field } = e.currentTarget.dataset
    const value = e.detail.value

    const exercises = [...this.data.exercises]
    exercises[exercise].sets[set][field] = value
    this.setData({ exercises })
  },

  /**
   * 快捷设置次数 - 手套友好界面
   */
  quickSetReps(e) {
    const { exercise, set, reps } = e.currentTarget.dataset
    const exercises = [...this.data.exercises]
    exercises[exercise].sets[set].reps = reps.toString()
    this.setData({ exercises })
    this.vibrateLight()
  },

  /**
   * 快捷输入框变化（支持 80×8 格式）
   */
  onQuickSetInput(e) {
    const index = e.currentTarget.dataset.index
    const value = e.detail.value
    this.setData({
      [`quickSetInputs.${index}`]: value
    })
  },

  /**
   * 快速添加一组（解析 重量×次数 格式）
   */
  quickAddSet(e) {
    const index = e.currentTarget.dataset.index
    const inputValue = this.data.quickSetInputs[index] || ''

    // 支持格式: "80×8", "80x8", "80X8", "80*8", "80 8"
    const match = inputValue.match(/^(\d+(?:\.\d+)?)\s*[×xX*\s]\s*(\d+)$/)

    if (!match) {
      wx.showToast({
        title: '格式: 重量×次数',
        icon: 'none'
      })
      return
    }

    const weight = parseFloat(match[1])
    const reps = parseInt(match[2], 10)

    const exercises = [...this.data.exercises]
    exercises[index].sets.push({
      weight: weight.toString(),
      reps: reps.toString(),
      completed: false,
      prevWeight: null,
      isWarmup: false,
      rpe: null
    })

    // 清空输入框并更新数据
    this.setData({
      exercises,
      [`quickSetInputs.${index}`]: ''
    })

    this.vibrateLight()
    wx.showToast({
      title: `已添加 ${weight}kg × ${reps}`,
      icon: 'none',
      duration: 800
    })
  },

  // 快捷调整重量
  adjustWeight(e) {
    const { exercise, set, delta } = e.currentTarget.dataset
    const exercises = [...this.data.exercises]
    const currentWeight = parseFloat(exercises[exercise].sets[set].weight) || 0
    const newWeight = Math.max(0, currentWeight + parseFloat(delta))
    // 使用 toFixed 避免浮点数精度问题，再去掉多余的0
    const weightStr = parseFloat(newWeight.toFixed(1)).toString()
    exercises[exercise].sets[set].weight = weightStr
    this.setData({ exercises })
  },

  // 长按删除单组
  onSetLongPress(e) {
    const { exercise, set } = e.currentTarget.dataset
    const exercises = [...this.data.exercises]

    // 至少保留一组
    if (exercises[exercise].sets.length <= 1) {
      wx.showToast({
        title: '至少保留一组',
        icon: 'none'
      })
      return
    }

    wx.showModal({
      title: '删除这一组',
      content: `确定删除第 ${set + 1} 组？`,
      confirmText: '删除',
      confirmColor: '#FF3B30',
      success: (res) => {
        if (res.confirm) {
          exercises[exercise].sets.splice(set, 1)
          this.setData({ exercises })
          this.updateStats()
          wx.showToast({
            title: '已删除',
            icon: 'success'
          })
        }
      }
    })
  },

  // 完成一组（增强反馈版本）
  toggleSetComplete(e) {
    const { exercise, set } = e.currentTarget.dataset
    const exercises = [...this.data.exercises]
    const currentSet = exercises[exercise].sets[set]
    const currentExercise = exercises[exercise]

    // 检查是否有数据
    if (!currentSet.weight || !currentSet.reps) {
      wx.showToast({
        title: '请输入重量和次数',
        icon: 'none'
      })
      return
    }

    currentSet.completed = !currentSet.completed
    this.setData({ exercises })
    this.updateStats()

    // 完成后增强反馈
    if (currentSet.completed) {
      // 强震动反馈
      this.vibrateHeavy()

      // 计算剩余组数
      const remainingSets = currentExercise.sets.filter(s => !s.completed).length

      // 触发组完成动画
      this.playSetCompleteAnimation(exercise, set)

      // 显示剩余组数提示或完成提示
      if (remainingSets > 0) {
        wx.showToast({
          title: `✓ 还差 ${remainingSets} 组`,
          icon: 'none',
          duration: 1200
        })
      } else {
        wx.showToast({
          title: `🎉 ${currentExercise.name} 完成!`,
          icon: 'none',
          duration: 1500
        })
        // 动作全部完成时额外震动
        wx.vibrateLong()
      }

      // 检查是否破纪录
      this.checkPR(currentExercise, currentSet)
      // 超级组动作不触发休息计时器
      if (currentExercise.supersetWith === undefined) {
        this.startRestTimer()
      }
    } else {
      this.vibrateLight()
    }
  },

  /**
   * 播放组完成动画
   */
  playSetCompleteAnimation(exIndex, setIndex) {
    // 添加动画状态
    this.setData({
      [`exercises[${exIndex}].sets[${setIndex}].animating`]: true
    })

    // 动画结束后移除状态
    setTimeout(() => {
      this.setData({
        [`exercises[${exIndex}].sets[${setIndex}].animating`]: false
      })
    }, 600)
  },

  // 检查是否打破PR（增强即时反馈版本）
  async checkPR(exercise, set) {
    const pr = await app.getExercisePR(exercise.id)
    const currentWeight = parseFloat(set.weight) || 0
    const prWeight = parseFloat(pr.maxWeight) || 0

    // 必须严格大于历史PR才算突破（四舍五入到0.1kg精度比较，避免浮点数问题）
    const currentRounded = Math.round(currentWeight * 10) / 10
    const prRounded = Math.round(prWeight * 10) / 10

    if (currentRounded > 0 && currentRounded > prRounded) {
      // 找到当前组的索引并标记为新PR
      const exIndex = this.data.exercises.findIndex(e => e.id === exercise.id)
      const setIndex = this.data.exercises[exIndex]?.sets.findIndex(s =>
        s.weight === set.weight && s.reps === set.reps && s.completed
      )

      if (exIndex !== -1 && setIndex !== -1) {
        // 标记当前组为新PR
        this.setData({
          [`exercises[${exIndex}].sets[${setIndex}].isNewPR`]: true
        })
      }

      // 打破重量PR - 显示庆祝弹窗
      this.setData({
        showPRModal: true,
        prData: {
          exerciseName: exercise.name,
          weight: currentWeight,
          prevWeight: pr.maxWeight || null,
          improvement: pr.maxWeight ? (currentWeight - pr.maxWeight).toFixed(1) : null,
          isWeightPR: true
        }
      })
      wx.vibrateLong()
    }
  },

  // 隐藏PR弹窗
  hidePRModal() {
    this.setData({ showPRModal: false })
  },

  // 笔记输入
  onNoteInput(e) {
    const index = e.currentTarget.dataset.index
    const exercises = [...this.data.exercises]
    exercises[index].note = e.detail.value
    this.setData({ exercises })
  },

  // 显示自定义动作弹窗
  showCustomExerciseModal() {
    this.setData({
      showCustomModal: true,
      customExercise: {
        name: '',
        muscle: this.data.currentMuscle
      }
    })
  },

  // 隐藏自定义动作弹窗
  hideCustomModal() {
    this.setData({ showCustomModal: false })
  },

  // 自定义动作名称输入
  onCustomNameInput(e) {
    this.setData({
      'customExercise.name': e.detail.value
    })
  },

  // 选择自定义动作部位
  selectCustomMuscle(e) {
    this.setData({
      'customExercise.muscle': e.currentTarget.dataset.muscle
    })
  },

  // 保存自定义动作（带验证）
  async saveCustomExercise() {
    const { name, muscle } = this.data.customExercise

    // 使用工具函数验证名称
    const validation = validateExerciseName(name)
    if (!validation.valid) {
      wx.showToast({
        title: validation.error,
        icon: 'none'
      })
      return
    }

    // 生成唯一ID
    const id = generateId('custom')

    try {
      await app.saveCustomExercise({
        id,
        name: name.trim(),
        muscle,
        unit: 'kg'
      })

      // 刷新列表
      await this.filterExercises(muscle)

      // 如果当前选择的部位和自定义动作部位相同，直接选中
      if (muscle === this.data.currentMuscle) {
        this.setData({ showCustomModal: false })
      } else {
        this.setData({
          showCustomModal: false,
          currentMuscle: muscle
        })
      }

      wx.showToast({
        title: '动作已添加',
        icon: 'success'
      })
    } catch (e) {
      wx.showToast({
        title: '保存失败',
        icon: 'none'
      })
    }
  },

  // 开始休息计时
  async startRestTimer() {
    const settings = await app.getUserSettings()
    const restTime = settings.restTimerDefault || 90
    const totalTime = restTime

    this.setData({
      showRestTimer: true,
      restTime,
      restProgress: 100
    })
    this.updateRestDisplay()

    // 启动呼吸引导
    this.startBreathGuide()

    this.restTimer = setInterval(() => {
      let currentRestTime = this.data.restTime - 1
      if (currentRestTime <= 0) {
        this.skipRest()
        wx.vibrateLong()
        return
      }

      const restProgress = (currentRestTime / totalTime) * 100

      this.setData({ restTime: currentRestTime, restProgress })
      this.updateRestDisplay()
    }, 1000)
  },

  // 呼吸引导动画
  startBreathGuide() {
    // 呼吸周期：吸气4秒 -> 屏息2秒 -> 呼气4秒
    const breathCycle = [
      { phase: 'inhale', text: '吸气', duration: 4000 },
      { phase: 'hold', text: '屏息', duration: 2000 },
      { phase: 'exhale', text: '呼气', duration: 4000 }
    ]

    let cycleIndex = 0
    let startTime = Date.now()

    const updateBreath = () => {
      const current = breathCycle[cycleIndex]
      const elapsed = Date.now() - startTime
      const progress = Math.min(100, (elapsed / current.duration) * 100)

      this.setData({
        breathPhase: current.phase,
        breathText: current.text,
        breathProgress: progress
      })

      if (elapsed >= current.duration) {
        cycleIndex = (cycleIndex + 1) % breathCycle.length
        startTime = Date.now()
        // 相位切换时轻微震动
        this.vibrateLight()
      }
    }

    updateBreath()
    this.breathTimer = setInterval(updateBreath, 50)
  },

  // 停止呼吸引导
  stopBreathGuide() {
    if (this.breathTimer) {
      clearInterval(this.breathTimer)
      this.breathTimer = null
    }
  },

  // 更新休息时间显示
  updateRestDisplay() {
    const minutes = Math.floor(this.data.restTime / 60).toString().padStart(2, '0')
    const seconds = (this.data.restTime % 60).toString().padStart(2, '0')
    this.setData({
      restTimeDisplay: `${minutes}:${seconds}`
    })
  },

  // 跳过休息
  skipRest() {
    if (this.restTimer) {
      clearInterval(this.restTimer)
      this.restTimer = null
    }
    this.stopBreathGuide()
    this.setData({ showRestTimer: false })
    this.vibrateMedium()
  },

  // 增加休息时间
  addRestTime() {
    this.setData({
      restTime: this.data.restTime + 30
    })
    this.updateRestDisplay()
  },

  // 修改训练名称
  onNameInput(e) {
    this.setData({ workoutName: e.detail.value })
  },

  // 取消训练
  cancelWorkout() {
    wx.showModal({
      title: '取消训练',
      content: '确定放弃本次训练？',
      confirmText: '放弃',
      confirmColor: '#FF3B30',
      success: (res) => {
        if (res.confirm) {
          this.clearTimers()
          wx.navigateBack()
        }
      }
    })
  },

  // 保存为模板
  saveAsTemplate() {
    if (this.data.exercises.length === 0) {
      wx.showToast({
        title: '请先添加动作',
        icon: 'none'
      })
      return
    }

    wx.showModal({
      title: '保存为模板',
      editable: true,
      placeholderText: '输入模板名称',
      content: this.data.workoutName || '我的模板',
      confirmText: '保存',
      success: async (res) => {
        if (res.confirm) {
          const templateName = res.content || '我的模板'

          // 收集所有部位
          const muscles = [...new Set(this.data.exercises.map(e => e.muscle))]

          const template = {
            id: 'custom_' + Date.now(),
            name: templateName,
            muscles,
            exercises: this.data.exercises.map(e => e.id),
            isCustom: true
          }

          try {
            await app.saveCustomTemplate(template)
            wx.showToast({
              title: '模板已保存',
              icon: 'success'
            })
          } catch (e) {
            wx.showToast({
              title: '保存失败',
              icon: 'none'
            })
          }
        }
      }
    })
  },

  // 完成训练
  async finishWorkout() {
    // 检查是否有完成的组
    const hasCompletedSets = this.data.exercises.some(ex =>
      ex.sets.some(set => set.completed)
    )

    if (!hasCompletedSets) {
      wx.showToast({
        title: '请至少完成一组',
        icon: 'none'
      })
      return
    }

    this.clearTimers()

    // 保存训练记录
    const workout = {
      name: this.data.workoutName || '自由训练',
      date: new Date().toISOString(),
      duration: this.data.duration,
      exercises: this.data.exercises.map(ex => ({
        id: ex.id,
        name: ex.name,
        muscle: ex.muscle,
        note: ex.note || '',
        sets: ex.sets.filter(set => set.completed).map(set => ({
          weight: parseFloat(set.weight) || 0,
          reps: parseInt(set.reps, 10) || 0,
          isWarmup: set.isWarmup || false,
          rpe: set.rpe || null
        }))
      })).filter(ex => ex.sets.length > 0)
    }

    try {
      const savedId = await app.saveWorkout(workout)

      // 如果保存失败，不显示庆祝动画
      if (!savedId) {
        return
      }

      // 清除未完成的训练缓存
      cloudDB.clearIncompleteWorkout()

      // 检查成就
      const newAchievements = await app.checkAchievements()

      // 生成纸屑粒子
      const confettiItems = this.generateConfetti()

      // 显示庆祝动画
      this.setData({
        showCelebration: true,
        celebrationData: {
          totalVolume: this.data.totalVolume,
          totalSets: this.data.totalSets,
          duration: this.data.duration,
          durationMinutes: Math.floor(this.data.duration / 60), // 预先计算分钟数
          isNewPR: newAchievements.length > 0,
          achievement: newAchievements[0] || null
        },
        confettiItems
      })

      // 震动反馈
      wx.vibrateShort({ type: 'heavy' })
    } catch (e) {
      console.error('保存训练失败:', e)
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none'
      })
    }
  },

  /**
   * 生成纸屑粒子数据
   * @returns {Array} 纸屑粒子数组
   */
  generateConfetti() {
    const colors = ['#FF6B2C', '#FFD93D', '#6BCB77', '#4D96FF', '#FF6B6B', '#C9B1FF']
    const confetti = []
    for (let i = 0; i < 50; i++) {
      confetti.push({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        duration: 2 + Math.random() * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 8 + Math.random() * 8,
        rotation: Math.random() * 360
      })
    }
    return confetti
  },

  /**
   * 关闭庆祝动画并返回
   */
  closeCelebration() {
    this.setData({ showCelebration: false })
    setTimeout(() => {
      wx.navigateBack()
    }, 300)
  }
})
