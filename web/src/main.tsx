import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './base.css'
import Landing from './Landing'
const Studio = lazy(() => import('./Studio'))
const Examples = lazy(() => import('./Examples'))
const examples = location.pathname.startsWith('/examples')
if (examples) document.title = 'Examples · Product Demo'
const studio = location.pathname.startsWith('/studio')
if (studio) document.title = 'Studio · Product Demo'
createRoot(document.getElementById('root')!).render(
  <Suspense
    fallback={
      <p className="splash" role="status">
        {examples ? 'Loading films…' : 'Opening studio…'}
      </p>
    }
  >
    {studio ? <Studio /> : examples ? <Examples /> : <Landing />}
  </Suspense>,
)
