<script setup>
import { ref } from 'vue'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import AvatarPicker from './AvatarPicker.vue'
import { state, actions } from '../store'
import { avatarClass, avatarStyle } from '../services/avatar'
import { shortUuid } from '../services/uuid'

const picked = ref(state.activeAccountId)
const adding = ref(false)
const newName = ref('')
const newAvatar = ref('av-4')

function confirmAdd() {
  const n = newName.value.trim()
  if (!n) return actions.toast('请输入昵称')
  const id = actions.addAccount({ nickname: n, avatar: newAvatar.value })
  picked.value = id
  adding.value = false
  newName.value = ''
  newAvatar.value = 'av-4'
}

function remove(id, e) {
  e.stopPropagation()
  actions.removeAccount(id)
  if (picked.value === id) picked.value = state.accounts[0]?.id
}

function confirm() {
  actions.switchAccount(picked.value)
  actions.closeModal()
}
</script>

<template>
  <Modal :width="460" :height="620" @close="actions.closeModal()">
    <div class="sheet-body" style="padding-top: 26px; display: flex; flex-direction: column">
      <div class="sect-h big" style="margin-bottom: 6px">选择账号</div>
      <p style="font-size: 12px; color: var(--dim-2); margin-bottom: 16px">
        本机共有 {{ state.accounts.length }} 个离线账号
      </p>

      <div class="acct-list" style="flex: 1">
        <div
          v-for="a in state.accounts"
          :key="a.id"
          class="acct-item"
          :class="{ on: picked === a.id }"
          @click="picked = a.id"
        >
          <span class="avatar" :class="avatarClass(a.avatar)" :style="avatarStyle(a.avatar)" />
          <div style="min-width: 0">
            <div class="nm">{{ a.nickname }}</div>
            <div style="font-size: 10.5px; color: var(--dim-2); margin-top: 2px">
              UUID {{ shortUuid(a.id) }}
            </div>
          </div>
          <button
            v-if="state.accounts.length > 1"
            class="icolink"
            style="margin-left: auto"
            title="删除账号"
            @click="remove(a.id, $event)"
          >
            <Icon name="trash" />
          </button>
          <span class="ck" :style="state.accounts.length > 1 ? '' : 'margin-left:auto'" />
        </div>

        <!-- 新增 -->
        <div v-if="adding" class="acct-item" style="flex-direction: column; align-items: stretch; gap: 10px">
          <div style="display: flex; align-items: center; gap: 10px">
            <AvatarPicker v-model="newAvatar" :size="30" />
          </div>
          <input
            v-model="newName"
            class="input"
            style="width: 100%"
            maxlength="16"
            placeholder="新账号昵称"
            @keyup.enter="confirmAdd"
          />
          <div style="display: flex; gap: 8px; justify-content: flex-end">
            <button class="btn ghost sm" @click="adding = false">取消</button>
            <button class="btn primary sm" @click="confirmAdd">创建</button>
          </div>
        </div>

        <div v-else-if="!state.accounts.length" class="empty">还没有账号</div>
      </div>

      <button v-if="!adding" class="btn ghost" style="margin-top: 12px" @click="adding = true">
        <Icon name="plus" /> 新增离线账号
      </button>

      <div style="display: flex; gap: 10px; margin-top: 14px">
        <button class="btn ghost" style="flex: 1; justify-content: center" @click="actions.closeModal()">
          取消
        </button>
        <button class="btn primary" style="flex: 1; justify-content: center" @click="confirm">
          确定
        </button>
      </div>
    </div>
  </Modal>
</template>