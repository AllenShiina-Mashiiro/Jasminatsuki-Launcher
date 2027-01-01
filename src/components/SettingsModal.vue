<script setup>
import { ref, computed } from 'vue'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import AvatarPicker from './AvatarPicker.vue'
import { state, ui, actions } from '../store'
import { bridge } from '../services/bridge'
import { avatarClass, avatarStyle } from '../services/avatar'

const nav = [
  { k: 'account', label: '账号', icon: 'user' },
  { k: 'general', label: '常规', icon: 'sliders' },
  { k: 'download', label: '下载', icon: 'download' },
  { k: 'about', label: '关于', icon: 'info' }
]

const tab = computed(() => ui.settingsTab)

const nick = ref(state.profile?.nickname ?? '')
const avatar = ref(state.profile?.avatar ?? 'av-2')

function saveProfile() {
  const n = nick.value.trim()
  if (!n) return actions.toast('昵称不能为空')
  actions.updateProfile({ nickname: n, avatar: avatar.value })
}

const langs = [
  { v: 'zh-CN', t: '简体中文' },
  { v: 'zh-TW', t: '繁體中文' },
  { v: 'ja-JP', t: '日本語' },
  { v: 'en-US', t: 'English' }
]

async function pickLE() {
  const d = await bridge.pickFolder('选择 LocaleEmulator 所在文件夹')
  if (!d) return actions.toast('当前环境无法打开文件夹选择器')
  actions.setSetting('localeEmulator', { ...state.settings.localeEmulator, path: d + '\\LEProc.exe' })
}

const socialFields = [
  { k: 'github', label: 'GitHub', ph: 'https://github.com/你的主号' },
  { k: 'telegram', label: 'Telegram', ph: 'https://t.me/xxx' },
  { k: 'qq', label: 'QQ 群链接', ph: 'https://qm.qq.com/q/xxx' },
  { k: 'email', label: '邮箱', ph: 'you@example.com' }
]

const closeModes = [  { v: 'tray', t: '最小化到系统托盘' },
  { v: 'quit', t: '退出启动器' }
]
</script>

<template>
  <Modal
    :width="900"
    :height="580"
    title="设置"
    :nav="nav"
    :active="tab"
    @nav="(k) => (ui.settingsTab = k)"
    @close="actions.closeModal()"
  >
    <div class="sheet-body">
      <!-- 账号 -->
      <template v-if="tab === 'account'">
        <div class="sect">
          <div class="sect-h big">我的资料</div>

          <div class="rowline" style="align-items: flex-start">
            <div class="lb">头像<small>预设或上传本地图片（自动裁成 128px）</small></div>
            <AvatarPicker v-model="avatar" :size="34" />
          </div>

          <div class="rowline">
            <div class="lb">昵称</div>
            <input v-model="nick" class="input" maxlength="16" />
          </div>

          <div class="rowline">
            <div class="lb">账号类型<small>离线账号 · 后续可绑定博客与游戏档案站</small></div>
            <span style="font-size: 12.5px; color: var(--dim)">本地 · 未绑定</span>
          </div>

          <div style="margin-top: 16px; display: flex; gap: 10px">
            <button class="btn primary" @click="saveProfile"><Icon name="check" /> 保存修改</button>
            <button class="btn ghost" @click="actions.openModal('account')">
              <Icon name="swap" /> 管理账号（{{ state.accounts.length }}）
            </button>
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">本机其他账号</div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px">
            <div
              v-for="a in state.accounts.filter((x) => x.id !== state.profile?.id)"
              :key="a.id"
              class="pathbox"
              style="padding: 8px 12px; gap: 8px"
            >
              <span class="avatar" :class="avatarClass(a.avatar)" :style="avatarStyle(a.avatar)"
                    style="width: 22px; height: 22px" />
              <span style="font-size: 12px">{{ a.nickname }}</span>
              <button class="btn ghost sm" @click="actions.switchAccount(a.id)">切换</button>
            </div>
            <span v-if="state.accounts.length <= 1" style="font-size: 12px; color: var(--dim-2)">
              只有当前一个账号，可在「管理账号」里新增
            </span>
          </div>
        </div>
      </template>

      <!-- 常规 -->
      <template v-else-if="tab === 'general'">
        <div class="sect">
          <div class="sect-h">启动器语言</div>
          <select
            :value="state.settings.language"
            class="sel"
            @change="(e) => actions.setSetting('language', e.target.value)"
          >
            <option v-for="l in langs" :key="l.v" :value="l.v">{{ l.t }}</option>
          </select>
          <p style="font-size: 11.5px; color: var(--dim-2); margin-top: 8px">
            当前为界面预留项，词条表在接入 i18n 后生效。
          </p>
        </div>

        <div class="sect">
          <div class="sect-h">启动器根目录</div>
          <div class="rowline">
            <div class="lb">数据根目录<small>data / games / backup / user / log 都会建在这里</small></div>
            <input class="input" style="width: 300px" :value="state.settings.rootDir" @change="(e) => actions.setSetting('rootDir', e.target.value)" />
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">内存</div>
          <div class="rowline">
            <div class="lb">
              立即释放内存
              <small>等价于 RAMMap 的 Empty Standby List + Empty Working Sets</small>
            </div>
            <button class="btn ghost sm" @click="actions.purgeMemoryNow()">
              <Icon name="cpu" /> 释放
            </button>
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">运行设置</div>
          <label
            class="cbx"
            :class="{ on: state.settings.autoStart }"
            @click.prevent="actions.setSetting('autoStart', !state.settings.autoStart)"
          >
            <i class="box" /><span>开机时自动运行启动器</span>
          </label>
        </div>

        <div class="sect">
          <div class="sect-h">日语转区（Locale.Emulator）</div>
          <div class="rowline">
            <div class="lb">LEProc.exe 路径</div>
            <div style="display: flex; gap: 8px; align-items: center">
              <input
                class="input"
                style="width: 260px"
                placeholder="...\LocaleEmulator\LEProc.exe"
                :value="state.settings.localeEmulator?.path || ''"
                @input="(e) => actions.setSetting('localeEmulator', { ...state.settings.localeEmulator, path: e.target.value })"
              />
              <button class="btn ghost sm" @click="pickLE">选择</button>
            </div>
          </div>
          <div class="rowline">
            <div class="lb">配置 GUID<small>留空则使用 LE 的默认配置</small></div>
            <input
              class="input"
              style="width: 260px"
              :value="state.settings.localeEmulator?.guid || ''"
              @input="(e) => actions.setSetting('localeEmulator', { ...state.settings.localeEmulator, guid: e.target.value })"
            />
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">系统监视</div>
          <label class="cbx" :class="{ on: state.settings.monitor }" @click.prevent="actions.setSetting('monitor', !state.settings.monitor)">
            <i class="box" /><span>在统计卡显示 CPU / 内存 / 显卡 / 磁盘</span>
          </label>
        </div>

        <div class="sect">
          <div class="sect-h">社交链接</div>
          <div class="rowline" v-for="s in socialFields" :key="s.k">
            <div class="lb">{{ s.label }}</div>
            <input
              class="input"
              style="width: 300px"
              :placeholder="s.ph"
              :value="state.settings.social?.[s.k] || ''"
              @input="(e) => actions.setSetting('social', { ...state.settings.social, [s.k]: e.target.value })"
            />
          </div>
          <p style="font-size: 11.5px; color: var(--dim-2); margin-top: 8px">
            留空则点击顶部图标时提示填写。这些链接只保存在本地，不会上传。
          </p>
        </div>

        <div class="sect">
          <div class="sect-h">关闭启动器窗口</div>
          <div style="display: flex; flex-direction: column; gap: 2px">
            <label
              v-for="m in closeModes"
              :key="m.v"
              class="radio"
              :class="{ on: state.settings.closeAction === m.v }"
              @click="actions.setSetting('closeAction', m.v)"
            >
              <i class="rd" />{{ m.t }}
            </label>
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">显示设置</div>
          <label
            class="cbx"
            :class="{ on: state.settings.reopenAfterGame }"
            @click.prevent="actions.setSetting('reopenAfterGame', !state.settings.reopenAfterGame)"
          >
            <i class="box" /><span>退出游戏后不弹出启动器</span>
          </label>
        </div>
      </template>

      <!-- 下载 -->
      <template v-else-if="tab === 'download'">
        <div class="sect">
          <div class="sect-h">下载速度</div>
          <div style="display: flex; flex-direction: column; gap: 4px">
            <label
              class="radio"
              :class="{ on: state.settings.download.unlimited }"
              @click="actions.setDownload('unlimited', true)"
            >
              <i class="rd" />不限制
            </label>
            <label
              class="radio"
              :class="{ on: !state.settings.download.unlimited }"
              @click="actions.setDownload('unlimited', false)"
            >
              <i class="rd" />限制
              <input
                class="input sm"
                style="width: 72px; margin-left: 4px"
                :disabled="state.settings.download.unlimited"
                :value="state.settings.download.limitMBps"
                @change="(e) => actions.setDownload('limitMBps', Math.max(1, Math.min(100, Number(e.target.value) || 1)))"
              />
              <span style="font-size: 12px; color: var(--dim)">MB/s (1-100)</span>
            </label>
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">远程清单地址</div>
          <input v-model="state.settings.remoteManifest" class="input" style="width: 100%" />
          <p style="font-size: 11.5px; color: var(--dim-2); margin-top: 8px; line-height: 1.8">
            用于「远程链接更新」。默认指向 GitHub 上的 manifest.json，可替换为镜像地址。
          </p>
        </div>
      </template>

      <!-- 关于 -->
      <template v-else>
        <div class="sect">
          <div class="sect-h">关于启动器</div>
          <div class="rowline" style="border: 0">
            <div class="lb">启动器版本</div>
            <span style="font-size: 13px; color: var(--dim)">0.2.0</span>
          </div>
          <button class="btn" @click="actions.toast('已是最新版本')">检查更新</button>
        </div>

        <div class="sect">
          <div class="sect-h">启动器日志</div>
          <button class="btn" @click="bridge.openPath('D:/Project/Jasminatsuki/logs')">
            <Icon name="folder" /> 打开日志目录
          </button>
        </div>

        <div class="sect">
          <div class="sect-h">条款与政策</div>
          <a class="link" @click="bridge.openExternal('https://example.com/terms')">用户协议</a>
          <a class="link" @click="bridge.openExternal('https://example.com/privacy')">隐私政策</a>
          <a class="link" @click="bridge.openExternal('https://example.com/kids')">儿童隐私政策</a>
        </div>
      </template>
    </div>
  </Modal>
</template>