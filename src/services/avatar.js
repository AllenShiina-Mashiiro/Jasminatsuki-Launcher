/** 头像：预设渐变 或 本地图片（128px JPEG dataURL） */

export const PRESETS = ['av-1', 'av-2', 'av-3', 'av-4', 'av-5', 'av-6']

export const isDataUrl = (a) => typeof a === 'string' && a.startsWith('data:')

export function avatarClass(a) {
  return isDataUrl(a) ? '' : a || 'av-1'
}

export function avatarStyle(a) {
  return isDataUrl(a) ? { backgroundImage: `url("${a}")`, backgroundSize: 'cover' } : {}
}

/** 把用户选的图片裁成正方形、压到 128px，返回 dataURL */
export function fileToAvatar(file, size = 128) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) {
      reject(new Error('请选择图片文件'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('图片解码失败'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const side = Math.min(img.width, img.height)
        ctx.drawImage(
          img,
          (img.width - side) / 2,
          (img.height - side) / 2,
          side,
          side,
          0,
          0,
          size,
          size
        )
        resolve(canvas.toDataURL('image/jpeg', 0.86))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}