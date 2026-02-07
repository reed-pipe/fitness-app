# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

**铁血训练 (IRON LOG)** - 个人力量训练记录微信小程序

一款专为健身爱好者设计的力量训练记录工具，支持训练计划管理、动作库、PR追踪、数据统计等功能。

### 核心功能

| 功能 | 描述 |
|------|------|
| 训练记录 | 记录每组重量、次数、RPE，支持热身组/正式组区分 |
| 训练模板 | 预设和自定义训练模板，支持周计划安排 |
| 动作库 | 按部位分类的动作库，支持添加自定义动作 |
| PR追踪 | 自动记录个人最佳成绩，训练中实时提示突破 |
| 数据统计 | 训练频率、容量、部位平衡度分析 |
| 身体数据 | 体重、围度记录与趋势图 |
| 成就系统 | 解锁训练里程碑成就 |
| 深色模式 | 支持亮色/深色主题切换 |

## 技术栈

- **框架**: 微信小程序原生框架
- **语言**: WXML + WXSS + JavaScript (ES6+)
- **后端**: 微信云开发 (云数据库)
- **设计风格**: 暖白极简风（#F8F6F3 暖白 + #FF6B2C 活力橙）

## 项目结构

```
fitness-app/
├── app.js                    # 全局逻辑、云开发初始化、全局方法
├── app.json                  # 小程序配置、页面路由、TabBar
├── app.wxss                  # 全局样式、CSS变量、设计系统
├── project.config.json       # 项目配置（AppID、云环境等）
│
├── utils/
│   └── cloud-db.js           # 云数据库服务层（所有数据操作封装）
│
├── pages/
│   ├── index/                # 首页 - 今日训练仪表盘
│   │   ├── index.js          #   每日激励、周目标进度、快速开始
│   │   ├── index.wxml
│   │   └── index.wxss
│   │
│   ├── workout/              # 训练页 - 训练记录核心页面
│   │   ├── workout.js        #   动作选择、组数记录、休息计时、PR检测
│   │   ├── workout.wxml
│   │   └── workout.wxss
│   │
│   ├── plans/                # 计划页 - 训练模板管理
│   │   ├── plans.js          #   模板列表、周计划、动作库、PR榜
│   │   ├── plans.wxml
│   │   └── plans.wxss
│   │
│   ├── stats/                # 统计页 - 数据可视化
│   │   ├── stats.js          #   周/月/年统计、雷达图、训练日历
│   │   ├── stats.wxml
│   │   └── stats.wxss
│   │
│   └── profile/              # 个人页 - 用户设置
│       ├── profile.js        #   体重围度记录、设置、成就
│       ├── profile.wxml
│       └── profile.wxss
│
├── static/
│   ├── icons/                # TabBar 图标 (home/plan/stats/profile)
│   └── logo-designs.html     # Logo 设计稿（Canvas绘制）
│
└── components/               # 可复用组件（预留目录）
```

## 云开发配置

### 环境信息
- **环境ID**: `cloud1-0gxherm512302621`
- **初始化位置**: `app.js` 中的 `wx.cloud.init()`

### 云数据库集合

| 集合名 | 用途 | 主要字段 |
|--------|------|----------|
| `workouts` | 训练记录 | date, name, duration, exercises[] |
| `custom_exercises` | 自定义动作 | name, muscle, isCustom |
| `body_stats` | 体重记录 | weight, date |
| `body_measurements` | 围度记录 | chest, arm, waist, thigh, date |
| `user_settings` | 用户设置 | restTimerDefault, weightUnit, weeklyGoal, weekPlan, theme |
| `custom_templates` | 自定义模板 | name, exercises[], muscles[] |
| `achievements` | 已解锁成就 | achievementId, unlockedAt |
| `pr_cache` | PR缓存 | exerciseId, maxWeight, maxReps, estimated1RM |

### 数据权限
所有集合权限设置为「仅创建者可读写」，数据自动按用户 `_openid` 隔离。

## 核心数据结构

### 训练记录 (workouts)
```javascript
{
  _id: string,              // 云数据库自动生成
  _openid: string,          // 用户标识（自动）
  date: string,             // ISO日期 "2024-01-15T10:30:00.000Z"
  name: string,             // 训练名称 "胸部训练"
  duration: number,         // 训练时长（秒）
  exercises: [{
    id: string,             // 动作ID
    name: string,           // 动作名称 "杠铃卧推"
    muscle: string,         // 部位ID "chest"
    sets: [{
      weight: number,       // 重量 (kg)
      reps: number,         // 次数
      rpe: number,          // 自觉疲劳度 6-10
      isWarmup: boolean,    // 是否热身组
      completed: boolean    // 是否完成
    }],
    note: string            // 动作备注
  }],
  createTime: serverDate    // 服务器时间戳
}
```

### 用户设置 (user_settings)
```javascript
{
  restTimerDefault: number,   // 默认休息时间（秒）60/90/120/180
  weightUnit: string,         // 重量单位 "KG" | "LB"
  weeklyGoal: number,         // 每周训练目标次数 2-7
  reminderEnabled: boolean,   // 训练提醒开关
  reminderTime: string,       // 提醒时间 "18:00"
  theme: string,              // 主题 "light" | "dark"
  weekPlan: string[],         // 周计划 [null, "胸部", null, "背部", ...]
  joinDate: string            // 加入日期
}
```

## 页面功能详解

### 首页 (index)
- 每日激励语展示
- 本周训练目标进度条
- 本周统计（组数、容量）
- 训练部位标签（已练/未练）
- 快速开始模板网格
- 最近训练记录列表

### 训练页 (workout)
- 训练计时器
- 实时统计（动作数、组数、容量）
- 动作卡片列表
  - 渐进超负荷建议
  - 组数表格（类型/重量/次数/RPE/完成）
  - 重量微调按钮 (+/- 2.5kg)
  - 超级组标记
- 休息计时器（含呼吸引导动画）
- PR突破庆祝弹窗
- 训练完成庆祝动画

### 计划页 (plans)
- 推荐模板列表
- 周训练计划表
- PR记录榜弹窗
- 动作库（按部位筛选）
- 动作进步曲线弹窗

### 统计页 (stats)
- 周期切换（周/月/年）
- 连续训练周数
- 总览卡片（训练次数、组数、容量）
- 训练平衡雷达图/条形图
- 训练日历
- 训练历史列表（对比/分享/复制）

### 个人页 (profile)
- 用户信息卡片
- 累计数据统计
- 成就徽章展示
- 体重记录与趋势图
- 身体围度记录
- 设置项（休息时间、重量单位、周目标、提醒、主题）

## 设计规范

### CSS 变量 (app.wxss)

```css
/* 亮色主题 */
--color-bg: #F8F6F3;              /* 暖白背景 */
--color-bg-card: #FFFFFF;          /* 卡片背景 */
--color-bg-input: #F2F0ED;         /* 输入框背景 */
--color-primary: #FF6B2C;          /* 主题橙 */
--color-primary-light: #FFF0E8;    /* 浅橙背景 */
--color-primary-dark: #E55A1F;     /* 深橙 */
--color-success: #34C759;          /* 成功绿 */
--color-text-primary: #1A1A1A;     /* 主文字 */
--color-text-secondary: #666666;   /* 次文字 */
--color-text-muted: #999999;       /* 弱文字 */
--color-border: #ECEAE6;           /* 边框色 */

/* 深色主题 (page.dark) */
--color-bg: #1A1A1A;
--color-bg-card: #2C2C2C;
--color-primary: #FF8A50;
```

### 组件类名

| 类名 | 用途 |
|------|------|
| `.card` | 卡片容器（白色背景+阴影+圆角） |
| `.btn--primary` | 主按钮（橙色渐变+阴影） |
| `.btn--secondary` | 次按钮（灰色背景） |
| `.btn--outline` | 边框按钮 |
| `.num` | 数字显示（DIN字体） |
| `.num--xl/lg/md/sm` | 数字尺寸 |
| `.label` | 标签文字（小号灰色） |
| `.tag--primary/success` | 标签徽章 |
| `.text-primary/success/muted` | 文字颜色 |
| `.animate-fade-in/scale-in` | 入场动画 |

## 开发指南

### 运行项目
1. 下载并安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 导入 `fitness-app` 目录
3. 在云开发控制台创建上述数据库集合
4. 设置集合权限为「仅创建者可读写」

### 代码规范
- 所有数据操作通过 `utils/cloud-db.js` 进行
- 异步方法使用 `async/await`
- WXML 中避免复杂表达式，在 JS 中预计算
- 样式使用 CSS 变量保持一致性

### 注意事项
- WXML 模板不支持 JS 内置函数（如 `Math.floor()`），需在 JS 中预计算
- `catchtap` 事件必须有对应的处理函数（可用空函数 `noop()`）
- 微信小程序本地存储限制 10MB，云数据库无此限制
- 深色模式通过给 `page` 添加 `.dark` 类实现
