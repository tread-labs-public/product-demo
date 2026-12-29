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

export type Style = 'launch' | 'pro-max' | 'signal' | 'pixel-ember'
export type Scene = {
  kind: 'hook' | 'product' | 'detail' | 'result' | 'end'
  headline: string
  caption: string
  seconds: number
}
export type Plan = {
  title: string
  style: Style
  accent: string
  scenes: Scene[]
}
export type Film = { plan: Plan; source: Source; image?: string }
