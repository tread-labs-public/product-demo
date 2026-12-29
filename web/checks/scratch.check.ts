import assert from 'node:assert/strict'
import test from 'node:test'
import { daytrip } from '../src/daytrip.ts'
import { direct, directorPrompt, review, scratchAccent } from '../src/director.ts'
import { illustration } from '../src/illustration.ts'
import type { Film, Source } from '../src/model.ts'
import { drawScratch } from '../src/motion-scratch.ts'
import { readable, scratchDesign } from '../src/scratch.ts'

const source: Source = {
  fullName: 'team/atlas', description: 'Draw maps of your favorite places.', topics: ['maps'],
  language: 'TypeScript', stars: 84, files: ['src/Places.tsx'], revision: 'ab8d73c',
  readme: '## Features\n- Add a place.\n- Export a personal map.',
}
const editorial = 'Cream paper, coral accents, large serif type and slow upward motion'
const technical = 'Black background, cyan grid, monospace type, quick slides left'

test('scratch requires its own direction and keeps style requests out of the story', () => {
  const empty = direct(source, 'Focus on places', 'scratch')
  for (const styleBrief of [undefined, '', ' \n\t']) {
    assert.match(review({ ...empty, styleBrief }).join(' '), /describe.*style/i)
  }
  const plan = direct(source, 'Focus on places', 'scratch', '  ' + editorial + '  ')
  assert.deepEqual(review(plan), [])
  assert.equal(plan.styleBrief, editorial)
  assert.equal(plan.accent, scratchAccent(editorial))
  assert.deepEqual(plan.scenes.map(s => s.caption), empty.scenes.map(s => s.caption))
  assert.deepEqual(direct(source, '', 'signal', technical), direct(source, '', 'signal'))
  plan.scenes[2].caption = 'Start with a bar chart.'
  plan.scenes[3].caption = 'Switch to a line chart.'
  assert.equal(illustration({ source, plan }), undefined)
})

test('the local renderer combines color, type, layout, artwork and motion independently', () => {
  const warm = scratchDesign(editorial)
  const cool = scratchDesign(technical)
  assert.equal(warm.background, '#fff2d6')
  assert.equal(warm.accent, '#ff725d')
  assert.match(warm.family, /Georgia/)
  assert.equal(warm.travel, 'up')
  assert.equal(cool.background, '#000000')
  assert.match(cool.family, /monospace/)
  assert.equal(cool.travel, 'left')
  assert.equal(cool.grid, true)
  assert.ok(cool.speed < warm.speed)
  assert.deepEqual(scratchDesign(technical), cool)
  const mix = scratchDesign('Left-aligned bold sans-serif, cream on #15264b. #F4a accents. Outlined rings, no grid. Zoom in.')
  assert.equal(mix.background, '#15264b')
  assert.equal(mix.accent, '#FF44aa')
  assert.equal(mix.align, 'left')
  assert.match(mix.family, /sans-serif/)
  assert.equal(mix.circles && mix.outline, true)
  assert.equal(mix.grid, false)
  assert.equal(mix.travel, 'in')
  assert.equal(scratchAccent('Background: #102030. Accent: #BE392B.'), '#BE392B')
  assert.equal(scratchAccent('Use #f9d845 on deep navy'), '#f9d845')
  assert.notEqual(readable('#ffffff', '#ffffff'), '#ffffff')
  assert.notEqual(readable('#101010', '#101010'), '#101010')
})

test('tempo drives scene lengths and an explicit running time respects both limits', () => {
  const duration = (brief: string, style: string) => {
    const plan = direct(source, brief, 'scratch', style)
    assert.deepEqual(review(plan), [])
    return Math.round(plan.scenes.reduce((sum, scene) => sum + scene.seconds, 0) * 10) / 10
  }
  assert.ok(duration('', editorial) > duration('', technical))
  assert.equal(duration('', editorial + ' in 19 seconds'), 19)
  assert.equal(duration('15s', editorial + ' in 19 seconds'), 15)
  assert.equal(duration('30 seconds', technical), 26)
  assert.equal(duration('8 seconds', editorial), 12)
})

test('the sample keeps its script and adopts the same direction and timing as a real project', () => {
  const sample = daytrip('scratch', '', editorial)
  const plan = direct(sample.source, '', 'scratch', editorial)
  assert.deepEqual(review(sample.plan), [])
  assert.equal(sample.plan.styleBrief, editorial)
  assert.equal(sample.plan.accent, plan.accent)
  assert.deepEqual(sample.plan.scenes.map(s => s.seconds), plan.scenes.map(s => s.seconds))
  assert.deepEqual(sample.plan.scenes.map(s => s.headline), daytrip('launch').plan.scenes.map(s => s.headline))
})

test('the coding agent gets the original style directions and a supported base command', () => {
  const plan = direct(source, 'Use #198C5C', 'scratch', editorial)
  assert.equal(plan.accent, '#198C5C')
  const prompt = directorPrompt({ source, plan })
  assert.match(prompt, /npx product-demo init my-film --style launch/)
  assert.doesNotMatch(prompt, /--style scratch/)
  assert.ok(prompt.includes(editorial))
  assert.match(prompt, /camera easing/)
  assert.ok(!directorPrompt({ source, plan: { ...plan, style: 'launch' } }).includes(editorial))
})

function trace(film: Film, time: number) {
  const shifts: number[][] = []
  const shots: number[][] = []
  const labels: string[] = []
  const context = {
    canvas: { width: 1920, height: 1080 }, globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, scale() {}, fillRect() {},
    translate(x: number, y: number) { shifts.push([x, y]) },
    measureText(text: string) { return { width: text.length * 30 } },
    fillText(text: string) { labels.push(text) },
    drawImage(_image: unknown, ...bounds: number[]) { shots.push(bounds) },
  } as unknown as CanvasRenderingContext2D
  drawScratch(context, film, time, { naturalWidth: 800, naturalHeight: 1600 } as HTMLImageElement)
  return { shifts, shots, labels }
}

test('both sides of a cut move left and the whole portrait screenshot stays in frame', () => {
  const plan = direct(source, '', 'scratch', 'Dark, gold, slide left')
  const film = { source, plan }
  const cut = plan.scenes[0].seconds
  const outgoing = trace(film, cut - .2)
  const incoming = trace(film, cut + .2)
  assert.ok(outgoing.shifts.some(([x, y]) => x < 0 && y === 0))
  assert.ok(incoming.shifts.some(([x, y]) => x > 0 && y === 0))
  const frame = trace(film, cut + 1)
  const [x, y, w, h] = frame.shots[0]
  assert.equal(w / h, .5)
  assert.equal(x, -w / 2)
  assert.equal(y, -h / 2)
  assert.ok(h <= 1080 && w <= 1920)
  assert.ok(frame.labels.includes(plan.scenes[1].headline))
  assert.deepEqual(trace(film, cut + 1), frame)
  assert.equal(trace({ source, plan: { ...plan, styleBrief: 'Type only' } }, cut + 1).shots.length, 0)
})
