<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Component } from 'vue'
import { RouterLink } from 'vue-router'
import {
  Calendar,
  Check,
  Memo,
  Notebook,
  Present,
  Reading,
  Wallet,
} from '@element-plus/icons-vue'
import * as dashboardApi from '@/api/dashboardApi'
import UpcomingAnniversaryList from '@/components/UpcomingAnniversaryList.vue'
import { useUserStore } from '@/store/user'
import { money } from '@/utils/money'
import { sectionText } from '@/types/course'
import { timeText } from '@/types/news'
import type { Dashboard } from '@/types/dashboard'

/**
 * 首页内容区。外层导航由 WorkbenchLayout 提供，这里只管内容。
 */

const userStore = useUserStore()

const nickname = computed(() => userStore.userInfo?.nickname ?? '')

/**
 * 首页要的几份数据来自**一次**请求（`GET /api/dashboard`，见 docs/接口清单.md §7）。
 *
 * 原先是单独调 `/api/anniversary/upcoming`，只够照亮"即将到来"那一块。
 * 现在今日任务、生日提醒、备忘条数、今日消费一起回来，页面一次成型，
 * 不会先亮一块、再亮一块 —— 那几个请求各有各的 loading，看着像页面在抽搐。
 * 往首页加卡片时也一样：加字段，不要再发一个请求。
 *
 * 拿不到就整体是 null：各块按"没有内容"渲染。首页本来就是入口页，
 * 某个模块的数据没取到不该让整个页面打不开。
 */
const dashboard = ref<Dashboard | null>(null)

/** 首页任务列表最多显示几条，多出来的走"全部 →"去每日计划页看 */
const TASK_PREVIEW_LIMIT = 6

const upcoming = computed(() => dashboard.value?.upcomingAnniversaries ?? [])

/**
 * 今天的课。由后端算好（`CourseService#listOnDate`）—— 前端不推"今天第几周"，
 * 那件事一旦有两份实现，会出现"课表上说有、首页说今天没课"。
 *
 * 空数组是**正常状态**（今天没课，或者还没建学期），不是错误。
 */
const todayCourses = computed(() => dashboard.value?.todayCourses ?? [])

/**
 * 今日新闻的前几条。**后端已经截过了**，这里不再 `slice` —— 截两遍的话，
 * 改卡片条数就得改两个地方，而漏改的那一处不报错，只是卡片条数悄悄变了。
 *
 * 空数组是正常状态（没配 appkey、抓取还没跑、或那天确实没抓到），
 * 此时整块不出现，和"即将到来"同一套取舍。
 */
const latestNews = computed(() => dashboard.value?.latestNews ?? [])

const todayPlan = computed(() => dashboard.value?.todayPlan ?? null)

const previewTasks = computed(
  () => todayPlan.value?.tasks.slice(0, TASK_PREVIEW_LIMIT) ?? [],
)

/** 超出预览条数的那部分。为 0 时不显示"还有 N 条" */
const hiddenTaskCount = computed(
  () => Math.max((todayPlan.value?.total ?? 0) - TASK_PREVIEW_LIMIT, 0),
)

/**
 * 完成百分比。
 *
 * 除零要挡住：新用户今天一条任务都没有，total 为 0。
 * 这里算出来是 0 而不是 NaN —— 进度条宽度写成 `NaN%` 会整个塌掉，
 * 而 CSS 不会为这种事报错。
 */
const percent = computed(() => {
  const plan = todayPlan.value
  if (!plan || !plan.total) {
    return 0
  }
  return Math.round((plan.completed / plan.total) * 100)
})

onMounted(async () => {
  try {
    dashboard.value = await dashboardApi.overview()
  }
  catch {
    // request.ts 的拦截器已经弹过错误提示了，这里再弹一次是重复的。
    // 聚合失败就当作"这次没数据"：模块入口不受影响，照样能点进去用单个模块
  }
})

/** 按当前时间问候。用本机时间即可 —— 后端整套按 Asia/Shanghai 存，见 application.yml。 */
const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

interface HomeModule {
  label: string
  desc: string
  /** 与侧边栏同一套图标，放在 tint 圆角方块里 */
  icon: Component
  /**
   * 模块的路由地址，卡片因此可点。当前 6 个模块都已给出。
   *
   * 写成可选是**故意的**：留着"还没做"这个表达方式，下回再规划模块时可以直接
   * 往下面那个数组里加一项、先不给 `to`，卡片就自然降级成不可点的
   */
  to?: string
  /** 卡片上的一句实时数字，没取到数据时为 undefined（那时卡片不给数字，而不是给 0） */
  meta?: string
}

/**
 * 模块总览。与侧边栏那份是同一批，但这里多一句说明 ——
 * 侧边栏只需要名字，首页要讲清每个模块打算做什么。
 *
 * 六个模块各带一句实时数字（新闻那条是"今日已更新"，见下面），
 * 数字全部来自上面那一次聚合请求。
 * 写成 computed 是因为它们随 dashboard 变化；静态数组的话要等到
 * 请求回来再手动改数组里的字符串，容易忘。
 *
 * 类型显式写成 HomeModule[]，不然 TS 会推出「有的带 to、有的不带」的联合类型，
 * 访问 mod.to 时会对没写 to 的那几项报错。
 */
const modules = computed<HomeModule[]>(() => {
  const plan = todayPlan.value

  return [
    {
      label: '每日计划',
      desc: '今天的待办与完成情况',
      icon: Calendar,
      to: '/plan',
      // 一条都没有时说"还没有安排"而不是"已完成 0 / 0" —— 后者像是出了错
      meta: plan && plan.total ? `今日 ${plan.completed} / ${plan.total}` : '今天还没有安排',
    },
    {
      label: '生日纪念日',
      desc: '重要日子与倒数提醒',
      icon: Present,
      to: '/anniversary',
      // 没有临近日子时不给数字，空着比"0 条临近"自然
      meta: upcoming.value.length ? `${upcoming.value.length} 条临近` : undefined,
    },
    {
      label: '备忘录',
      desc: '随手记下的碎片',
      icon: Memo,
      to: '/memo',
      meta: dashboard.value ? `共 ${dashboard.value.memoCount} 条` : undefined,
    },
    {
      label: '每日消费',
      desc: '当天花了多少、花在哪',
      icon: Wallet,
      to: '/expense',
      // 0 是一个**有意义**的数字（今天确实还没花钱），所以照实显示，
      // 不像生日那样留空。这里显示"¥0.00"是对的，空着反而像没取到数据
      meta: dashboard.value ? `今日 ¥${money(dashboard.value.todayExpenseAmount)}` : undefined,
    },
    {
      label: '课程表',
      desc: '每周课程安排',
      icon: Notebook,
      to: '/course',
      // "今天没课"要说出来：它是个有用的答案（今天自由），
      // 但没课时**不占一整块面板**，所以只有这条小字（见下面今日课程那块）
      meta: dashboard.value
        ? (todayCourses.value.length ? `今日 ${todayCourses.value.length} 节` : '今天没有课')
        : undefined,
    },
    {
      label: '每日新闻',
      desc: '每天值得一读的几条',
      icon: Reading,
      to: '/news',
      // 这里**不给条数**：聚合只带回来前几条，写"今日 5 条"会与
      // 新闻页上那个真实条数对不上 —— 而首页的数字没人会去核。
      // 与生日那套同一取舍：拿不准就不给数字，空着比给个错的强
      meta: latestNews.value.length ? '今日已更新' : undefined,
    },
  ]
})
</script>

<template>
  <div class="wb-page">
    <header class="page-header">
      <h1 class="wb-title">
        {{ greeting }}<template v-if="nickname">，{{ nickname }}</template>
      </h1>
      <p class="wb-subtitle">
        下面是规划的模块，做好的可以直接点进去。
      </p>
    </header>

    <!-- ========== 今日计划 ========== -->
    <!-- 数据还没回来时整块不出现，免得先闪一下"今天还没有安排"再变成任务列表 -->
    <section
      v-if="todayPlan"
      class="wb-card panel"
    >
      <div class="panel-head">
        <h2 class="panel-title">
          今日计划
        </h2>
        <span
          v-if="todayPlan.total"
          class="panel-meta"
        >已完成 {{ todayPlan.completed }} / {{ todayPlan.total }}</span>
        <RouterLink
          v-else
          to="/plan"
          class="panel-more"
        >
          去安排 →
        </RouterLink>
      </div>

      <div
        v-if="todayPlan.total"
        class="progress"
      >
        <div
          class="progress-fill"
          :style="{ width: `${percent}%` }"
        />
      </div>

      <ul
        v-if="previewTasks.length"
        class="task-list"
      >
        <li
          v-for="task in previewTasks"
          :key="task.id"
          class="task"
          :class="{ 'is-done': task.completed === 1 }"
        >
          <span class="task-mark">
            <el-icon v-if="task.completed === 1">
              <Check />
            </el-icon>
          </span>
          <span class="task-content">{{ task.content }}</span>
        </li>
      </ul>

      <p
        v-else
        class="empty"
      >
        今天还没有安排，<RouterLink
          to="/plan"
          class="link"
        >
          去加一个
        </RouterLink>
      </p>

      <!-- 超出预览条数时给个出口。不显示"还有 0 条" -->
      <RouterLink
        v-if="hiddenTaskCount"
        to="/plan"
        class="more"
      >
        还有 {{ hiddenTaskCount }} 条，全部 →
      </RouterLink>
    </section>

    <!-- ========== 今日课程 ========== -->
    <!-- 有课才出现：没课时不占一整块面板，那句"今天没有课"放在上面的模块卡片里。
         和"即将到来"同一套取舍：空卡片除了占地方没有别的用处 -->
    <section
      v-if="todayCourses.length"
      class="wb-card panel"
    >
      <div class="panel-head">
        <h2 class="panel-title">
          今日课程
        </h2>
        <span class="head-right">
          <span class="panel-meta">共 {{ todayCourses.length }} 节</span>
          <RouterLink
            to="/course"
            class="panel-more"
          >
            课表 →
          </RouterLink>
        </span>
      </div>

      <!-- 和今日任务一样是**只读**的：不改节次也不改地点，要改去课程表页 -->
      <ul class="course-list">
        <li
          v-for="course in todayCourses"
          :key="course.id"
          class="course"
        >
          <span class="course-time">{{ sectionText(course.startSection, course.endSection) }}</span>
          <span class="course-name">{{ course.name }}</span>
          <span
            v-if="course.location"
            class="course-meta"
          >{{ course.location }}</span>
          <span
            v-if="course.teacher"
            class="course-meta"
          >{{ course.teacher }}</span>
        </li>
      </ul>
    </section>

    <!-- ========== 即将到来 ========== -->
    <!-- 没有临近的日子时整块不出现 —— 一块"暂无提醒"的空白卡片除了占地方
         没有别的用处，还容易让人以为提醒功能坏了 -->
    <section
      v-if="upcoming.length"
      class="wb-card soon-panel"
    >
      <div class="soon-head">
        <h2 class="soon-title">
          即将到来
        </h2>
        <RouterLink
          to="/anniversary"
          class="soon-more"
        >
          管理 →
        </RouterLink>
      </div>
      <UpcomingAnniversaryList :items="upcoming" />
    </section>

    <!-- ========== 每日新闻 ========== -->
    <!-- 一条都没有时整块不出现，和"即将到来"同一套取舍：
         一块"暂无新闻"的空白卡片除了占地方没有别的用处 -->
    <section
      v-if="latestNews.length"
      class="wb-card panel"
    >
      <div class="panel-head">
        <h2 class="panel-title">
          每日新闻
        </h2>
        <!-- 只说"全部"，不说"共 N 条"：聚合只带回来前几条，
             拿它当总数会与新闻页上那个真实条数对不上 -->
        <RouterLink
          to="/news"
          class="panel-more"
        >
          全部 →
        </RouterLink>
      </div>

      <!-- 和今日任务、今日课程一样是**只读**的：点标题去原文，
           要浏览全部去新闻页。这里不放任何编辑入口 -->
      <ul class="news-list">
        <li
          v-for="item in latestNews"
          :key="item.id"
          class="news"
        >
          <!-- 第三方偶尔不给 url，那种记录留着但不可点。
               不做成空 href 的链接 —— 空 href 指向当前页，点一下像刷新 -->
          <a
            v-if="item.url"
            class="news-title"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
          >{{ item.title }}</a>
          <span
            v-else
            class="news-title is-plain"
          >{{ item.title }}</span>

          <span class="news-meta">
            <span v-if="item.source">{{ item.source }}</span>
            <span v-if="item.publishTime">{{ timeText(item.publishTime) }}</span>
          </span>
        </li>
      </ul>
    </section>

    <section class="grid">
      <!-- 做好的模块渲染成 router-link（可点、可键盘聚焦、可右键新标签打开），
           没做好的还是 article。用 :is 切换而不是把两块内容各写一遍 -->
      <component
        :is="mod.to ? RouterLink : 'article'"
        v-for="mod in modules"
        :key="mod.label"
        :to="mod.to"
        class="wb-card module"
        :class="{ 'is-link': mod.to }"
      >
        <div class="module-head">
          <span class="module-ident">
            <span class="module-icon">
              <el-icon><component :is="mod.icon" /></el-icon>
            </span>
            <h2 class="module-title">
              {{ mod.label }}
            </h2>
          </span>
          <span
            v-if="!mod.to"
            class="module-tag"
          >待开发</span>
          <span
            v-else
            class="module-go"
          >进入 →</span>
        </div>
        <p class="module-desc">
          {{ mod.desc }}
        </p>
        <p
          v-if="mod.meta"
          class="module-meta"
        >
          {{ mod.meta }}
        </p>
      </component>
    </section>
  </div>
</template>

<style scoped>
/* 首页这块与其他页不同：没有右侧按钮，是纯块级的标题 + 副标题，
   所以**不**用共用的 .wb-page-header（那是 space-between 的 flex 行，
   套上会让标题块收缩到内容宽度，桌面端看得见）。只留一个下边距即可。 */
.page-header {
  margin-bottom: var(--wb-space-7);
}

/* ---------- 今日计划 ---------- */
.panel {
  padding: var(--wb-space-5) var(--wb-space-6) var(--wb-space-6);
  margin-bottom: var(--wb-space-5);
}

.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: var(--wb-space-3) 0 var(--wb-space-4);
}

.panel-title {
  font-size: var(--wb-text-lg);
  font-weight: 600;
}

.panel-meta {
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
}

.panel-more {
  font-size: var(--wb-text-xs);
  color: var(--wb-text-muted);
}

.panel-more:hover {
  color: var(--wb-primary-text);
}

/* 卡片右上角的一撮：数字 + 出口。包一层是为了让 .panel-head 的
   space-between 只面对"标题"和"右侧这一撮"两项 */
.head-right {
  display: flex;
  gap: var(--wb-space-3);
  align-items: baseline;
}

.progress {
  height: 3px;
  overflow: hidden;
  background-color: var(--wb-fill);
  border-radius: var(--wb-radius-pill);
}

.progress-fill {
  height: 100%;
  background-color: var(--wb-primary);
  border-radius: inherit;
  transition: width 0.2s var(--wb-ease);
}

.task-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

/* 首页的任务是只读摘要：不做勾选框也不进入编辑，要改去每日计划页。
   两处都能改的话，同一件事就有两个入口，出问题时不知道是哪边写的 */
.task {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  min-height: 40px;
  padding: 8px 0;
  border-bottom: 1px solid var(--wb-hairline);
}

.task:last-child {
  border-bottom: none;
}

.task-content {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--wb-text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task.is-done .task-content {
  color: var(--wb-text-muted);
  text-decoration: line-through;
}

/* 圆形勾选圈，尺寸不接字号阶：圈内要塞下 12px 的勾，和正文 token 无关 */
.task-mark {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 20px;
  height: 20px;
  font-size: 12px;
  color: var(--wb-primary-on);
  border: 1.5px solid var(--wb-border-strong);
  border-radius: 50%;
}

.task.is-done .task-mark {
  background-color: var(--wb-primary);
  border-color: var(--wb-primary);
}

.empty {
  padding: 20px 0;
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
}

.link {
  color: var(--wb-primary-text);
  text-decoration: underline;
}

.more {
  display: inline-block;
  margin-top: 10px;
  font-size: var(--wb-text-xs);
  color: var(--wb-text-muted);
}

.more:hover {
  color: var(--wb-primary-text);
}

/* ---------- 今日课程 ---------- */
.course-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.course {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  min-height: 40px;
  padding: 8px 0;
  border-bottom: 1px solid var(--wb-hairline);
}

.course:last-child {
  border-bottom: none;
}

/* 节次是这一行里唯一"定宽可比"的东西，给固定宽度让课名上下对齐 */
.course-time {
  flex-shrink: 0;
  width: 76px;
  font-size: var(--wb-text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--wb-text-muted);
}

.course-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--wb-text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.course-meta {
  flex-shrink: 0;
  font-size: var(--wb-text-xs);
  color: var(--wb-text-muted);
}

/* ---------- 即将到来 ---------- */
.soon-panel {
  padding: var(--wb-space-5) var(--wb-space-6) var(--wb-space-5);
  margin-bottom: var(--wb-space-5);
}

.soon-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: var(--wb-space-3);
  margin-bottom: var(--wb-space-1);
  border-bottom: 1px solid var(--wb-hairline);
}

.soon-title {
  font-size: var(--wb-text-lg);
  font-weight: 600;
}

.soon-more {
  font-size: var(--wb-text-xs);
  color: var(--wb-text-muted);
}

.soon-more:hover {
  color: var(--wb-primary-text);
}

/* ---------- 每日新闻 ---------- */
.news-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.news {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  min-height: 40px;
  padding: 8px 0;
  border-bottom: 1px solid var(--wb-hairline);
}

.news:last-child {
  border-bottom: none;
}

/* 标题占满剩余宽度、超长省略：它是一行里唯一需要读的东西 */
.news-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--wb-text-sm);
  color: var(--wb-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

a.news-title:hover {
  color: var(--wb-primary-text);
  text-decoration: underline;
}

/* 没有链接的那几条：不是链接就不要摆出链接的样子 */
.news-title.is-plain {
  color: var(--wb-text-secondary);
}

.news-meta {
  display: flex;
  flex-shrink: 0;
  gap: var(--wb-space-3);
  align-items: baseline;
  font-size: var(--wb-text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--wb-text-muted);
}

/* ---------- 模块总览 ---------- */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--wb-space-4);
}

.module {
  padding: var(--wb-space-5);
  transition: border-color var(--wb-duration) var(--wb-ease),
    background-color var(--wb-duration) var(--wb-ease);
}

/* 已实现的模块：悬停加深底色与描边即可，不做位移和投影 */
.module.is-link:hover {
  background-color: var(--wb-surface-hover);
  border-color: var(--wb-border-strong);
}

.module-go {
  flex-shrink: 0;
  font-size: var(--wb-text-xs);
  color: var(--wb-text-muted);
}

.module.is-link:hover .module-go {
  color: var(--wb-primary-text);
}

.module-head {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  justify-content: space-between;
}

.module-ident {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  min-width: 0;
}

/* 像 iOS 设置的图标：32px tint 圆角方块里放一个线性图标 */
.module-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  font-size: 17px;
  color: var(--wb-primary-text);
  background-color: var(--wb-primary-soft);
  border-radius: var(--wb-radius-sm);
}

.module-title {
  overflow: hidden;
  font-size: var(--wb-text-base);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 标签坐在蓝色 tint 上，文字用同色系深蓝，保证对比度 */
.module-tag {
  flex-shrink: 0;
  padding: 2px 8px;
  font-size: var(--wb-text-xs);
  color: var(--wb-primary-text);
  background-color: var(--wb-primary-soft);
  border-radius: var(--wb-radius-pill);
}

.module-desc {
  margin-top: var(--wb-space-3);
  font-size: var(--wb-text-sm);
  line-height: 1.45;
  color: var(--wb-text-muted);
}

/* 实时数字单独一行，比说明深一档 —— 它是这张卡片上真正在说话的东西 */
.module-meta {
  margin-top: var(--wb-space-2);
  font-size: var(--wb-text-sm);
  font-weight: 500;
  color: var(--wb-text-secondary);
}

/* ---------- 窄屏 ---------- */
@media (max-width: 768px) {
  /* 今日课程 / 今日新闻两行都是"主内容 + 补充信息"，
     而补充信息（地点·老师 / 来源·时间）都是 flex-shrink: 0 —— 窄屏上
     它们不肯让位，被挤成省略号的只能是中间的课名和标题。允许换行。 */
  .course,
  .news {
    flex-wrap: wrap;
    row-gap: 2px;
  }

  /* 节次那 72px 在窄屏太占地方 */
  .course-time {
    width: 56px;
  }

  /* 仅仅"允许换行"还不够：地点和老师加起来往往不到 130px，
     它们会心安理得地留在第一行，于是被挤扁的还是课名 ——
     实测课名只剩 91px（六个字），而它才是这一行里唯一要读的东西。

     给课名一个下限，逼它把两个 meta 挤到第二行。50% 不是精确值：那一行
     总共 260px 上下，课名拿到 137px（约 9 个字，比原来的 6 个多一半），
     再多会把节次那一列也顶掉。 */
  .course-name {
    min-width: 50%;
  }

  /* 课名 / 标题**不**设 flex-basis: 100%：它们要留在第一行把剩余宽度吃满
     （课名是 flex: 1，本来就会），设成 100% 反而会把课程行拆成四行
     ——「节次 / 课名 / 地点 / 老师」。

     课程行不设，靠自然换行：两处 meta 是 flex-shrink: 0，放不下时自己
     落到第二行，放得下就留在第一行，不必替它决定。
     新闻行只有一处 meta，让它整行走第二行 —— 标题独占第一行更可读。 */
  .news-meta {
    flex-basis: 100%;
  }
}
</style>
