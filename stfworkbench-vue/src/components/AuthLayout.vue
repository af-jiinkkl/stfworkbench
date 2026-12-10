<script setup lang="ts">
/**
 * 登录 / 注册页共用的外壳：全屏居中一张**玻璃卡** + 品牌头。
 *
 * 抽出来是因为两个页面除了标题和表单内容，别的一模一样 ——
 * 复制一遍的话，以后调间距要记得改两个地方。
 *
 * 刻意**不用** el-card：它自带头部样式和一套内边距，和这里的居中式
 * 排版对不上，不如直接用 .wb-card 的材质自己排。
 */
defineProps<{
  /** 卡片主标题，同时也是页面的 h1 */
  title: string
}>()
</script>

<template>
  <div class="auth-page">
    <div class="wb-card auth-panel">
      <div class="auth-brand">
        <span class="wb-brand-mark">S</span>
        <span class="wb-brand-name">stfworkbench</span>
      </div>

      <h1 class="auth-title">
        {{ title }}
      </h1>

      <slot />

      <div class="auth-footer">
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 不设底色：让 body 的壁纸透上来，玻璃卡才有可折射的底 */
.auth-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: 24px;
}

.auth-panel {
  width: 100%;
  max-width: 396px;
  padding: 32px 28px 24px;
  background: var(--wb-glass-strong);
  border: 1px solid var(--wb-glass-border);
  border-radius: var(--wb-radius-xl);
  box-shadow: var(--wb-shadow-lg), var(--wb-inner-highlight);
  -webkit-backdrop-filter: var(--wb-blur);
  backdrop-filter: var(--wb-blur);
}

.auth-brand {
  display: flex;
  gap: var(--wb-space-3);
  align-items: center;
  justify-content: center;
}

/* 品牌标的样式在 styles/index.css 的 .wb-brand-mark（侧栏共用一份） */

.auth-title {
  margin: var(--wb-space-5) 0 var(--wb-space-7);
  font-size: var(--wb-text-2xl);
  font-weight: 600;
  line-height: var(--wb-line-title);
  color: var(--wb-text);
  text-align: center;
  letter-spacing: -0.02em;
}

.auth-footer {
  margin-top: var(--wb-space-5);
  font-size: var(--wb-text-sm);
  color: var(--wb-text-muted);
  text-align: center;
}

/* 页脚里的"去注册 / 去登录"链接。用 :deep 是因为它们由各个页面
   通过插槽传进来，不带本组件的 scoped 属性。 */
.auth-footer :deep(a) {
  font-weight: 500;
  color: var(--wb-primary-text);
}

.auth-footer :deep(a:hover) {
  text-decoration: underline;
}
</style>
