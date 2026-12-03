import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/app.css'
import DesignPage from './pages/DesignPage.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DesignPage />
  </StrictMode>
)
