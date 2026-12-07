<script setup lang="ts">
const {
  error,
  direction = "column",
  type = "text",
  height = "36px",
} = defineProps<{
  label?: string;
  placeholder?: string;
  error?: string;
  direction?: "row" | "column";
  type?: "text" | "password";
  height?: string;
}>();

const model = defineModel<string>({ default: "" });

const onClear = () => (model.value = "");
</script>

<template>
  <div class="input-app">
    <div :class="['block', `-${direction}`]">
      <label v-if="label" class="label">{{ label }}:</label>
      <div class="wrapper">
        <input
          v-model="model"
          :type="type"
          class="input"
          :placeholder="placeholder"
        />
        <fa-icon
          v-if="model"
          icon="xmark"
          class="icon -clear"
          @click="onClear"
        />
      </div>
    </div>
    <p v-if="error" class="error">{{ error }}</p>
  </div>
</template>

<style scoped lang="scss">
.input-app {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-height: v-bind(height);
  max-height: v-bind(height);
  > .error {
    font-size: $font-size-sm;
    color: $red;
  }
}

.input-app > .block {
  display: flex;
  height: 100%;
  &.-row {
    flex-direction: row;
    align-items: center;
    gap: 5px;
  }
  &.-column {
    flex-direction: column;
    gap: 8px;
  }
  > .label {
    font-size: $font-size-md;
    font-weight: 600;
    color: material-color(grey, 900);
  }
  > .wrapper {
    flex-grow: 1;
    position: relative;
  }
  > .wrapper > .input {
    width: 100%;
    height: 100%;
    padding: 8px 25px 8px 12px;
    border-radius: $radius-sm;
    border: 2px solid $color-border-bold;
    background-color: $white;
    outline: none;
    transition: $time-fast;
    &:focus {
      border-color: material-color(blue, 200);
    }
  }
  > .wrapper > .icon {
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    color: $red;
    cursor: pointer;
  }
}
</style>
