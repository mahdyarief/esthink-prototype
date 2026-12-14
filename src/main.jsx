import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
// Basecoat 1.3.0 (Vega) + Tailwind v4 — CSS-only, scoped imports only.
// No Basecoat global JS: React owns all interaction state and drives
// data-*/aria-* attributes. Tooltip ([data-tooltip]) is CSS-only in 1.3.0.
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
