export type Source = {
  fullName: string
  description: string
  language: string
  topics: string[]
  stars: number
  readme: string
  files: string[]
  revision: string
  screenshot?: string
  ui?: { title?: string; description?: string; actions: string[] }
}

export type Style = 'launch' | 'pro-max' | 'signal' | 'pixel-ember' | 'scratch'
export type Scene = {
  kind: 'hook' | 'product' | 'detail' | 'result' | 'end'
  headline: string
  caption: string
  seconds: number
}
export type Plan = {
  title: string
  style: Style
  styleBrief?: string
  presetAccent?: string
  accent: string
  scenes: Scene[]
}
// Interleaved stereo, 16-bit samples at 48 kHz. Keep the clipped audio with its owning draft.
export type LocalTrack = { name: string; pcm: Blob; volume: number }
export type Film = {
  plan: Plan
  source: Source
  image?: string
  music?: LocalTrack
  voiceover?: LocalTrack
}
