import { useState } from 'react'
import { ArrowRight, ArrowUpRight, Play } from 'lucide-react'
import { Github, Header, Install, Modal, looks, repository } from './common'
import './landing.css'

type Selection = { key: string; title: string }
const tutorial = { key: 'tutorial', title: 'Make your first film' }
const trailer = { key: 'trailer', title: 'Product Demo' }

export default function Landing() {
  const [film, select] = useState<Selection | null>(null)
  return (
    <>
      <Header />
      <main className="landing shell">
        <section className="hero">
          <div className="pitch">
            <h1>
              Your code.
              <br />
              <span>In motion.</span>
            </h1>
            <p>
              Turn a GitHub repo into a launch film. Edit the story in your browser or capture your app
              locally with npm.
            </p>
            <Install />
            <div className="actions">
              <a className="pd-btn primary" href="/studio">
                <Github /> Open studio
              </a>
              <button className="pd-btn" onClick={() => select(tutorial)}>
                <Play size={15} fill="currentColor" /> Watch tutorial
              </button>
            </div>
          </div>
          <button className="hero-art" onClick={() => select(trailer)} aria-label="Play Product Demo film">
            <span className="warmth" />
            <img src="/play.webp" alt="" fetchPriority="high" />
            <span className="watch">
              <Play size={11} fill="currentColor" /> Play demo
            </span>
          </button>
        </section>
        <section className="examples" id="examples" aria-label="Film examples">
          <div className="section-heading">
            <h2>Made with Product Demo</h2>
            <span>4 styles</span>
          </div>
          <div className="reel">
            {looks.map((look) => (
              <button key={look.key} onClick={() => select(look)}>
                <div className="poster">
                  <img src={'/films/' + look.key + '.jpg'} loading="lazy" width="1280" height="720" alt="" />
                  <span>
                    <Play size={13} fill="currentColor" />
                  </span>
                  <time>{look.length}</time>
                </div>
                <strong>
                  {look.name}
                  <ArrowUpRight size={15} />
                </strong>
              </button>
            ))}
          </div>
        </section>
        <footer>
          <a href={repository} target="_blank" rel="noreferrer">
            <Github size={16} /> View source
          </a>
          <a href={import.meta.env.DEV ? repository + '/blob/main/THIRD_PARTY.md' : '/licenses.txt'}>
            Licenses
          </a>
          <a href={repository + '#quick-start'}>
            Documentation <ArrowUpRight size={14} />
          </a>
        </footer>
      </main>
      {film && (
        <Modal label={film.title} close={() => select(null)}>
          <video controls playsInline autoPlay key={film.key} src={'/films/' + film.key + '.mp4'}>
            {film === trailer && (
              <track kind="captions" src="/films/trailer.en.vtt" srcLang="en" label="English" />
            )}
          </video>
          <div className="film-footer">
            {film === tutorial ? (
              <a href={repository + '#quick-start'} target="_blank" rel="noreferrer">
                Read the quick start <ArrowUpRight size={15} />
              </a>
            ) : (
              <button onClick={() => select(tutorial)}>Watch tutorial</button>
            )}
            <a
              className="pd-btn primary"
              href={'/studio' + (looks.some((l) => l.key === film.key) ? '?style=' + film.key : '')}
            >
              {looks.some((l) => l.key === film.key) ? 'Use this style' : 'Open studio'}{' '}
              <ArrowRight size={15} />
            </a>
          </div>
        </Modal>
      )}
    </>
  )
}
