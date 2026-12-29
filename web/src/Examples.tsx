import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, Link2, Play, Search } from 'lucide-react'
import { examples, filmAsset, releaseOnClose, Header, Modal } from './common'
import './examples.css'

type Entry = {
  slug: string
  key: string
  title: string
  project: string
  style: string
  duration: string
  captions: boolean
}

function asset(film: Entry, extension: 'jpg' | 'mp4' | 'en.vtt') {
  return film.key.startsWith('film-')
    ? '/showcase/' + film.key + '.' + extension + '?v=1'
    : filmAsset(film.key, extension)
}

function currentFilm() {
  return new URL(location.href).searchParams.get('film')
}

function Screening({ film, close }: { film: Entry; close: () => void }) {
  const [copied, setCopied] = useState('')
  const style = examples.find(e => e.name === film.style)
  async function share() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied('Copied')
    } catch {
      setCopied('Copy the address bar')
    }
  }
  return (
    <Modal label={film.project + ' · ' + film.title} close={close}>
      <video ref={releaseOnClose} controls playsInline autoPlay src={asset(film, 'mp4')} poster={asset(film, 'jpg')}>
        {film.captions && <track kind="captions" src={asset(film, 'en.vtt')} srcLang="en" label="English" />}
      </video>
      <div className="film-footer screening">
        <button onClick={share}>
          {copied === 'Copied' ? <Check size={15}/> : <Link2 size={15}/>}
          <span aria-live="polite">{copied || 'Copy link'}</span>
        </button>
        <a href={asset(film, 'mp4')} target="_blank" rel="noreferrer" aria-label="Open MP4 in a new tab">
          MP4 <ArrowUpRight size={15} />
        </a>
        <a className="pd-btn primary" href={style ? '/studio?style=' + style.key : '/studio'}>
          {style ? 'Use this style' : 'Make a video'} <ArrowRight size={15} />
        </a>
      </div>
    </Modal>
  )
}

export default function Examples() {
  const [library, setLibrary] = useState<Entry[]>([])
  const [failed, setFailed] = useState(false)
  const [slug, setSlug] = useState(currentFilm)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  useEffect(() => {
    const sync = () => setSlug(currentFilm())
    window.addEventListener('popstate', sync)
    fetch('/showcase/gallery.json?v=1')
      .then(response => {
        if (!response.ok) throw Error()
        return response.json()
      })
      .then(setLibrary)
      .catch(() => setFailed(true))
    return () => window.removeEventListener('popstate', sync)
  }, [])

  function open(film: Entry) {
    history.pushState({ screening: true }, '', '?film=' + film.slug)
    setSlug(film.slug)
  }
  function close() {
    if (history.state?.screening) history.back()
    else {
      history.replaceState(null, '', location.pathname)
      setSlug(null)
    }
  }
  const selected = library.find(f => f.slug === slug)
  const styles = ['All', ...new Set(library.map(f => f.style))]
  const search = query.trim().toLowerCase().split(/\s+/)
  const results = library.filter(f => {
    const words = [f.title, f.project, f.style].join(' ').toLowerCase()
    return (filter === 'All' || filter === f.style) && search.every(q => words.includes(q))
  })
  return <>
    <Header />
    <main className="gallery shell">
      <div className="gallery-heading">
        <h1>Made with Product Demo<span>.</span></h1>
        <label><Search size={17} />
          <input type="search" aria-label="Search films" placeholder="Search films" value={query}
            onChange={e => setQuery(e.target.value)} />
        </label>
      </div>
      <div className="gallery-filters" role="group" aria-label="Film style">
        {styles.map(style => (
          <button key={style} aria-pressed={style === filter} onClick={() => setFilter(style)}>{style}</button>
        ))}
        <span role="status">{results.length} {results.length === 1 ? 'film' : 'films'}</span>
      </div>
      {failed ? <p role="alert">Couldn’t load the films. <a href="/examples">Try again</a></p>
        : !library.length ? <p role="status">Loading films…</p>
        : !results.length ? <p>No matching films. <button onClick={() => {setQuery(''); setFilter('All')}}>Clear filters</button></p>
        : <ul className="gallery-grid">
          {results.map(f => (
            <li key={f.slug}>
              <button onClick={() => open(f)} aria-label={'Play ' + f.project + ' · ' + f.title}>
                <div className="gallery-frame">
                  <img loading="lazy" width="1280" height="720" src={asset(f, 'jpg')} alt="" />
                  <span><Play size={14} fill="currentColor" /></span>
                  <time>{f.duration}</time>
                </div>
                <h2>{f.title}</h2>
                <p>{f.project} <span>·</span> {f.style}</p>
              </button>
            </li>
          ))}
        </ul>}
      {selected && <Screening key={selected.slug} film={selected} close={close} />}
    </main>
  </>
}
