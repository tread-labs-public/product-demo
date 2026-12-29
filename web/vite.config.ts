import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

type Film = { key: string; title: string; project: string; duration: string; style: string }
const release = JSON.parse(readFileSync('server/films.json', 'utf8')).commit.slice(0, 12)
const catalog: Film[] = JSON.parse(readFileSync('public/showcase/gallery.json', 'utf8'))
const featured = ['launch', 'film-01', 'film-24', 'film-26'].map(key => {
  const film = catalog.find(f => f.key === key)
  if (!film) throw Error('Missing featured film ' + key)
  return { key, title: film.project + ' · ' + film.title, duration: film.duration, style: film.style }
})

export default defineConfig({
  plugins: [react()],
  define: {
    __FEATURED_FILMS__: JSON.stringify(featured),
    __MEDIA_RELEASE__: JSON.stringify(release),
  },
  build: { target: 'es2022' },
})
