import type { Style } from './model'
import { box, disc, halo, linear, rule, type Context } from './motion-paint'
import { coral, cream, layer, line, mix, pagoda, random, shape, tower } from './daytrip-art'

function fuji(c: Context, x: number, y: number, size: number) {
  layer(c, x, y, size, () => {
    shape(c, 'M-603 228 Q-306 178 -149 83 L-74 32 L-43 1 L-24 3 L-15 0 L22 4 L32 2 L51 7 Q175 135 536 228Z', '#7d508b')
    shape(c, 'M-398 196 L-126 93 L-43 2 L-81 63 L-160 106 L-59 66 L-129 117 L-34 91 L-174 177Z', '#a36090')
    shape(c, 'M-149 83 L-74 32 L-43 1 L-24 3 L-15 0 L22 4 L32 2 L51 7 Q98 58 183 100 L118 72 L140 97 L71 57 L92 86 L44 49 L41 56 L16 33 L2 62 L-6 48 L-57 99 L-31 54 L-89 93 L-56 53 L-120 91 L-99 65Z', '#ffd8c8')
    shape(c, 'M-43 2 L-120 91 L-99 65 L-149 83 L-74 32Z M-8 7 L-31 54 L-62 71Z M21 15 L16 32 L2 62Z', '#f5aaad')
  })
}

function cityBlocks(c: Context, depth: number) {
  const next = random(2100 + depth)
  const front = ['#ae6087', '#714785', '#442f73', '#201944', '#120f32'][depth]
  const face = ['#c16781', '#9c5180', '#82518b', '#433061', '#39204f'][depth]
  const windows = ['#ffb474', '#fff1af', '#f78669', '#b270ee', '#8ac7fc']
  const width = 15 + depth * 10
  for (let x = -210; x < 2200;) {
    const w = width * (.4 + next())
    const h = 36 + next() ** 2 * (115 + depth * 12) + 60 * Math.sin(x * .004) ** 4
    const y = -h
    box(c, x, y, w + 1, h, 0, front)
    box(c, x, y, w * .28, h, 0, face)
    if (next() < .6) box(c, x + w * .36, y - 8, w * .43, 8, 0, front)
    if (next() < .3) {
      rule(c, x + w * .48, y, x + w * .48, y - 33, front, 2)
      disc(c, x + w * .48, y - 33, 2, '#ff754d')
    }
    if (depth >= 1) {
      const tint = windows[Math.floor(next() * windows.length)]
      const dx = 4 + depth * 2
      const strip = next() < .27
      c.fillStyle = tint + (depth === 1 ? '78' : 'dc')
      for (let j = y + 10; j < -8; j += dx) {
        if (strip) {
          if (next() < .55) c.fillRect(x + 3, j, w - 6, 2)
        } else {
          for (let k = x + 5; k < x + w - 6; k += dx) {
            if (next() < .34) c.fillRect(k, j, dx * .53, dx * .39)
          }
        }
      }
    }
    x += w - .5
  }
}

function train(c: Context, age: number, accent: string) {
  for (let j = 0; j < 7; j++) {
    layer(c, 608 + age * 399 - j * 286, 0, 1, () => {
      box(c, -270, -77, 187, 14, 6, '#664969')
      box(c, -287, -67, 286, 64, 6, '#231939')
      const path = j === 0 ? 'M-280 0 V-64 Q-280 -70 -274 -70 H-24 Q-13 -70 -7 -54 L8 -15 Q13 -2 2 0Z'
        : 'M-281 0 V-63 Q-281 -70 -274 -70 H-10 Q-3 -70 -3 -64 V0Z'
      shape(c, path, linear(c, 0, -70, 0, 70, '#fff7ca', '#d5a4bc', '#886582'))
      box(c, -280, -22, 276, 11, 0, accent)
      for (let k = 0; k < 8; k++) {
        const x = -274 + k * 33
        box(c, x, -59, 28, 32, 3, '#20173d')
        box(c, x + 3, -56, 22, 26, 2, k % 4 === 1 ? '#fee7a9' : '#ffbb67')
        rule(c, x + 1, -49, x + 26, -49, '#7f5256', 1.7)
        if (k % 3 === 1) {
          disc(c, x + 11, -40, 5, '#402442')
          box(c, x + 4, -36, 14, 8, 6, '#402442')
        }
        if (k === 2 || k === 5) rule(c, x - 2.5, -61, x - 2.5, -4, '#62445b', 2)
      }
      if (!j) {
        shape(c, 'M-23 -59 L-9 -59 L3 -26 L-15 -26Z', '#1f173e')
        disc(c, 3, -14, 5, cream)
      }
      box(c, -245, -1, 88, 11, 3, '#191330')
      box(c, -126, -1, 83, 11, 3, '#191330')
    })
  }
  box(c, -220, 6, 2450, 42, 0, '#161031')
  rule(c, -220, 9, 2190, 9, '#c57473', 3)
  rule(c, -220, 18, 2190, 18, '#4e335d', 4)
  for (let i = -1; i < 8; i++) {
    const x = i * 352 + 77
    layer(c, x, 48, 1, () => {
      shape(c, 'M-122 -5 L-28 42 L-20 162 H20 L28 42 L122 -5 H90 L20 22 L-20 22 L-90 -5Z', '#100f28')
      rule(c, -15, 44, -15, 160, '#483159', 6)
    })
    rule(c, x, -131, x, 4, '#19142e', 6)
    rule(c, x - 22, -125, x + 22, -125, '#19142e', 5)
    line(c, 'M' + x + ' -125 q176 28 352 0', '#241637', 2)
  }
}

export function sky(c: Context, age: number, accent: string, night: boolean, style: Style) {
  const seed = random(415)
  const dusk = mix('#ff6476', accent, .23)
  c.fillStyle = style === 'signal' ? linear(c, 0, 0, 0, 950, '#031932', '#12427f', '#279dc5', '#ffa48c')
    : style === 'launch' && !night ? linear(c, 0, 0, 0, 905, '#281d82', '#7334da', '#f9639d', '#ff905b', '#ffdc79')
    : night ? linear(c, 0, 0, 0, 1030, '#090925', '#201557', '#5b37b8', dusk, '#ffc178')
    : linear(c, 0, -45, 0, 905, '#150e51', '#5021b7', '#984be9', dusk, '#ffb95d')
  c.fillRect(-220, -180, 2360, 1410)
  halo(c, 1420, 690, 1050, 551, '#ff9146', .67)
  for (let i = 0; i < 165; i++) {
    const x = seed() * 2250 - 100 - age * (3 + 2 * seed())
    const y = seed() * 560
    const r = seed()
    const a = (1 - y / 720) * (.62 + .34 * Math.cos(i + age * 2))
    c.save()
    c.globalAlpha *= a
    disc(c, x, y, r * 1.5 + .3, cream)
    if (r > .97) {
      rule(c, x - 6, y, x + 6, y, cream, 1.3)
      rule(c, x, y - 7, x, y + 7, cream, 1.4)
    }
    c.restore()
  }
}

export function sun(c: Context, x: number, y: number, radius: number, accent: string) {
  const peach = mix('#ff7336', accent, .53)
  halo(c, x, y, radius * 1.65, radius * 1.65, peach, .76)
  disc(c, x, y, radius, linear(c, 0, y - radius, 0, radius * 2, '#fff986', '#ffd466', peach, coral))
}

export function city(c: Context, age: number, accent: string, night: boolean) {
  const seed = random(3141)
  for (let i = 0; i < 24; i++) {
    const x = seed() * 2470 - 230 - age * (i % 3 + 1) * 12
    const y = seed() * 495 + 190
    const length = seed() * 290 + 100
    const opacity = .09 + seed() * .19
    layer(c, x, y, 1, () => {
      c.scale(length / 245, .65 + seed() * 1.3)
      shape(c, 'M-134 1 Q-89 -4 -83 -4 Q-65 -12 -35 -11 Q-26 -25 11 -20 Q38 -19 51 -10 Q86 -11 96 -5 L151 0Z', '#ffe3aa')
      box(c, -80, 6, 101, 3, 1, '#ffe7b6')
    }, opacity)
  }
  fuji(c, 1055 - age * 4, 502, 1.19)
  layer(c, -age * 6, 774, 1, () => cityBlocks(c, 0))
  layer(c, -age * 8, 850, 1, () => cityBlocks(c, 1))
  tower(c, 1430 - age * 9, 869, .97, accent)
  layer(c, -age * 10, 907, 1, () => cityBlocks(c, 2))
  layer(c, -age * 12, 972, 1, () => cityBlocks(c, 3))
  pagoda(c, 1778 - age * 16, 927, 1.02)
  c.fillStyle = linear(c, 0, 931, 0, 180, '#5f50ac', '#252056', '#100e29')
  c.fillRect(-220, 930, 2490, 330)
  for (let k = 0; k < 465; k++) {
    const x = 1940 * seed()
    const y = 932 + seed() * 175
    const len = 3 + seed() * (y - 902) * .25
    const color = ['#ff77597f', '#cca4fe59', '#ffe49686', '#2f9ec878'][Math.round(x / 73) % 4]
    c.fillStyle = color
    c.fillRect(x + Math.sin(age * 3 + k) * 7, y, len, 2.8)
  }
  if (night) {
    c.fillStyle = linear(c, 0, 560, 0, 565, '#100b3000', '#130e3870', '#100b2cd6')
    c.fillRect(-230, 500, 2470, 691)
  }
  layer(c, 0, 942, 1, () => train(c, age, accent))
  layer(c, -age * 25, 1196, 1, () => cityBlocks(c, 4))
  for (let i = 0; i < 8; i++) {
    const x = 925 + i * 50 + age * 82
    const y = 324 + Math.sin(.74 * i + 4) * 42 - age * (i % 3 + 1) * 11
    layer(c, x, y, .61 + (i % 4) * .16, () => {
      c.rotate(-.22)
      c.scale(1, 1 + .6 * Math.sin(i + age * 6))
      shape(c, 'M-17 -6 Q-7 -7 0 0 Q7 -8 19 -8 Q6 -5 0 5 Q-8 -3 -17 -6', '#2c1a56')
    })
  }
}

export function blossom(c: Context, age: number) {
  const next = random(978)
  layer(c, 1897 - age * 9, 7, 1, () => {
    c.rotate(.024 * Math.cos(age * 1.8))
    const bark = '#201032'
    shape(c, 'M118 -49 L-21 -3 L-82 56 L-156 78 L-237 140 L-164 72 L-95 43 L-27 -17 L45 -48Z', bark)
    line(c, 'M-80 46 L-119 35 L-186 39 L-255 26 M-160 76 L-123 102 L-116 128 M-203 115 L-256 129 L-294 162', bark, 5)
    line(c, 'M-42 17 L-28 75 L-55 132 L-57 162 M-29 78 L-14 96 L20 143', bark, 9)
    const clusters = [[-254, 25], [-182, 37], [-120, 35], [-37, 26], [-58, 150], [-24, 84], [-112, 121], [-231, 139], [-282, 156], [-209, 106], [-156, 77]]
    for (const [x, y] of clusters) {
      for (let i = 0; i < 7; i++) {
        const size = .36 + .85 * next()
        const tint = ['#953573', '#cf4e93', '#ff85ae', '#ffb9bb'][Math.floor(next() * 4)]
        layer(c, x + 54 * (next() - .5), y + 37 * (next() - .5), size, () => {
          c.rotate(2 * Math.PI * next())
          for (let j = 0; j < 5; j++) {
            c.rotate(Math.PI * .4)
            shape(c, 'M0 1 Q-12 -8 -5 -16 L0 -13 L4 -16 Q12 -9 0 1Z', tint)
          }
          disc(c, 0, 0, 2, '#ffe69d')
        })
      }
    }
  })
  for (let i = 0; i < 29; i++) {
    const z = next()
    const y = ((next() * 1010 + age * (56 + z * 120)) % 1010) - 15
    const x = 1660 + next() * 457 - y * .68 + 78 * Math.sin(age * 1.55 + i)
    layer(c, x, y, .26 + z * .7, () => {
      c.rotate(i + age * (2.2 + z))
      c.scale(1, Math.cos(i + age * 3))
      shape(c, 'M-15 2 Q-5 -11 9 -6 L11 -1 L16 0 Q12 13 -15 2Z', i % 3 === 1 ? '#ffa0b7' : '#ffd2c9')
    }, Math.min(1, (985 - y) / 91, y / 64) * .9)
  }
}
