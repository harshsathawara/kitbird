import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { toast, errText } from './util.js';
import './styles.css';

/* Safety net: any error that a tool forgets to catch becomes a friendly message instead of a silent failure. */
let last = 0;
const tell = (e) => { const m = errText(e); if (/ResizeObserver|Script error|AbortError/.test(m) || Date.now() - last < 800) return; last = Date.now(); toast('⚠ ' + m.slice(0, 140)); };
addEventListener('unhandledrejection', e => { console.error(e.reason); tell(e.reason); });
addEventListener('error', e => { console.error(e.error || e.message); tell(e.error || e.message); });

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
