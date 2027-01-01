import { createApp } from 'vue'
import App from './App.vue'
import './styles/main.css'
import { i18nPlugin } from './i18n'

createApp(App).use(i18nPlugin).mount('#app')