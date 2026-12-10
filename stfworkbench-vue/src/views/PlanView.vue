<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check, Delete, EditPen, Plus } from '@element-plus/icons-vue'
import Sortable from 'sortablejs'
import * as planApi from '@/api/planApi'
import type { PlanTask } from '@/types/plan'
import { addDays, addMonths, today } from '@/utils/date'

/**
 * 每日计划。对应 docs/接口清单.md §4 的 6 个接口。
 *
 * 分两个模式：
 * - **按天**：核心交互，增删改 + 勾选完成
 * - **回顾**：按区间查历史（需求要求可查看 6 个月内）
 */

const mode = ref<'day' | 'review'>('day')

const todayStr = today()

// ---------- 按天 ----------
const date = ref(todayStr)
const tasks = ref<PlanTask[]>([])
const loading = ref(false)
const newContent = ref('')
const adding = ref(false)

const completedCount = computed(
  () => tasks.value.filter((task) => task.completed === 1).length,
)

const percent = computed(() =>
  tasks.value.length
    ? Math.round((completedCount.value / tasks.value.length) * 100)
    : 0,
)

async function loadDay(): Promise<void> {
  loading.value = true
  try {
    tasks.value = await planApi.listByDate(date.value)
  }
  catch {
    // 拦截器已经弹过提示了，这里接住只是为了不冒成 unhandled rejection ——
    // 下面两个调用点（onMounted、onDateChange）都没人接这个 promise
  }
  finally {
    loading.value = false
  }
}

function goToday(): void {
  date.value = todayStr
}

// 日期一改就重新拉。用 @change 而不是 watch(date)：用户连续翻日历时会触发
// 多次请求，@change 只在选定后触发一次。
function onDateChange(): void {
  void loadDay()
}

async function add(): Promise<void> {
  const content = newContent.value.trim()
  if (!content) {
    return
  }

  adding.value = true
  try {
    const created = await planApi.createTask({ planDate: date.value, content })
    // 后端的 sortOrder 取当天最大值 + 1，所以新任务必然在末尾 ——
    // 直接 push 与再次拉取的顺序一致。
    // （早先靠的是"后端返回 0、同值之间按 id 排"，那要求当天排序值全是 0；
    //   有了拖动排序之后这个前提不成立，改由后端显式取 max+1）
    tasks.value.push(created)
    newContent.value = ''
  }
  catch {
    // 拦截器弹过提示了。**留着输入框里的内容**，用户改完能直接重试 ——
    // 清空是写在 try 里成功路径上的，失败时不该走到
  }
  finally {
    adding.value = false
  }
}

/**
 * 勾选完成。用乐观更新：勾选必须立刻有反馈，等一个网络来回会明显发顿。
 * 失败则回滚 —— 否则界面显示的是一个并没有存进库的状态，
 * 用户刷新后会看到勾又弹回去了，却不知道哪次是真的。
 */
async function toggle(task: PlanTask): Promise<void> {
  const next = task.completed === 1 ? 0 : 1
  const previous = task.completed
  task.completed = next

  try {
    const updated = await planApi.updateCompleted(task.id, next)
    Object.assign(task, updated)
  }
  catch {
    task.completed = previous
  }
}

async function remove(task: PlanTask): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除「${task.content}」吗？`, '删除任务', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  }
  catch {
    // 用户点了取消。ElMessageBox 取消时是 reject，不是返回 false，
    // 不接住的话会冒成未处理的 Promise 异常
    return
  }

  try {
    await planApi.removeTask(task.id)
  }
  catch {
    // 同 saveEdit：拦截器弹过提示，接住是为了不冒成 unhandled rejection。
    // 直接返回 —— 本地那条不能先删掉，否则界面显示已删、刷新一下它又回来了
    return
  }

  tasks.value = tasks.value.filter((item) => item.id !== task.id)
  ElMessage.success('已删除')
}

// ---------- 行内编辑 ----------
const editingId = ref<number | null>(null)
const editingContent = ref('')
const editInput = shallowRef<{ focus: () => void } | null>(null)

/**
 * v-for 里的模板 ref 会被收集成数组，拿不准下标对应哪一项。
 * 用函数式 ref 只留住当前正在编辑的那一个 —— 反正同时只会渲染一个输入框。
 *
 * 这里要绕一次 unknown：el-input 实例上确实有 focus()，但 Vue 给函数式 ref 的
 * 形参类型是 ComponentPublicInstance，里面没有这个方法。仅此一处，不做类型体操。
 * 传 null 表示组件已卸载，必须跟着清掉，否则会攥着一个失效的实例。
 */
function registerEditRef(el: Element | ComponentPublicInstance | null): void {
  editInput.value = el ? (el as unknown as { focus: () => void }) : null
}

async function startEdit(task: PlanTask): Promise<void> {
  editingId.value = task.id
  editingContent.value = task.content
  await nextTick()
  editInput.value?.focus()
}

function cancelEdit(): void {
  editingId.value = null
}

async function saveEdit(task: PlanTask): Promise<void> {
  // Esc 取消后输入框会失焦，从而又触发一次 blur。editingId 已经清掉，
  // 靠这个判断把那次多余的保存挡下来，否则"取消"反而会把改动存进去。
  if (editingId.value !== task.id) {
    return
  }

  const content = editingContent.value.trim()
  if (!content) {
    ElMessage.warning('任务内容不能为空')
    return
  }
  if (content === task.content) {
    editingId.value = null
    return
  }

  try {
    const updated = await planApi.updateTask(task.id, { content })
    const index = tasks.value.findIndex((item) => item.id === task.id)
    if (index >= 0) {
      // 就地替换而不是整表重拉：重拉会让列表滚动位置和正在编辑的状态一起丢掉
      tasks.value[index] = updated
    }
  }
  catch {
    // 拦截器弹过提示了。**留在编辑态**让用户改完重试。
    // 这里若照常往下把 editingId 清掉，那一行会显示回旧内容 ——
    // 看上去像"保存成功了但没生效"，是最难查的那种表现
    return
  }

  editingId.value = null
}

// ---------- 拖动排序 ----------

/** 长按多久才起拖。桌面端鼠标也走长按，两端手势一致，不必记两套 */
const DRAG_DELAY_MS = 400

/** 手指挪出几个像素就判为纵向滚动、不起拖 —— 不然窄屏下划不动列表 */
const DRAG_TOUCH_THRESHOLD = 4

const listRef = ref<HTMLElement | null>(null)

let sortable: Sortable | null = null

/** 松手后把新顺序存回后端。`taskIds` 已按界面上的新顺序排好 */
async function persistOrder(taskIds: number[]): Promise<void> {
  try {
    // 用服务端返回的列表覆盖本地：它才是权威顺序，顺带验掉"到底写进去没有"
    tasks.value = await planApi.reorderTasks({ planDate: date.value, taskIds })
  }
  catch {
    // 拦截器弹过提示了（比如"任务列表已变化，请刷新后重试"）。
    // 把顺序拉回服务端的真实状态 —— 不拉的话界面停在"没存进去的那个顺序"上，
    // 刷新一次就变回去了，用户以为拖坏了
    await loadDay()
  }
}

/**
 * 建立 / 重建拖拽实例。
 *
 * **必须 watch 而不是 onMounted**：`<ul>` 挂在 `v-if="tasks.length"` 上，
 * 空列表时那个元素根本不存在。只在挂载时初始化一次的话，用户从空列表开始
 * 加第一条，Sortable 是失效的 —— 而且不报错，只是拖不动，这种最难查。
 */
function syncSortable(el: HTMLElement | null): void {
  sortable?.destroy()
  sortable = null
  if (!el) {
    return
  }

  sortable = Sortable.create(el, {
    animation: 150,
    delay: DRAG_DELAY_MS,
    // 鼠标也走"按住 400ms"才起拖：两端口径一致
    delayOnTouchOnly: false,
    // 手指挪出 4px 即判为滚动，不跟纵向滚动抢手势
    touchStartThreshold: DRAG_TOUCH_THRESHOLD,
    // 这几个可点区必须先排除，否则点"删除"会先起拖。
    // 匹配是从事件目标往上找最近的祖先，所以写在方框里的 .el-checkbox__inner
    // 也会被这一条接住，不必再单列
    filter: '.el-checkbox, .task-actions, .task-edit',
    // 默认 true 会连过滤元素的默认行为一起 preventDefault，那样勾选框点不动
    preventOnFilter: false,
    // 编辑态整行是输入框，拖它没有意义（进出编辑态时的切换见下面的 watch）
    disabled: editingId.value !== null,
    ghostClass: 'task-ghost',
    chosenClass: 'task-chosen',

    /**
     * 这里**不**去读 `listRef.value.children`，而是用事件给的
     * `oldIndex` / `newIndex` 直接在 `tasks` 上搬一次。
     *
     * 两个原因：其一，触摸端 Sortable 会往 `<ul>` 里塞一个跟着手指走的克隆节点，
     * 读 children 得先分辨它是谁；其二，那样就得赌"清理 DOM"发生在 onEnd 之前还是之后。
     * `tasks` 的顺序与 `<ul>` 的子元素顺序始终一一对应，下标直接可用。
     */
    onEnd(evt) {
      const { oldIndex, newIndex } = evt
      // 原地松手（下标没变）不必发请求 —— 那只是长按了一下
      if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) {
        return
      }

      const next = [...tasks.value]
      const [moved] = next.splice(oldIndex, 1)
      if (!moved) {
        return
      }
      next.splice(newIndex, 0, moved)
      tasks.value = next

      // 必须先把内存数组按新顺序对齐：Sortable 改的是**真实 DOM**，
      // Vue 的 vdom 还记着旧顺序，两边不一致时一旦有别的更新触发重渲染，
      // 列表会弹回拖动前的位置。这不是乐观更新的取舍，是必须对齐
      void persistOrder(next.map((task) => task.id))
    },
  })
}

watch(listRef, syncSortable, { flush: 'post' })

// 进编辑态就停掉拖动：那一行整行是个输入框，而且长按会和"双击进编辑"抢手势。
// option 是就地改属性，不必整个销毁重建。
watch(editingId, (id) => {
  sortable?.option('disabled', id !== null)
})

// ---------- 回顾 ----------
const range = ref<[string, string]>([addDays(todayStr, -29), todayStr])
const reviewTasks = ref<PlanTask[]>([])
const reviewLoading = ref(false)

/** 按日期分组。接口返回已按日期倒序，这里保持原顺序即可 */
const groupedReview = computed(() => {
  const groups = new Map<string, PlanTask[]>()
  for (const task of reviewTasks.value) {
    const list = groups.get(task.planDate)
    if (list) {
      list.push(task)
    }
    else {
      groups.set(task.planDate, [task])
    }
  }
  return [...groups.entries()].map(([dateKey, items]) => ({ date: dateKey, items }))
})

async function loadReview(): Promise<void> {
  reviewLoading.value = true
  try {
    reviewTasks.value = await planApi.listByRange(range.value[0], range.value[1])
  }
  catch {
    // 拦截器已经弹过提示了，这里接住只是为了不冒成 unhandled rejection ——
    // 两个调用点（onRangeChange、切到回顾模式的 watch）交出去的 promise 都没人接
  }
  finally {
    reviewLoading.value = false
  }
}

function onRangeChange(value: [string, string] | null): void {
  if (!value) {
    return
  }

  // 后端限制区间不超过 6 个月（docs/接口清单.md §4）。这里先拦一道是为了
  // 不让用户白等一次必然失败的请求；它**不能**当作保证 —— 后端那一层才是。
  const limit = addMonths(value[0], 6)
  if (value[1] > limit) {
    ElMessage.warning('查询区间不能超过 6 个月，已截断到上限')
    range.value = [value[0], limit]
  }

  loadReview()
}

function doneIn(items: PlanTask[]): number {
  return items.filter((task) => task.completed === 1).length
}

/** 把 yyyy-MM-dd 说成人话。跨年时补上年份，否则"1 月 5 日"会有歧义 */
function friendlyDate(dateStr: string): string {
  if (dateStr === todayStr) {
    return '今天'
  }
  if (dateStr === addDays(todayStr, -1)) {
    return '昨天'
  }
  if (dateStr === addDays(todayStr, 1)) {
    return '明天'
  }

  const [year, month, day] = dateStr.split('-').map(Number)
  const label = `${month} 月 ${day} 日`
  return year === Number(todayStr.slice(0, 4)) ? label : `${year} 年 ${label}`
}

watch(mode, (current) => {
  if (current === 'review' && !reviewTasks.value.length) {
    loadReview()
  }
})

onMounted(loadDay)
</script>

<template>
  <div class="wb-page">
    <header class="wb-page-header">
      <div>
        <h1 class="wb-title">
          每日计划
        </h1>
        <p class="wb-subtitle">
          今天要做的事，做完打个勾。
        </p>
      </div>

      <el-radio-group v-model="mode">
        <el-radio-button value="day">
          按天
        </el-radio-button>
        <el-radio-button value="review">
          回顾
        </el-radio-button>
      </el-radio-group>
    </header>

    <!-- ========== 按天 ========== -->
    <template v-if="mode === 'day'">
      <div class="toolbar">
        <!-- value-format 用的是 dayjs 的记号（YYYY-MM-DD），
             和后端 Java 那套 yyyy-MM-dd 长得像但不是一回事，别照抄 -->
        <el-date-picker
          v-model="date"
          type="date"
          value-format="YYYY-MM-DD"
          :clearable="false"
          placeholder="选择日期"
          @change="onDateChange"
        />
        <el-button
          v-if="date !== todayStr"
          link
          @click="goToday"
        >
          回到今天
        </el-button>
      </div>

      <div
        v-loading="loading"
        class="wb-card panel"
      >
        <div class="panel-head">
          <span class="panel-title">{{ friendlyDate(date) }}的任务</span>
          <span
            v-if="tasks.length"
            class="panel-meta"
          >
            已完成 {{ completedCount }} / {{ tasks.length }}
          </span>
        </div>

        <div
          v-if="tasks.length"
          class="progress"
        >
          <div
            class="progress-fill"
            :style="{ width: `${percent}%` }"
          />
        </div>

        <ul
          v-if="tasks.length"
          ref="listRef"
          class="task-list"
        >
          <li
            v-for="task in tasks"
            :key="task.id"
            :data-id="task.id"
            class="task"
            :class="{ 'is-done': task.completed === 1 }"
          >
            <el-checkbox
              :model-value="task.completed === 1"
              @change="toggle(task)"
            />

            <el-input
              v-if="editingId === task.id"
              :ref="registerEditRef"
              v-model="editingContent"
              class="task-edit"
              @keyup.enter="saveEdit(task)"
              @keyup.esc="cancelEdit"
              @blur="saveEdit(task)"
            />

            <template v-else>
              <!-- 双击也能进入编辑，省得非要去够那个小图标 -->
              <span
                class="task-content"
                @dblclick="startEdit(task)"
              >{{ task.content }}</span>
              <span class="task-actions">
                <el-button
                  link
                  :icon="EditPen"
                  title="编辑"
                  @click="startEdit(task)"
                />
                <el-button
                  link
                  :icon="Delete"
                  title="删除"
                  @click="remove(task)"
                />
              </span>
            </template>
          </li>
        </ul>

        <p
          v-else-if="!loading"
          class="empty"
        >
          这一天还没有任务
        </p>

        <div class="add-row">
          <el-input
            v-model="newContent"
            placeholder="添加一个任务，回车即可"
            :prefix-icon="Plus"
            @keyup.enter="add"
          />
          <el-button
            type="primary"
            :loading="adding"
            @click="add"
          >
            添加
          </el-button>
        </div>
      </div>
    </template>

    <!-- ========== 回顾 ========== -->
    <template v-else>
      <div class="toolbar">
        <el-date-picker
          v-model="range"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          @change="onRangeChange"
        />
        <span class="hint">最多可查 6 个月</span>
      </div>

      <div v-loading="reviewLoading">
        <p
          v-if="!reviewLoading && !groupedReview.length"
          class="empty"
        >
          这段时间还没有记录
        </p>

        <div
          v-for="group in groupedReview"
          :key="group.date"
          class="wb-card day-group"
        >
          <div class="day-head">
            <span class="day-title">{{ friendlyDate(group.date) }}</span>
            <span class="day-meta">{{ group.date }} · 完成 {{ doneIn(group.items) }} / {{ group.items.length }}</span>
          </div>

          <ul class="task-list">
            <li
              v-for="task in group.items"
              :key="task.id"
              class="task is-readonly"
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
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 页面外壳（.wb-page / .wb-title / .wb-subtitle / .wb-page-header）已提到
   styles/index.css，那里也是窄屏 padding 的唯一一处实现。此处不再重复。 */

.toolbar {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
}

.hint {
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
}

/* ---------- 卡片 ---------- */
.panel {
  padding: var(--wb-space-5) var(--wb-space-6) var(--wb-space-6);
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

/* ---------- 任务列表 ---------- */
.task-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.task {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  min-height: 48px;
  padding: 6px 0;
  border-bottom: 1px solid var(--wb-hairline);
}

.task:last-child {
  border-bottom: none;
}

.task-content {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--wb-text-base);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 已完成：文字变淡并划掉。仍然保持可读（用的是达到 4.5:1 的那一档），
   因为用户经常需要回头确认某件事到底做没做 */
.task.is-done .task-content {
  color: var(--wb-text-muted);
  text-decoration: line-through;
}

.task-edit {
  flex: 1;
}

/* 操作按钮平时隐身，悬停才出现 —— 平时让内容自己说话 */
.task-actions {
  display: flex;
  flex-shrink: 0;
  gap: 2px;
  opacity: 0;
  transition: opacity var(--wb-duration) var(--wb-ease);
}

.task:hover .task-actions,
.task:focus-within .task-actions {
  opacity: 1;
}

/* 触屏没有 hover：上面那条永远不会生效，而 opacity: 0 的元素**仍然占位、仍然可点** ——
   用户看不到按钮，却能在那个空位置上误触到"删除"。所以触屏下一律显形。
   判据用 `hover: none`（输入方式）而不是屏幕宽度：1440px 宽的触摸屏笔记本同样没有
   悬停，而手机外接鼠标是有的。同理见 AnniversaryView / MemoView / ExpenseView 三处。 */
@media (hover: none) {
  .task-actions {
    opacity: 1;
  }
}

/* ---------- 拖动排序 ---------- */
/* Sortable 把这两个类名钩子加在**列表里那个 li 自己**身上 —— 触摸端另有一个
   跟手的克隆节点，它带的是 .task-fallback / .task-drag，沿用 .task 的样式即可：
   - .task-ghost：松手会落到这儿的占位条
   - .task-chosen：刚按住、还没挪动的那一瞬
   底色必须显式给：这一行挪出原位置之后，不给底色会把下面的行透出来。 */
.task-ghost {
  background-color: var(--wb-primary-soft);
  border-radius: var(--wb-radius);
}

/* 刚按住、还没松手的那一项：比占位条再重一点，并浮起来一层 */
.task-chosen {
  background-color: color-mix(in srgb, var(--wb-primary) 18%, transparent);
  border-radius: var(--wb-radius);
  box-shadow: var(--wb-shadow-md);
}

/* ---------- 回顾 ---------- */
.day-group {
  padding: var(--wb-space-5) var(--wb-space-6);
  margin-bottom: var(--wb-space-4);
}

.day-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: var(--wb-space-3);
  margin-bottom: var(--wb-space-1);
  border-bottom: 1px solid var(--wb-hairline);
}

.day-title {
  font-size: var(--wb-text-base);
  font-weight: 600;
}

.day-meta {
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
}

/* 回顾是只读的：不提供勾选框和操作按钮，避免误以为能在这里改历史 */
.task.is-readonly {
  min-height: 36px;
  padding: 6px 0;
}

/* 圆形勾选圈；尺寸不接字号阶（圈内要塞下 12px 的勾） */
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

.is-readonly.is-done .task-mark {
  background-color: var(--wb-primary);
  border-color: var(--wb-primary);
}

/* ---------- 添加 ---------- */
.add-row {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.empty {
  padding: var(--wb-space-6) 0;
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
  text-align: center;
}

/* ---------- 窄屏 ---------- */
@media (max-width: 768px) {
  /* 两条工具栏：按天是"日期 + 回到今天"，回顾是"日期区间 + 最多可查 6 个月"。
     日期区间控件默认宽 350px 上下，窄屏的内容区还不到 320px —— 会直接顶破。
     让它占满一行，其余内容换行到下一行。 */
  .toolbar {
    flex-wrap: wrap;
  }

  .toolbar :deep(.el-date-editor) {
    width: 100%;
  }

  /* 回顾里每天一块的"日期 + 完成 N/M"。桌面端这两项一左一右，
     窄屏下 N/M 会被推到很右边、和日期拉得很开，看着像两个不相干的东西，
     改成上下两行。 */
  .day-head {
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
  }
}
</style>
