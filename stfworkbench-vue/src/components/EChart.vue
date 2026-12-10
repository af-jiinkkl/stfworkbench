<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as echarts from 'echarts/core'
import type { EChartsCoreOption } from 'echarts/core'
import { LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

/**
 * 一个薄薄的 echarts 容器，只负责**生命周期**（外加一个字号默认值），不碰业务。
 *
 * 抽出来是因为"初始化和销毁"这段每个图都要写一遍，而写错的方式很安静：
 * 忘了 dispose，组件卸载后实例还挂在那个已经不在文档里的 div 上；
 * 忘了 resize，窗口一变宽图就停在旧尺寸，右边空一块。
 *
 * 这里**按需注册**图表与组件（`echarts/core` 而不是 `echarts`），
 * 完整包的体积是一兆上下，这个页面只用得上饼图和折线图。
 * 代价是将来要用别的图（柱状、地图等）得回到这里补注册 ——
 * 忘了补的症状是"图整个不显示"，控制台会明说缺哪个组件，不算难查。
 */
echarts.use([
  PieChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
])

const props = defineProps<{
  /** 完整的 echarts option。父组件用 computed 算好后传进来 */
  option: EChartsCoreOption
}>()

const el = ref<HTMLDivElement>()

/**
 * `shallowRef` 而不是 `ref`。
 *
 * echarts 实例内部有几百个互相引用的对象。放进 `ref` 会让 Vue 递归遍历
 * 整棵树去建 Proxy —— 初始化肉眼可见地卡，而且 echarts 自己改自己内部状态时
 * 还会触发一批无谓的依赖通知。这里永远只整个替换实例，不做深层改动，
 * 浅层响应式正是想要的粒度。
 */
const chart = shallowRef<echarts.ECharts>()

let observer: ResizeObserver | undefined

/**
 * 图表主题。**ECharts 既不读 CSS 变量，也不会从 body 继承字号和颜色** ——
 * 它的默认字号是写死的 12px，默认调色板是自带的那套蓝绿黄，和全站的
 * iOS 系统色没有关系。所以每次 setOption 前都从 CSS 变量读一遍，
 * 在组件这一处统一补上，页面不必各写一份。
 *
 * 读不到时给一组与 tokens.css 当前值一致的兜底，总比画成 ECharts 默认色接近。
 */
function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

interface ChartTheme {
  fontSize: number
  fontFamily: string
  label: string
  muted: string
  axis: string
  split: string
  surface: string
  palette: string[]
}

/** 坐标轴文字用 xs（13px），不用 sm：15px 的轴标签在 240px 高的图里太抢 */
function chartFontSize(): number {
  const size = Number.parseFloat(cssVar('--wb-text-xs', '13'))
  return Number.isFinite(size) ? size : 13
}

function readChartTheme(): ChartTheme {
  return {
    fontSize: chartFontSize(),
    fontFamily: cssVar('--wb-font-family', 'sans-serif'),
    label: cssVar('--wb-text-secondary', '#3c3c43'),
    muted: cssVar('--wb-text-muted', '#636366'),
    axis: cssVar('--wb-border', 'rgba(60, 60, 67, 0.18)'),
    split: cssVar('--wb-hairline', 'rgba(60, 60, 67, 0.12)'),
    surface: cssVar('--wb-surface-solid', '#ffffff'),
    palette: [1, 2, 3, 4, 5, 6].map(index => cssVar(`--wb-chart-${index}`, '#007aff')),
  }
}

/** xAxis / yAxis 可能是对象也可能是数组，两种都要能接 */
function themeAxis(axis: unknown, theme: ChartTheme): unknown {
  if (!axis) {
    return axis
  }
  if (Array.isArray(axis)) {
    return axis.map(item => themeAxis(item, theme))
  }
  const value = axis as Record<string, any>
  return {
    ...value,
    axisLabel: { color: theme.muted, ...(value.axisLabel ?? {}) },
    axisLine: {
      ...(value.axisLine ?? {}),
      lineStyle: { color: theme.axis, ...(value.axisLine?.lineStyle ?? {}) },
    },
    axisTick: { show: false, ...(value.axisTick ?? {}) },
    splitLine: {
      ...(value.splitLine ?? {}),
      lineStyle: { color: theme.split, type: 'dashed', ...(value.splitLine?.lineStyle ?? {}) },
    },
  }
}

function themeLegend(legend: unknown, theme: ChartTheme): unknown {
  if (!legend) {
    return legend
  }
  if (Array.isArray(legend)) {
    return legend.map(item => themeLegend(item, theme))
  }
  const value = legend as Record<string, any>
  return {
    icon: 'circle',
    itemWidth: 8,
    itemHeight: 8,
    ...value,
    textStyle: {
      color: theme.label,
      fontSize: theme.fontSize,
      ...(value.textStyle ?? {}),
    },
  }
}

function themeTooltip(tooltip: unknown, theme: ChartTheme): unknown {
  if (!tooltip) {
    return tooltip
  }
  const value = tooltip as Record<string, any>
  return {
    backgroundColor: theme.surface,
    borderColor: theme.split,
    extraCssText: 'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12); border-radius: 10px;',
    ...value,
    textStyle: {
      color: theme.label,
      fontSize: theme.fontSize,
      ...(value.textStyle ?? {}),
    },
  }
}

/** 主题默认值在前、调用方选项在后：页面仍然可以整体覆盖任何一项 */
function withChartDefaults(option: EChartsCoreOption): EChartsCoreOption {
  const theme = readChartTheme()
  const value = option as Record<string, any>
  const themed: Record<string, any> = {
    backgroundColor: 'transparent',
    ...value,
    color: value.color ?? theme.palette,
    textStyle: {
      fontSize: theme.fontSize,
      fontFamily: theme.fontFamily,
      color: theme.label,
      ...(value.textStyle ?? {}),
    },
  }
  if (value.legend !== undefined) {
    themed.legend = themeLegend(value.legend, theme)
  }
  if (value.tooltip !== undefined) {
    themed.tooltip = themeTooltip(value.tooltip, theme)
  }
  if (value.xAxis !== undefined) {
    themed.xAxis = themeAxis(value.xAxis, theme)
  }
  if (value.yAxis !== undefined) {
    themed.yAxis = themeAxis(value.yAxis, theme)
  }
  return themed as EChartsCoreOption
}

function applyOption(): void {
  chart.value?.setOption(withChartDefaults(props.option), true)
}

/**
 * 主题一变就重设一次。主题是在 setOption 时读的，不是 init 时，
 * 所以不必销毁重建实例（那会闪一下）。
 * 用 rAF 等一帧：挂 `.dark` 的代码先把类改完，这边再读变量才读得到新值。
 *
 * 两个来源：
 * - 系统深浅色变化 → matchMedia 的 change
 * - 侧栏里手动选浅色/深色 → `wb-theme-change`（见 utils/theme.ts）。
 *   手动切换不会触发 matchMedia，漏掉这一条的话界面变了、图还停在旧色板。
 */
let scheme: MediaQueryList | undefined

function onSchemeChange(): void {
  requestAnimationFrame(applyOption)
}

onMounted(() => {
  if (!el.value) {
    return
  }

  chart.value = echarts.init(el.value)
  applyOption()

  // 用 ResizeObserver 而不是 window 的 resize 事件：这个容器变尺寸未必
  // 因为窗口变了 —— 侧边栏折叠、路由切换重排都会让它变窄，
  // 而那些时候 window 的 resize 根本不触发，图就停在旧宽度上
  observer = new ResizeObserver(() => chart.value?.resize())
  observer.observe(el.value)

  scheme = window.matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', onSchemeChange)
  window.addEventListener('wb-theme-change', onSchemeChange)
})

watch(
  () => props.option,
  () => {
    // notMerge = true：这是"数据整个换了"，不是"打个小补丁"。
    // 默认的合并模式在**系列数量变少**时会把消失的系列留在图上 ——
    // 从 6 个分类筛到 2 个，饼图仍然画着 6 块，后 4 块的数字还是旧的
    applyOption()
  },
)

onBeforeUnmount(() => {
  scheme?.removeEventListener('change', onSchemeChange)
  scheme = undefined
  window.removeEventListener('wb-theme-change', onSchemeChange)
  // 先 disconnect 再 dispose：反过来的话，dispose 触发的尺寸变化
  // 仍会回调进来，此时 chart 已经是一具空壳，resize 会抛错
  observer?.disconnect()
  observer = undefined
  chart.value?.dispose()
})
</script>

<template>
  <div
    ref="el"
    class="chart"
  />
</template>

<style scoped>
/* 高度必须是**具体的**。echarts 初始化时量容器高度，百分比高度在父元素
   没有确定高度时会算成 0，图就静悄悄地不出来（控制台只有一句 warning）。
   所以尺寸由外面给：用这个组件时保证父元素有高度，或直接给它定高 */
.chart {
  width: 100%;
  height: 100%;
}
</style>
