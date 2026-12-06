<script setup lang="ts">
import { ref, watch } from "vue";

const { tabs, hiddenBorderRadius } = defineProps<{
  tabs: {
    icon?: string;
    label: string;
    key: string;
  }[];
  hiddenBorderRadius?: boolean;
}>();

const emit = defineEmits<{
  (e: "select", key: string): void;
}>();

const activeTab = defineModel<string>();

const viewTabs = ref<Record<string, boolean>>({});

watch(
  activeTab,
  (newVal) => {
    if (!newVal) return;

    viewTabs.value[newVal] = true;
  },
  { immediate: true }
);

const selectTab = (key: string) => {
  activeTab.value = key;
  emit("select", key);
};
</script>

<template>
  <div :class="['admin-tab', { '-hidden-border-radius': hiddenBorderRadius }]">
    <div class="header">
      <div
        v-for="tab in tabs"
        :key="tab.key"
        class="item"
        :class="{ '-active': activeTab === tab.key }"
        @click="selectTab(tab.key)"
      >
        <fa-icon v-if="tab.icon" :icon="tab.icon" />
        <span class="text">{{ tab.label }}</span>
      </div>
    </div>
    <div
      v-for="tab in tabs"
      :key="tab.key"
      :class="['content', { '-active': activeTab === tab.key }]"
    >
      <slot
        :name="tab.key"
        :isShow="viewTabs[tab.key]"
        :isActive="viewTabs[tab.key]"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.admin-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: $radius-md;
  overflow: hidden;
  &.-hidden-border-radius {
    border-radius: 0;
  }
  > .header {
    display: flex;
    flex-direction: row;
    gap: $space-sm;
    background: #eee;
    padding: $space-sm;
    padding-bottom: 0px;
    overflow-x: auto;
  }
  > .header > .item {
    flex-shrink: 0;
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: $space-md;
    padding: $space-md $space-lg;
    border-radius: $radius-md $radius-md 0 0;
    cursor: pointer;
    background: transparent;
    transition: all 0.2s ease-in-out;
    &.-active {
      background: $white;
      border-color: $color-border;
    }
  }
  > .content {
    flex-grow: 1;
    border: 1px solid $color-border;
    border-top: none;
    border-radius: 0 0 $radius-md $radius-md;
    // padding: $spacing-sm $spacing-sm;
    &.-active {
      display: block;
    }
    &:not(.-active) {
      display: none;
    }
  }
}

@media (max-width: 639px) {
  .admin-tab > .header > .item {
    padding: $space-sm $space-md;
    gap: $space-sm;
  }
}
</style>
