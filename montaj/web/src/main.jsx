import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createHashRouter, createMemoryRouter, RouterProvider, Navigate, useParams } from 'react-router'
import { I18nProvider } from './i18n/index.jsx'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './styles/app.css'
import Landing from './pages/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import DesignPage from './pages/DesignPage.jsx'
import ComingSoon, { NotFound } from './pages/ComingSoon.jsx'
import { Offer, Privacy } from './pages/Legal.jsx'
import AppLayout from './layout/AppLayout.jsx'
import NewMontage from './pages/app/NewMontage.jsx'
import PickStyle from './pages/app/PickStyle.jsx'
import Upload from './pages/app/Upload.jsx'
import Montage from './pages/app/Montage.jsx'
import History from './pages/app/History.jsx'
import Balance from './pages/app/Balance.jsx'
import Profile from './pages/app/Profile.jsx'
import Smm from './pages/app/Smm.jsx'

// Telegram Mini App: follow its colour scheme.
const tg = window.Telegram?.WebApp
if (tg?.colorScheme) document.documentElement.dataset.theme = tg.colorScheme

// VITE_ROUTER=hash|memory: static demo hosting with no server-side rewrites (memory: sandboxed previews)
const makeRouter = { hash: createHashRouter, memory: createMemoryRouter }[import.meta.env.VITE_ROUTER] ?? createBrowserRouter
const router = makeRouter([
  { path: '/', element: <Landing /> },                                  // S01
  { path: '/kirish', element: <SignIn /> },                             // S02
  ...(import.meta.env.DEV ? [{ path: '/design', element: <DesignPage /> }] : []),
  { path: '/oferta', element: <Offer /> },
  { path: '/maxfiylik', element: <Privacy /> },
  {
    path: '/app', element: <AppLayout />, children: [
      { index: true, element: <NewMontage /> },                         // S03
      { path: 'yangi/:type', element: <PickStyle /> },                  // S04
      { path: 'yangi/:type/:style', element: <Upload /> },              // S05
      { path: 'montaj/:id', element: <Montage /> },                     // S06, S07, S08
      { path: 'studio/:id', element: <StudioRedirect /> }, // S09: the re-edit flow on S08 covers text, captions and music
      { path: 'subtitr', element: <ComingSoon title="Subtitr muharriri" /> },   // S10
      { path: 'editor', element: <ComingSoon title="Editor" /> },               // S11
      { path: 'podkast', element: <Navigate to="/app/yangi/podcast" replace /> },  // S12: the podcast type
      { path: 'matndan', element: <ComingSoon title="Matndan video" /> },       // S13
      { path: 'chat', element: <ComingSoon title="AI yordamchi" /> },           // S14
      { path: 'balans', element: <Balance /> },                         // S15
      { path: 'tarix', element: <History /> },                          // S16
      { path: 'taklif', element: <ComingSoon title="Do'stni taklif qilish" text="Taklif dasturi to'lovlar ulangandan keyin ochiladi." /> }, // S17
      { path: 'profil', element: <Profile /> },
      { path: 'smm', element: <Smm /> },                               // SMM: Instagram queue and cycles                         // S18
    ],
  },
  { path: '*', element: <NotFound /> },
])

function StudioRedirect() {
  const { id } = useParams()
  return <Navigate to={`/app/montaj/${id}`} replace />
}

const qc = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <RouterProvider router={router} />
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>
)
