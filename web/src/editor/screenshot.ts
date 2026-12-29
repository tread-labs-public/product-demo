const fileLimit = 8 * 1024 * 1024
const invalid = 'Choose a valid PNG, JPEG or WebP image.'

// Read dimensions before allocating a bitmap. A small compressed file can still need gigabytes to decode.
function dimensions(bytes: DataView): [number, number] {
  const u8 = (at: number) => bytes.getUint8(at)
  const u16 = (at: number) => bytes.getUint16(at)
  const u24le = (at: number) => bytes.getUint16(at, true) + (u8(at + 2) << 16)
  const u32 = (at: number) => bytes.getUint32(at)
  if (u32(0) === 0x89504e47 && u32(4) === 0x0d0a1a0a && u32(12) === 0x49484452) {
    return [u32(16), u32(20)]
  }
  if (u16(0) === 0xffd8) {
    let i = 2
    while (i + 8 < bytes.byteLength && u8(i) === 0xff) {
      while (i + 8 < bytes.byteLength && u8(i) === 0xff) i++
      const tag = u8(i++)
      if (tag === 0xda || tag === 0xd9 || u16(i) < 2) break
      if (tag >= 0xc0 && tag <= 0xc3) return [u16(i + 5), u16(i + 3)]
      i += u16(i)
    }
  }
  if (u32(0) === 0x52494646 && u32(8) === 0x57454250) {
    if (u32(12) === 0x56503858) return [1 + u24le(24), 1 + u24le(27)]
    if (u32(12) === 0x56503820) return [bytes.getUint16(26, true) & 16383, bytes.getUint16(28, true) & 16383]
    if (u32(12) === 0x5650384c) {
      const size = bytes.getUint32(21, true)
      return [1 + (size & 16383), 1 + ((size >>> 14) & 16383)]
    }
  }
  throw new Error(invalid)
}

export async function readScreenshot(file: File): Promise<string> {
  if (file.size > fileLimit) throw new Error('Choose an image under 8 MB.')
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size < 32) throw new Error(invalid)

  const buffer = await file.arrayBuffer()
  const [width, height] = dimensions(new DataView(buffer))
  if (!width || !height || width * height > 24_000_000 || Math.max(width, height) > 8192) {
    throw new Error('Choose an image up to 24 megapixels and 8192 pixels per side.')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1920 / bitmap.width, 1920 / bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Couldn’t resize the screenshot. Try a smaller file.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/webp', 0.94)
    if (url.length > 4_000_000 || !url.startsWith('data:image/')) {
      throw new Error('Choose a smaller image for this film.')
    }
    return url
  } finally {
    bitmap.close()
  }
}
