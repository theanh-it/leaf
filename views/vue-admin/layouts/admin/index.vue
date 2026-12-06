<script setup lang="ts">
import { watch } from "vue";
import { useRoute } from "vue-router";

import HeaderDefault from "@fe-admin/layouts/admin/header.vue";
import LeftBarDefault from "@fe-admin/layouts/admin/left-bar.vue";
import { useAdminNavigation } from "@fe-admin/composables/admin-navigation";

const route = useRoute();
const { isMobile, isMenuOpen, sidebar, toggleMenu, closeMenu } =
  useAdminNavigation();

watch(() => route.fullPath, closeMenu);
</script>

<template>
  <div :class="['layout-default', { '-menuopen': isMobile && isMenuOpen }]">
    <div
      v-if="isMobile && isMenuOpen"
      class="backdrop"
      aria-hidden="true"
      @click="closeMenu"
    />
    <aside
      id="admin-navigation"
      ref="sidebar"
      class="sidebar"
      aria-label="Menu quản trị"
      :role="isMobile ? 'dialog' : undefined"
      :aria-modal="isMobile && isMenuOpen ? true : undefined"
      :inert="isMobile && !isMenuOpen"
      tabindex="-1"
    >
      <div class="menubar">
        <span class="label">Menu quản trị</span>
        <button
          class="close"
          type="button"
          aria-label="Đóng menu"
          @click="closeMenu"
        >
          <fa-icon icon="xmark" />
        </button>
      </div>
      <LeftBarDefault class="navigation" @navigate="closeMenu" />
    </aside>
    <div class="layout-content" :inert="isMobile && isMenuOpen">
      <HeaderDefault
        class="header"
        :menu-open="isMenuOpen"
        @toggle-menu="toggleMenu"
      />
      <div class="page-root">
        <RouterView />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.layout-default {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  background: linear-gradient(180deg, #f4fbff 0%, #f8fbff 100%);
  > .sidebar {
    width: 280px;
    height: 100%;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    outline: none;
  }
  > .sidebar > .menubar {
    display: none;
  }
  > .sidebar > .navigation {
    flex: 1;
    min-height: 0;
  }
  > .layout-content {
    flex-grow: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    position: relative;
  }

  > .layout-content > .header {
    position: sticky;
    top: 0;
    z-index: 10;
    width: 100%;
    flex-shrink: 0;
  }
  > .layout-content > .page-root {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
}

@media (max-width: 1023px) {
  .layout-default {
    height: 100vh;
    height: 100dvh;
    overflow: hidden;

    > .sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      z-index: 30;
      width: min(320px, calc(100vw - 48px));
      height: 100%;
      background: material-color(blue, 900);
      box-shadow: 8px 0 32px rgba(0, 0, 0, 0.2);
      transform: translateX(-100%);
      visibility: hidden;
      transition:
        transform $time-fast,
        visibility $time-fast;
    }
    > .sidebar > .menubar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
      gap: $space-sm;
      padding: $space-sm $space-md;
      color: $white;
    }
    > .backdrop {
      position: fixed;
      inset: 0;
      z-index: 20;
      background: $bg-modal;
      touch-action: none;
    }
    &.-menuopen > .sidebar {
      transform: translateX(0);
      visibility: visible;
    }
    &.-menuopen > .layout-content {
      overflow: hidden;
    }
  }

  .layout-default > .sidebar > .menubar {
    > .close {
      display: grid;
      place-items: center;
      min-width: 44px;
      min-height: 44px;
      border: 1px solid rgba(255, 255, 255, 0.25);
      border-radius: $radius-md;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }
    > .close:focus-visible {
      outline: 2px solid $white;
      outline-offset: 2px;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .layout-default > .sidebar {
    transition: none;
  }
}
</style>
