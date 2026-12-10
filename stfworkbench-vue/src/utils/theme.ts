/**
 * 外观：跟随系统 / 浅色 / 深色。
 *
 * 三态而不是简单的"开/关"：用户在系统深色下也可能想让这个工作台保持浅色，
 * 而"改成浅色"和"跟随系统"是两件事 —— 只做二态的话，选过一次浅色之后，
 * 系统再切深色也不会跟了，且再也回不到"跟随"。
 *
 * 持久化键 `wb-theme` 与 `index.html` 里的首帧脚本**必须一致**。
 * 那个脚本跑在模块加载之前，负责在首帧就决定挂不挂 `.dark`；
 * 这里只负责后续切换。两边各读各的会得到"刷新后才生效"或闪一下白。
 */
export type ThemeMode = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'wb-theme'

/** 读取用户偏好。存了非法值或 localStorage 不可用时都退回"跟随系统" */
export function readThemeMode(): ThemeMode {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  }
  catch {
    return 'system'
  }
}

function prefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** 当前模式最终是不是深色 */
export function resolveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') {
    return true
  }
  if (mode === 'light') {
    return false
  }
  return prefersDark()
}

/**
 * 把模式落到 `<html>` 的 `.dark` 上 —— 所有 CSS 变量与 EP 的深色值都挂在它上面。
 *
 * 再发一个 `wb-theme-change` 事件：系统主题变化由浏览器派发 matchMedia 的
 * change，但**手动切换不会触发它**。EChart 的命令式 setOption 需要有人叫醒，
 * 否则切完主题两张图还停在旧色板上（界面不报错，只是颜色不对）。
 */
export function applyThemeMode(mode: ThemeMode): void {
  document.documentElement.classList.toggle('dark', resolveDark(mode))
  window.dispatchEvent(new Event('wb-theme-change'))
}

/** 保存并立即生效 */
export function setThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  }
  catch {
    // 隐私模式下写不进去。本次会话仍然生效，只是刷新后回到跟随系统
  }
  applyThemeMode(mode)
}
