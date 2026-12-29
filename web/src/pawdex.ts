import { direct, requestedDuration } from './director.ts'
import type { Film, Scene, Source, Style } from './model'

const script: [Scene['kind'], string, string, number][] = [
  ['hook', 'Pick your pet.', 'Cat, dog and hamster coins.', 3],
  ['product', 'Meet $NIBS.', 'One very hungry hamster.', 2.7],
  ['detail', 'Set a limit.', 'Buy 1,000 $NIBS at $0.05.', 3.5],
  ['result', 'Nibs ate the dip.', '1,000 $NIBS for $50.', 3.4],
  ['end', 'Pawdex', 'Pet memecoins only.', 2.4],
]

export function pawdex(style: Style, brief = '', styleBrief = ''): Film {
  const source: Source = {
    fullName: 'Example/Pawdex',
    description: 'Pawdex is a fictional exchange for pet memecoins.',
    language: 'TypeScript', topics: ['pets', 'memecoins'], stars: 0, files: [], revision: '',
    readme: 'Follow Nibs the hamster, Miso the cat and Wags the dog. Set a limit price and see the order fill on the chart.',
    ui: { title: 'Pawdex', actions: ['Buy $NIBS', 'Limit order', 'Order filled'] },
  }
  const custom = style === 'scratch' ? direct(source, brief, style, styleBrief) : undefined
  const requested = requestedDuration(brief)
  const seconds = requested ?? 15
  const tenths = script.map(([, , , duration], i) => Math.max(i === 0 ? 25 : 20, Math.round(duration * seconds * 10 / 15)))
  // Put any rounding remainder in the longest shot to keep the final hold intact.
  tenths[2] += seconds * 10 - tenths.reduce((sum, n) => sum + n, 0)
  const scenes = script.map(([kind, headline, caption], i) => ({
    kind, headline, caption, seconds: custom && !requested ? custom.scenes[i].seconds : tenths[i] / 10,
  }))
  const accent = custom?.accent ?? brief.match(/#[a-f\d]{6}\b/i)?.[0] ?? '#66ff99'
  return { source, plan: { title: 'Pawdex', style, accent, scenes, ...(custom && { styleBrief: custom.styleBrief }) } }
}
