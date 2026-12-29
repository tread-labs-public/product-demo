import type { Film, Scene, Source, Style } from './model'
import { direct } from './director.ts'

const script: [Scene['kind'], string, string, number][] = [
  ['hook', 'A day in Tokyo', 'Coffee. A temple. Sunset.', 2.8],
  ['product', 'Three stops', 'Too much backtracking.', 3.2],
  ['detail', 'Optimize route', 'Put every stop in order.', 3.4],
  ['result', '24 minutes saved', 'More time for the view.', 3.2],
  ['end', 'Daytrip', 'See more of Tokyo.', 2.4],
]

export function daytrip(style: Style, brief = '', styleBrief = ''): Film {
  const source: Source = {
    fullName: 'Example/Daytrip',
    description: 'Daytrip plans a day in Tokyo and finds a shorter route between stops.',
    language: 'TypeScript', topics: ['travel', 'maps'], stars: 0, files: [], revision: '',
    readme: 'Plan coffee in Kiyosumi, a visit to Sensō-ji in Asakusa and sunset at Tokyo Skytree.',
    ui: { title: 'Daytrip', actions: ['Tokyo in three stops', 'Optimize route'] },
  }
  const custom = style === 'scratch' ? direct(source, brief, style, styleBrief) : undefined
  const timing = custom?.scenes ?? (/\b\d{1,3}[ -]?(?:s|secs?|seconds?)\b/i.test(brief) ? direct(source, brief, style).scenes : undefined)
  const scenes = script.map(([kind, headline, caption, seconds], i) => ({
    kind, headline, caption, seconds: timing?.[i].seconds ?? seconds,
  }))
  const accent = custom?.accent ?? brief.match(/#[a-f\d]{6}\b/i)?.[0] ?? '#ff935f'
  return { source, plan: { title: 'Daytrip', style, accent, scenes, ...(custom && { styleBrief: custom.styleBrief }) } }
}
