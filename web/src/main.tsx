import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './base.css'
import Landing from './Landing'
const Studio = lazy(() => import('./Studio'))
const studio = location.pathname.startsWith('/studio')
if (studio) document.title = 'Studio · Product Demo'
createRoot(document.getElementById('root')!).render(
  <Suspense
    fallback={
      <p className="splash" role="status">
        Opening studio…
      </p>
    }
  >
    {studio ? <Studio /> : <Landing />}
  </Suspense>,
)
