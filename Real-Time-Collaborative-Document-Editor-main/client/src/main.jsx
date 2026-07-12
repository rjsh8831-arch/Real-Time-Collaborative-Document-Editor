import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'

// Note: StrictMode is intentionally omitted here. It double-invokes effects
// in development, which would open two Socket.IO connections per editor
// mount and make the real-time sync behavior confusing to debug.
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
