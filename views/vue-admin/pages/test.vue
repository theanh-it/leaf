<script lang="ts" setup>
import AdminPage from "@fe-admin/components/page/admin.vue";
import InputApp from "@fe-admin/components/app/input.vue";
import ButtonApp from "@fe-admin/components/app/button.vue";
import SelectApp from "@fe-admin/components/app/select.vue";
</script>

<template>
  <AdminPage
    title="Dashboard"
    :breadcrumbs="[{ label: 'Trang chủ', to: '/admin' }, { label: 'test' }]"
  >
    <div class="row">
      <InputApp />
      <ButtonApp icon="home" label="Tìm" color="danger" />
      <SelectApp :options="[{ label: 'Theo đơn hàng' }]" />
    </div>
  </AdminPage>
</template>

<style lang="scss" scoped>
.row {
  display: flex;
}
</style>
