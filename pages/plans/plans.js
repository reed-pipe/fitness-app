/**
 * IRON LOG - 计划页面逻辑
 */

const app = getApp()
const cloudDB = require('../../utils/cloud-db')
const { formatDateChinese } = require('../../utils/utils')

Page({
  data: {
    templates: [],
    muscleGroups: {},
    muscleList: [],
    currentMuscle: 'chest',
    currentExercises: [],

    // PR 记录榜
    allPRs: [],
    showPRBoard: false,

    // 进步曲线
    showProgress: false,
    progressData: {
      name: '',
      maxWeight: 0,
      history: []
    },

    // 周训练计划
    weekPlan: {},
    weekdays: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
    showWeekPlanModal: false,
    editingDay: null,

    // 新增：模板编辑
    showTemplateEditor: false,
    editingTemplate: null,
    templateEditorMode: 'create', // 'create' | 'edit'

    // 新增：常用动作快捷栏
    frequentExercises: [],

    // 新增：加载状态
    isLoadingExercises: false
  },

  // 空操作函数，用于阻止事件冒泡
  noop() {},

  onLoad() {
    this.initData()
  },

  onShow() {
    this.refreshExercises()
    this.loadWeekPlan()
  },

  // 加载周训练计划
  async loadWeekPlan() {
    const settings = await app.getUserSettings()
    const weekPlan = settings.weekPlan || {}
    // 将模板ID转换为模板名称
    const weekPlanDisplay = {}
    for (let i = 0; i < 7; i++) {
      const templateId = weekPlan[i]
      if (templateId) {
        let template = this.data.templates.find(t => t.id === templateId || t._id === templateId)
        weekPlanDisplay[i] = template ? template.name : '已删除'
      } else {
        weekPlanDisplay[i] = null
      }
    }
    this.setData({ weekPlan: weekPlanDisplay })
  },

  // 显示周计划设置弹窗
  showWeekPlanEditor(e) {
    const day = parseInt(e.currentTarget.dataset.day, 10)
    this.setData({
      showWeekPlanModal: true,
      editingDay: day
    })
  },

  // 隐藏周计划弹窗
  hideWeekPlanModal() {
    this.setData({ showWeekPlanModal: false, editingDay: null })
  },

  // 选择模板设置周计划
  async selectTemplateForDay(e) {
    const template = e.currentTarget.dataset.template
    const day = this.data.editingDay
    await app.setWeekPlan(day, template ? (template.id || template._id) : null)
    this.setData({ showWeekPlanModal: false, editingDay: null })
    await this.loadWeekPlan()
    wx.showToast({ title: '已设置', icon: 'success' })
  },

  // 清除某天的计划
  async clearDayPlan(e) {
    const day = this.data.editingDay
    await app.setWeekPlan(day, null)
    this.setData({ showWeekPlanModal: false, editingDay: null })
    await this.loadWeekPlan()
    wx.showToast({ title: '已清除', icon: 'none' })
  },

  // 初始化数据
  async initData() {
    const muscleList = Object.entries(app.globalData.muscleGroups).map(([id, name]) => ({
      id,
      name
    }))

    // 合并预设模板和自定义模板
    const builtinTemplates = app.globalData.templates
    const customTemplates = await app.getCustomTemplates()
    const allTemplates = [...builtinTemplates, ...customTemplates.map(t => ({ ...t, isCustom: true }))]

    this.setData({
      templates: allTemplates,
      muscleGroups: app.globalData.muscleGroups,
      muscleList
    })

    await this.selectMuscle({ currentTarget: { dataset: { muscle: 'chest' } } })
  },

  // 刷新动作列表（带PR数据，使用批量查询优化）
  async refreshExercises() {
    this.setData({ isLoadingExercises: true })

    try {
      const builtinExercises = app.globalData.exercises[this.data.currentMuscle] || []
      const customExercises = await app.getCustomExercises()
      const filteredCustom = customExercises.filter(e => e.muscle === this.data.currentMuscle)

      const allExercises = [...builtinExercises, ...filteredCustom]

      // 使用批量查询优化 N+1 问题
      const exerciseIds = allExercises.map(ex => ex.id)
      const prs = await cloudDB.getMultiplePRs(exerciseIds)

      const currentExercises = allExercises.map(ex => ({
        ...ex,
        pr: prs[ex.id]?.maxWeight || null,
        estimated1RM: prs[ex.id]?.estimated1RM || null
      }))

      this.setData({ currentExercises })

      // 同时更新常用动作
      await this.loadFrequentExercises()
    } catch (e) {
      console.error('刷新动作列表失败:', e)
    } finally {
      this.setData({ isLoadingExercises: false })
    }
  },

  /**
   * 加载常用动作（基于训练历史中使用频率）
   */
  async loadFrequentExercises() {
    try {
      // 从本地缓存获取
      let frequent = wx.getStorageSync('frequent_exercises') || []

      // 如果没有缓存，从训练历史计算
      if (frequent.length === 0) {
        const history = await app.getWorkoutHistory(30)
        const exerciseCounts = {}

        history.forEach(workout => {
          workout.exercises?.forEach(ex => {
            exerciseCounts[ex.id] = (exerciseCounts[ex.id] || 0) + 1
          })
        })

        // 按使用频率排序，取前5个
        frequent = Object.entries(exerciseCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([id]) => {
            // 查找动作信息
            for (const [muscle, exList] of Object.entries(app.globalData.exercises)) {
              const ex = exList.find(e => e.id === id)
              if (ex) return { ...ex, muscle }
            }
            return null
          })
          .filter(Boolean)

        // 缓存结果
        wx.setStorageSync('frequent_exercises', frequent)
      }

      this.setData({ frequentExercises: frequent })
    } catch (e) {
      console.error('加载常用动作失败:', e)
    }
  },

  // 选择部位
  async selectMuscle(e) {
    const muscle = e.currentTarget.dataset.muscle
    this.setData({ currentMuscle: muscle })
    await this.refreshExercises()
  },

  // 获取动作名称
  getExerciseName(exId) {
    for (const [, exList] of Object.entries(app.globalData.exercises)) {
      const exercise = exList.find(e => e.id === exId)
      if (exercise) return exercise.name
    }
    return exId
  },

  // 开始模板训练
  startTemplate(e) {
    const template = e.currentTarget.dataset.template
    wx.navigateTo({
      url: `/pages/workout/workout?templateId=${template.id}`
    })
  },

  // 长按模板（用于编辑或删除自定义模板）
  onTemplateLongPress(e) {
    const template = e.currentTarget.dataset.template
    if (!template.isCustom) {
      wx.showToast({
        title: '预设模板不可编辑',
        icon: 'none'
      })
      return
    }

    wx.showActionSheet({
      itemList: ['编辑模板', '删除模板'],
      success: async (res) => {
        if (res.tapIndex === 0) {
          // 编辑模板
          this.editTemplate(template)
        } else if (res.tapIndex === 1) {
          // 删除模板
          this.deleteTemplate(template)
        }
      }
    })
  },

  /**
   * 编辑模板
   */
  editTemplate(template) {
    // 准备编辑数据
    const editingTemplate = {
      _id: template._id,
      id: template.id,
      name: template.name,
      exercises: template.exercises || [],
      muscles: template.muscles || []
    }

    this.setData({
      showTemplateEditor: true,
      editingTemplate,
      templateEditorMode: 'edit'
    })
  },

  /**
   * 删除模板
   */
  deleteTemplate(template) {
    wx.showModal({
      title: '删除模板',
      content: `确定删除「${template.name}」模板？`,
      confirmText: '删除',
      confirmColor: '#FF3B30',
      success: async (res) => {
        if (res.confirm) {
          await app.deleteCustomTemplate(template._id || template.id)
          await this.initData()
          wx.showToast({ title: '已删除', icon: 'success' })
        }
      }
    })
  },

  /**
   * 隐藏模板编辑器
   */
  hideTemplateEditor() {
    this.setData({
      showTemplateEditor: false,
      editingTemplate: null
    })
  },

  /**
   * 模板名称输入
   */
  onTemplateNameInput(e) {
    this.setData({
      'editingTemplate.name': e.detail.value
    })
  },

  /**
   * 从模板中移除动作
   */
  removeExerciseFromTemplate(e) {
    const index = e.currentTarget.dataset.index
    const exercises = [...this.data.editingTemplate.exercises]
    exercises.splice(index, 1)
    this.setData({
      'editingTemplate.exercises': exercises
    })
  },

  /**
   * 移动模板中的动作顺序
   */
  moveExerciseInTemplate(e) {
    const { index, direction } = e.currentTarget.dataset
    const exercises = [...this.data.editingTemplate.exercises]
    const newIndex = direction === 'up' ? index - 1 : index + 1

    if (newIndex < 0 || newIndex >= exercises.length) return

    // 交换位置
    const temp = exercises[index]
    exercises[index] = exercises[newIndex]
    exercises[newIndex] = temp

    this.setData({
      'editingTemplate.exercises': exercises
    })
  },

  /**
   * 保存模板编辑
   */
  async saveTemplateEdit() {
    const { editingTemplate, templateEditorMode } = this.data

    if (!editingTemplate.name.trim()) {
      wx.showToast({ title: '请输入模板名称', icon: 'none' })
      return
    }

    if (editingTemplate.exercises.length === 0) {
      wx.showToast({ title: '请至少添加一个动作', icon: 'none' })
      return
    }

    try {
      if (templateEditorMode === 'edit') {
        // 更新现有模板
        await app.updateCustomTemplate(editingTemplate._id || editingTemplate.id, {
          name: editingTemplate.name.trim(),
          exercises: editingTemplate.exercises,
          muscles: editingTemplate.muscles
        })
        wx.showToast({ title: '模板已更新', icon: 'success' })
      } else {
        // 创建新模板（如果需要）
        await app.saveCustomTemplate({
          id: 'custom_' + Date.now(),
          name: editingTemplate.name.trim(),
          exercises: editingTemplate.exercises,
          muscles: editingTemplate.muscles,
          isCustom: true
        })
        wx.showToast({ title: '模板已创建', icon: 'success' })
      }

      this.hideTemplateEditor()
      await this.initData()
    } catch (e) {
      console.error('保存模板失败:', e)
      wx.showToast({ title: '保存失败', icon: 'none' })
    }
  },

  /**
   * 复制模板
   */
  async duplicateTemplate(e) {
    const template = e.currentTarget.dataset.template

    const newTemplate = {
      id: 'custom_' + Date.now(),
      name: template.name + ' (副本)',
      exercises: [...(template.exercises || [])],
      muscles: [...(template.muscles || [])],
      isCustom: true
    }

    try {
      await app.saveCustomTemplate(newTemplate)
      await this.initData()
      wx.showToast({ title: '已复制模板', icon: 'success' })
    } catch (e) {
      wx.showToast({ title: '复制失败', icon: 'none' })
    }
  },

  // 显示动作进步曲线
  async showExerciseProgress(e) {
    const exercise = e.currentTarget.dataset.exercise
    const history = await app.getWorkoutHistory(0)

    // 收集该动作的所有记录
    const records = []
    history.forEach(workout => {
      workout.exercises?.forEach(ex => {
        if (ex.id === exercise.id) {
          ex.sets?.forEach(set => {
            if (set.weight && set.reps) {
              records.push({
                date: workout.date,
                weight: set.weight,
                reps: set.reps
              })
            }
          })
        }
      })
    })

    // 按日期分组，取每天最大重量
    const dailyMax = {}
    records.forEach(r => {
      const dateKey = new Date(r.date).toDateString()
      if (!dailyMax[dateKey] || r.weight > dailyMax[dateKey].weight) {
        dailyMax[dateKey] = r
      }
    })

    // 转换为数组并排序
    const sortedHistory = Object.entries(dailyMax)
      .map(([dateKey, r]) => {
        const d = new Date(r.date)
        return {
          date: r.date,
          dateShort: `${d.getMonth() + 1}/${d.getDate()}`,
          dateFull: `${d.getMonth() + 1}月${d.getDate()}日`,
          weight: r.weight,
          reps: r.reps
        }
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(-10) // 最近10次

    // 计算柱状图高度百分比
    const maxWeight = Math.max(...sortedHistory.map(h => h.weight), 1)
    sortedHistory.forEach(h => {
      h.heightPercent = Math.round((h.weight / maxWeight) * 100)
    })

    this.setData({
      showProgress: true,
      progressData: {
        name: exercise.name,
        maxWeight: exercise.pr || 0,
        history: sortedHistory
      }
    })
  },

  // 隐藏进步曲线
  hideProgress() {
    this.setData({ showProgress: false })
  },

  // 显示PR记录榜
  async showPRBoard() {
    const allPRs = await app.getAllPRs()

    // 按部位分组并排序
    const grouped = {}
    allPRs.forEach(pr => {
      const muscle = pr.muscle || 'other'
      if (!grouped[muscle]) {
        grouped[muscle] = []
      }
      grouped[muscle].push(pr)
    })

    // 转换为数组格式并按1RM排序
    const prList = Object.entries(grouped).map(([muscleId, prs]) => ({
      muscleId,
      muscleName: app.globalData.muscleGroups[muscleId] || '其他',
      exercises: prs.sort((a, b) => (b.estimated1RM || 0) - (a.estimated1RM || 0))
    }))

    this.setData({
      allPRs: prList,
      showPRBoard: true
    })
  },

  // 隐藏PR记录榜
  hidePRBoard() {
    this.setData({ showPRBoard: false })
  }
})
