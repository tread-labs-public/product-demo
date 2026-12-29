import { shade } from './motion-paint.ts'

const pigments: Record<string, string> = {
  'off-white': '#f8f7ef', 'off white': '#f8f7ef', 'forest green': '#154532', 'midnight blue': '#0c1428',
  'hot pink': '#fa3e9a', 'electric blue': '#2455ff', 'sky blue': '#73c6fc', 'navy blue': '#101b39',
  'neon green': '#43ff48', 'burnt orange': '#cc5500', 'royal blue': '#375bd9', 'rose gold': '#bb767c',
  white: '#ffffff', ivory: '#fffaf0', cream: '#fff2d6', paper: '#f5f2e9', beige: '#ebddc3',
  sand: '#e6cba0', peach: '#ffb38b', coral: '#ff725d', orange: '#ff7728', amber: '#ffae21',
  copper: '#b9673c', rust: '#b24528', terracotta: '#bb5038', red: '#e52a37', crimson: '#bd1235',
  burgundy: '#671828', pink: '#ff76b3', blush: '#ffc7cd', rose: '#dc4268', magenta: '#ec1abb',
  lavender: '#c4adff', lilac: '#c9aeec', violet: '#8352ff', purple: '#9842c9', indigo: '#4736ad',
  blue: '#2962ff', cobalt: '#194ac6', navy: '#101b39', midnight: '#0c1428', sky: '#73c6fc',
  cyan: '#35e9ff', aqua: '#31eeee', teal: '#008984', turquoise: '#24d5c4', mint: '#72e7ba',
  sage: '#92ac89', emerald: '#139e67', green: '#20b960', forest: '#154532', olive: '#777f35',
  lime: '#bbf634', yellow: '#ffda24', gold: '#dca637', brown: '#70442c', chocolate: '#48291e',
  charcoal: '#28292c', gray: '#888b92', grey: '#888b92', silver: '#c7c9d0', black: '#000000',
}

const colors = new RegExp('#(?:[a-f0-9]{6}|[a-f0-9]{3})\\b|\\b(?:' + Object.keys(pigments).join('|') + ')\\b', 'gi')

function pigment(token: string) {
  if (!token.startsWith('#')) return pigments[token.toLowerCase()]
  return token.length === 4 ? '#' + Array.from(token.slice(1), c => c + c).join('') : token
}

function palette(brief: string) {
  const matches = Array.from(brief.matchAll(colors), match => {
    const prefix = brief.slice(0, match.index)
    const before = prefix.replace(/\b(?:deep|dark|pale|light|pastel|bright)\s+$/i, '')
    const after = brief.slice(match.index + match[0].length)
    const background = /\b(?:on|background|backdrop|canvas|bg)\s*(?:is |of |in |a |an |[:=] *)?$/i.test(before)
      || /^\s+(?:background|backdrop|canvas|bg|paper)\b/i.test(after)
    const accent = /\b(?:accent|highlight)s?\s*(?:in |of |[:=] *)?$/i.test(before)
      || /^\s+(?:accent|highlight|detail|pop)s?\b/i.test(after)
    const ink = /\b(?:text|lettering|type|ink|headlines?)\s*(?:in |[:=] *)?$/i.test(before)
      || /^\s+(?:text|lettering|type|titles?|headlines?|ink)\b/i.test(after)
    const base = pigment(match[0])
    const color = match[0].startsWith('#') ? base
      : /\b(?:pale|light|pastel)\s+$/i.test(prefix) ? shade(base, .52)
      : /\b(?:dark|deep)\s+$/i.test(prefix) ? shade(base, -.53) : base
    return { color, token: match[0].toLowerCase(), background, accent, ink }
  })
  const dark = /\b(dark|night|moody|noir|neon|cyberpunk)\b/i.test(brief)
  const light = /\b(light|bright|daylight|airy|pastel) (?:background|canvas|backdrop|mode)\b/i.test(brief)
  const paper = matches.find(m => m.background) ?? matches.find(m => !m.ink && !m.accent
    && /^(white|off[ -]white|black|charcoal|navy|midnight|ivory|paper|cream|beige)$/.test(m.token))
    ?? (matches.length === 2 && matches.every(m => m.token.startsWith('#') && !m.ink && !m.accent)
      && !/\bgradient\b/i.test(brief) ? matches[1] : undefined)
  const background = paper?.color ?? (dark && !light ? '#101114' : '#fafaf9')
  const ink = matches.find(m => m.ink && m !== paper)?.color
  const free = matches.filter(m => m !== paper && !m.ink && !(m.token === 'paper' && paper))
  const main = free.find(m => m.accent) ?? free.find(m => m.token.startsWith('#')) ?? free[0]
  const tone = /\b(warm|sunset|earthy|autumn)\b/i.test(brief) ? '#db6834'
    : /\b(cool|ocean|icy|winter)\b/i.test(brief) ? '#358cd6'
    : /\b(neon|electric|vivid|vibrant|bright)\b/i.test(brief) ? '#6551ff'
    : /\b(pastel|soft)\b/i.test(brief) ? '#bc9de8' : undefined
  const accent = main?.color ?? ink ?? tone ?? contrastInk(background)
  const secondary = free.find(m => m.color !== accent)?.color ?? accent
  return { background, ink: readable(ink ?? contrastInk(background), background), coloredText: !!ink, accent, secondary }
}

function luminance(color: string) {
  const channels = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  return .2126 * r + .7152 * g + .0722 * b
}

function contrastInk(background: string) {
  return luminance(background) > .179 ? '#000000' : '#ffffff'
}

// Keep the original accent for artwork. Only adjust ink when the requested pair is hard to read.
export function readable(color: string, background: string, ratio = 4.5) {
  const surface = luminance(background) + .05
  const target = contrastInk(background)
  for (let step = 0; step < 10; step++) {
    const ink = luminance(color) + .05
    if (Math.max(surface / ink, ink / surface) >= ratio) return color
    color = shade(color, target === '#ffffff' ? .2 : -.2)
  }
  return target
}

function travel(words: string) {
  if (/\b(fade[sd]?|dissolves?|cross[ -]?fade|still|static|no motion)\b/.test(words)) return 'fade'
  if (/\b(zoom|pull|scale)\w* (out|back|down)\b/.test(words)) return 'out'
  if (/\b(zoom\w*|push\w* in|dolly|scale\w* up)\b/.test(words)) return 'in'
  if (/\b(leftward\w*|right to left|(?:pan|mov|slid|travel|sweep)\w* (?:to (?:the )?)?left|from (?:the )?right|horizontal)\b/.test(words)) return 'left'
  if (/\b(rightward\w*|left to right|(?:pan|mov|slid|travel|sweep)\w* (?:to (?:the )?)?right|from (?:the )?left)\b/.test(words)) return 'right'
  if (/\b(down\w*|descend\w*|from (?:the )?(?:top|above))\b/.test(words)) return 'down'
  return 'up'
}

export function scratchDesign(brief: string) {
  const words = brief.toLowerCase().replace(/\b(?:no|without|avoid) (?:any )?(?:grid|dot|wave|gradient|circle|glow|ring|block|square|zoom|fade|slide)s?\b/g, '')
  const fast = /\b(fast\w*|brisk|quick\w*|snappy|punchy|energetic|kinetic|rapid|speedy)\b/.test(words)
  const slow = /\b(slow\w*|gentle|calm|quiet|relaxed|dreamy|deliberate|unhurried)\b/.test(words)
  const seconds = fast ? [2.2, 2.9, 2.6, 3.3, 2.1] : slow ? [3.6, 5.3, 4.9, 5.8, 3.4] : [2.7, 4, 3.6, 4.5, 2.7]
  const family = /\b(mono|monospac\w*|terminal|typewriter|code|console)\b/.test(words) ? 'Plex, monospace'
    : /\b(sans|sansserif|grotesk|inter|swiss)\b/.test(words) ? 'Inter, sans-serif'
    : /\b(serif|georgia|times|editorial|bookish|classical|literary|magazine)\b/.test(words) ? 'Georgia, serif'
    : 'Inter, sans-serif'
  const weight = /\b(bold|black weight|heavy|thick|chunky|brutalist|poster)\b/.test(words) ? 800
    : /\b(thin|fine|delicate|light(?:weight)? (?:text|type|font))\b/.test(words) ? 350
    : family.startsWith('Georgia') ? 400 : family.startsWith('Plex') ? 500 : 580
  const size = /\b(large|big|huge|giant|oversize\w*|massive|poster)\b/.test(words) ? 1.32
    : /\b(small|compact|tiny|understated)\b/.test(words) ? .77 : 1
  const align = /\b(?:right[ -]align\w*|align\w* right|text (?:on (?:the )?)?right)\b/.test(words) ? 'right'
    : /\b(cent(?:er|re)\w*|stack\w*|symmetr\w*)\b/.test(words) ? 'center'
    : /\b(left[ -]align\w*|align\w* left|text (?:on (?:the )?)?left|split|side by side|asymmetr\w*|editorial|swiss)\b/.test(words) ? 'left' : 'center'
  return {
    ...palette(brief), seconds, speed: fast ? .72 : slow ? 1.3 : 1, travel: travel(words),
    family, weight, size, align, italic: /\b(italic\w*|slanted)\b/.test(words),
    uppercase: /\b(all[ -]?caps|uppercase|capitals)\b/.test(words),
    spaced: /\b(spaced|tracked|wide (?:letters|type|tracking))\b/.test(words),
    textOnly: /\b(?:text|type|typography)[ -]only\b|\bonly (?:text|type|typography)\b|\b(?:no|without) graphics\b/.test(words),
    gradient: /\b(gradient\w*|glow\w*|aurora|haze|nebula)\b/.test(words),
    grid: /\b(grid\w*|blueprint|graph paper|wireframe)\b/.test(words),
    dots: /\b(dots?|dotted|halftone|stipple)\b/.test(words),
    circles: /\b(circles?|circular|orbs?|rings?|orbit\w*|discs?|bubbles?)\b/.test(words),
    waves: /\b(waves?|wavy|flowing|ribbons?|contours?)\b/.test(words),
    blocks: /\b(blocks?|squares?|rectangles?|geometric|geometry|bauhaus|brutalist)\b/.test(words),
    outline: /\b(outline\w*|rings?|line art|wireframe|hollow)\b/.test(words),
    rounded: /\b(rounded|soft|organic|pill\w*)\b/.test(words),
  } as const
}

export type ScratchDesign = ReturnType<typeof scratchDesign>
