import { rollup } from 'rollup'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import { parse, compileScript } from '@vue/compiler-sfc'
import fs from 'node:fs/promises'
import path from 'node:path'

/* 自写 .vue 插件：parse -> compileScript(inlineTemplate) */
function sfc() {
  return {
    name: 'sfc',
    transform(code, id) {
      if (!id.endsWith('.vue')) return null
      const { descriptor, errors } = parse(code, { filename: id })
      if (errors.length) throw new Error(`[sfc] ${id}: ${errors[0].message}`)
      const res = compileScript(descriptor, {
        id: 'x' + Buffer.from(id).toString('hex').slice(-8),
        inlineTemplate: true
      })
      return { code: res.content, map: null }
    }
  }
}

/* CSS 交给 rollup 之外处理 */
function cssStub() {
  return {
    name: 'css-stub',
    transform(code, id) {
      if (id.endsWith('.css')) return { code: '', map: null }
      return null
    }
  }
}

/* 替换 vue esm-bundler 需要的编译期常量 */
function defines() {
  const map = [
    ['process.env.NODE_ENV', '"production"'],
    ['__VUE_OPTIONS_API__', 'true'],
    ['__VUE_PROD_DEVTOOLS__', 'false'],
    ['__VUE_PROD_HYDRATION_MISMATCH_DETAILS__', 'false']
  ]
  return {
    name: 'defines',
    transform(code, id) {
      if (!id.includes('vue')) return null
      let out = code
      for (const [k, v] of map) out = out.split(k).join(v)
      return { code: out, map: null }
    }
  }
}

const outDir = 'dist'
await fs.rm(outDir, { recursive: true, force: true })
await fs.mkdir(path.join(outDir, 'assets'), { recursive: true })

const bundle = await rollup({
  input: 'src/main.js',
  plugins: [sfc(), cssStub(), defines(), nodeResolve({ browser: true, preferBuiltins: false })]
})
await bundle.write({ file: path.join(outDir, 'assets/main.js'), format: 'esm', inlineDynamicImports: true })
await bundle.write({ file: path.join(outDir, 'test.iife.js'), format: 'iife', name: 'Jas', inlineDynamicImports: true })
await bundle.close()

/* 样式与 HTML */
await fs.copyFile('src/styles/main.css', path.join(outDir, 'assets/main.css'))

let html = await fs.readFile('index.html', 'utf8')
html = html
  .replace('<div id="app"></div>', '<div id="app"></div>')
  .replace(
    '<script type="module" src="/src/main.js"></script>',
    '<link rel="stylesheet" href="./assets/main.css" />\n    <script type="module" src="./assets/main.js"></script>'
  )
await fs.writeFile(path.join(outDir, 'index.html'), html)

const jsSize = (await fs.stat(path.join(outDir, 'assets/main.js'))).size
console.log(`build ok · js ${(jsSize / 1024).toFixed(1)} KB`)