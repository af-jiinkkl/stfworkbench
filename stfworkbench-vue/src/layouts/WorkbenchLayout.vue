<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Calendar,
  HomeFilled,
  Memo,
  Monitor,
  Moon,
  Notebook,
  Present,
  Reading,
  Sunny,
  SwitchButton,
  Wallet,
} from '@element-plus/icons-vue'
import { useUserStore } from '@/store/user'
import { readThemeMode, setThemeMode, type ThemeMode } from '@/utils/theme'

/**
 * 工作台外壳：左侧固定导航 + 右侧内容区。
 *
 * 做成 layout 而不是写在 HomeView 里，是因为其余 7 个页面都要共用这套导航 ——
 * 否则每加一个模块就得复制一遍侧边栏。
 */
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

/**
 * 已经做得出来的页面。顺序与首页模块总览一致，两边看着才是同一套。
 */
const navItems = [
  { name: 'home', label: '首页', icon: HomeFilled, to: '/' },
  { name: 'plan', label: '每日计划', icon: Calendar, to: '/plan' },
  { name: 'anniversary', label: '生日纪念日', icon: Present, to: '/anniversary' },
  { name: 'memo', label: '备忘录', icon: Memo, to: '/memo' },
  { name: 'expense', label: '每日消费', icon: Wallet, to: '/expense' },
  { name: 'course', label: '课程表', icon: Notebook, to: '/course' },
  { name: 'news', label: '每日新闻', icon: Reading, to: '/news' },
]

const nickname = computed(() => userStore.userInfo?.nickname ?? '')
/** 没有头像图，用昵称首字做占位。中文取首字、英文取首字母，都成立。 */
const avatarText = computed(() => nickname.value.charAt(0).toUpperCase() || '·')

/**
 * 侧边栏显示的名字。
 *
 * 要区分「没登录」和「已登录但用户信息还在请求路上」：后者如果显示"未登录"，
 * 是当着用户的面说了一句假话。有 token 就说明已登录，此时留空即可。
 */
const accountLabel = computed(() => {
  if (nickname.value) {
    return nickname.value
  }
  return userStore.token ? '' : '未登录'
})

/**
 * 刷新页面后 Pinia 状态清空，但 localStorage 里的 token 还在。
 * 这里拉一次当前用户：既把昵称补上，也顺带向服务端验证 token 是否仍有效
 * （token 过期时 request.ts 的 401 分支会自动跳登录页）。
 *
 * 放在 layout 而不是各个页面里，保证任何页面进来都会补一次。
 */
onMounted(async () => {
  if (!userStore.userInfo && userStore.token) {
    await userStore.fetchCurrentUser()
  }
})

async function handleLogout(): Promise<void> {
  userStore.logout()
  await router.replace({ name: 'login' })
}

/**
 * 外观三态。首帧已经由 index.html 的内联脚本按同一个 localStorage 键挂好类，
 * 这里只负责之后的切换与图标状态。
 *
 * el-dropdown 的 command 类型是 string | number | object，这里自己收窄 ——
 * 直接标注 ThemeMode 的话模板那边的类型对不上
 */
const themeMode = ref<ThemeMode>(readThemeMode())

const themeIcon = computed(() => {
  if (themeMode.value === 'light') {
    return Sunny
  }
  if (themeMode.value === 'dark') {
    return Moon
  }
  return Monitor
})

const themeLabel = computed(() => {
  if (themeMode.value === 'light') {
    return '浅色'
  }
  if (themeMode.value === 'dark') {
    return '深色'
  }
  return '跟随系统'
})

function changeTheme(command: string | number | object): void {
  const mode: ThemeMode = command === 'light' || command === 'dark' ? command : 'system'
  themeMode.value = mode
  setThemeMode(mode)
}
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">
        <span class="wb-brand-mark">S</span>
        <span class="wb-brand-name">stfworkbench</span>
      </div>

      <nav class="nav">
        <router-link
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="nav-item"
          :class="{ 'is-active': route.name === item.name }"
          :title="item.label"
          :aria-label="item.label"
        >
          <el-icon class="nav-icon">
            <component :is="item.icon" />
          </el-icon>
          <span class="nav-label">{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="sidebar-footer">
        <div class="account">
          <span class="avatar">{{ avatarText }}</span>
          <span class="account-name">{{ accountLabel }}</span>
        </div>

        <div class="footer-actions">
          <!-- 三态而不是一个开关：用户可能想让工作台一直浅色，而不是"关掉深色" -->
          <el-dropdown
            trigger="click"
            placement="top-start"
            @command="changeTheme"
          >
            <button
              type="button"
              class="theme-toggle"
              :title="`外观：${themeLabel}`"
              :aria-label="`切换外观，当前${themeLabel}`"
            >
              <el-icon>
                <component :is="themeIcon" />
              </el-icon>
            </button>

            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="system">
                  跟随系统<template v-if="themeMode === 'system'"> · 当前</template>
                </el-dropdown-item>
                <el-dropdown-item command="light">
                  浅色<template v-if="themeMode === 'light'"> · 当前</template>
                </el-dropdown-item>
                <el-dropdown-item command="dark">
                  深色<template v-if="themeMode === 'dark'"> · 当前</template>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <button
            type="button"
            class="logout"
            title="退出"
            aria-label="退出登录"
            @click="handleLogout"
          >
            <el-icon class="logout-icon">
              <SwitchButton />
            </el-icon>
            <span class="logout-text">退出</span>
          </button>
        </div>
      </div>
    </aside>

    <main class="content">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  height: 100%;
}

/* ---------- 侧边栏 ---------- */
.sidebar {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: var(--wb-sidebar-width);
  /* 玻璃外壳：整站只有侧栏、页头、弹窗、浮层做 blur */
  background-color: var(--wb-glass);
  border-right: 1px solid var(--wb-border);
  -webkit-backdrop-filter: var(--wb-blur);
  backdrop-filter: var(--wb-blur);
}

.brand {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  padding: var(--wb-space-7) var(--wb-space-6) var(--wb-space-7);
}

/* 品牌标的样式在 styles/index.css 的 .wb-brand-mark（登录页共用一份） */

.nav {
  flex: 1;
  padding: 0 12px;
  overflow-y: auto;
}

.nav-item {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 44px;
  padding: 10px 12px;
  font-size: var(--wb-text-base);
  color: var(--wb-text-secondary);
  border-radius: var(--wb-radius);
  transition: background-color var(--wb-duration) var(--wb-ease),
    color var(--wb-duration) var(--wb-ease);
}

/* 图标**故意**不走字号阶：图标要比相邻文字大一两像素才显得平衡，
   跟正文同号会看着发虚。所以这里是个独立的数值，不是漏改。 */
.nav-icon {
  font-size: 19px;
  color: var(--wb-text-muted);
}

a.nav-item:hover {
  color: var(--wb-text);
  background-color: var(--wb-surface-hover);
}

/* 当前页：蓝色 tint 胶囊，图标与文字同为蓝色（iOS 侧栏的选中态） */
.nav-item.is-active {
  font-weight: 500;
  color: var(--wb-primary-text);
  background-color: var(--wb-primary-soft);
}

.nav-item.is-active .nav-icon {
  color: var(--wb-primary-text);
}

/* 规划中的模块曾经在这里，样式是 .nav-item.is-disabled（不可点、不响应悬停）。
   六个业务模块全部落地后那段连同"即将上线"标题一起删掉了 —— 空标题下面没有条目
   比灰着更让人困惑。将来再加未实现的模块时，样式照上面那套写：
   文字用 --wb-text-muted、图标用 --wb-text-faint，整体比可用项降一档。 */

/* ---------- 侧边栏底部 ---------- */
.sidebar-footer {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  justify-content: space-between;
  padding: var(--wb-space-5) 18px;
  border-top: 1px solid var(--wb-hairline);
}

.account {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  min-width: 0;
}

.footer-actions {
  display: flex;
  flex-shrink: 0;
  gap: var(--wb-space-1);
  align-items: center;
}

/* 外观按钮：和退出同一套低调处理，平时只是一个图标 */
.theme-toggle {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  font-family: inherit;
  color: var(--wb-text-muted);
  cursor: pointer;
  background: none;
  border: none;
  border-radius: var(--wb-radius-sm);
  transition: color var(--wb-duration) var(--wb-ease),
    background-color var(--wb-duration) var(--wb-ease);
}

.theme-toggle:hover {
  color: var(--wb-text);
  background-color: var(--wb-surface-hover);
}

.theme-toggle .el-icon {
  font-size: 18px;
}

.avatar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  font-size: var(--wb-text-sm);
  font-weight: 500;
  color: var(--wb-primary-text);
  background-color: var(--wb-primary-soft);
  border-radius: 50%;
}

.account-name {
  overflow: hidden;
  font-size: var(--wb-text-base);
  color: var(--wb-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.logout {
  flex-shrink: 0;
  padding: 5px 10px;
  font-family: inherit;
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
  cursor: pointer;
  background: none;
  border: none;
  border-radius: var(--wb-radius-sm);
  transition: color var(--wb-duration) var(--wb-ease),
    background-color var(--wb-duration) var(--wb-ease);
}

.logout:hover {
  color: var(--wb-text);
  background-color: var(--wb-surface-hover);
}

/* 退出图标的**默认状态是隐藏**，只在窄屏图标栏里出现。
   不这么写就等于顺手改了桌面端的样子 —— 上面那条"桌面端零变化"的约束是硬要求。 */
.logout-icon {
  display: none;
}

/* ---------- 内容区 ---------- */
.content {
  flex: 1;
  min-width: 0; /* 不加的话内部超宽内容会把 flex 容器撑破 */
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* ============================================================
 * 窄屏：侧边栏收成 56px 图标栏（常驻，不做抽屉）
 *
 * 268px 的侧边栏在 390px 的手机上会让内容区只剩 122px，整站不可用。
 * 收成图标栏而不是抽屉，是为了**不引入状态** —— 抽屉要配 `isSidebarOpen`、
 * 遮罩、Esc、锁 body 滚动、路由变化时自动关这五样，其中"路由变化时忘了关"
 * 是最容易漏的一条；图标栏把这些全绕开了，导航还始终可见。
 *
 * 断点只取 768px 一个：769–1024px 内容区还有 500px 以上，配合各页自己的
 * 横向滚动已经够用，不再多设一档。
 * ============================================================ */
@media (max-width: 768px) {
  .sidebar {
    /* 桌面用的 --wb-sidebar-width 保持 268px 不动，只在这里覆盖 */
    width: 56px;
  }

  .brand {
    justify-content: center;
    padding: 22px 0 18px;
  }

  .wb-brand-name {
    display: none;
  }

  .nav {
    padding: 0 8px;
  }

  /* 图标栏里图标是唯一的表意元素：居中、给足触摸目标（≥40px） */
  .nav-item {
    justify-content: center;
    min-height: 44px;
    padding: 10px 0;
  }

  /* 文字隐藏会**同时把它从无障碍树里摘掉**，所以模板里必须补 aria-label ——
     否则读屏软件读到的是 7 个没有名字的链接。见模板上的 :aria-label。 */
  .nav-label {
    display: none;
  }

  .nav-icon {
    font-size: 20px;
  }

  /* 底部改竖排：头像、外观、退出依次往下。56px 的栏宽放不下并排的两个按钮 */
  .sidebar-footer {
    flex-direction: column;
    gap: 8px;
    padding: 12px 0;
  }

  .account {
    justify-content: center;
  }

  .footer-actions {
    flex-direction: column;
    gap: 8px;
  }

  .theme-toggle {
    width: 40px;
    height: 40px;
  }

  .account-name {
    display: none;
  }

  .logout {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 0;
  }

  .logout-icon {
    display: inline-flex;
    font-size: 18px;
  }

  .logout-text {
    display: none;
  }
}
</style>
