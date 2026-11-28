import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ADS } from './site.js';

/* ---- Consent ---- */
const KEY = 'kb_consent';   // 'all' = personalised ads allowed, 'basic' = non-personalised only
export const getConsent = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const openConsent = () => window.dispatchEvent(new Event('consent-open'));

/* ---- AdSense loader (runs once; does nothing when no client id is configured) ---- */
let loaded = false;
export function loadAds() {
  if (!ADS.client || loaded || typeof document === 'undefined') return;
  loaded = true;
  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.requestNonPersonalizedAds = getConsent() === 'all' ? 0 : 1;
  const s = document.createElement('script');
  s.async = true; s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADS.client)}`;
  document.head.appendChild(s);
}

/* Small bar at the bottom. Ads load straight away as non-personalised and switch to personalised only if the visitor accepts.
   Only shown when ads are configured. If you get visitors from the EEA, UK or Switzerland, also turn on Google's consent
   message in AdSense (Privacy & messaging), which is required there. */
export function ConsentBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    loadAds();
    if (!ADS.client) return;
    if (!getConsent()) setShow(true);
    const h = () => setShow(true);
    addEventListener('consent-open', h);
    return () => removeEventListener('consent-open', h);
  }, []);
  if (!ADS.client || !show) return null;
  const pick = (v) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } if (window.adsbygoogle) window.adsbygoogle.requestNonPersonalizedAds = v === 'all' ? 0 : 1; setShow(false); };
  return (
    <div className="consent" role="dialog" aria-label="Cookie choices">
      <p>We show ads to keep these tools free. Allow personalised ads, or choose basic ads that do not use your browsing history. Your files are never uploaded either way. <Link to="/privacy">Privacy policy</Link></p>
      <div><button onClick={() => pick('all')}>Allow personalised ads</button><button className="ghost" onClick={() => pick('basic')}>Basic ads only</button></div>
    </div>
  );
}

/* One ad unit. Reserve its height up front so the page does not jump when the ad loads.
   Keep ads away from upload and download buttons: accidental clicks can get an AdSense account banned. */
export function AdSlot({ slot = 'inline', className = '' }) {
  const id = ADS.slots[slot], ref = useRef(null);
  useEffect(() => {
    if (!ADS.client || !id || !ref.current || ref.current.dataset.adsbygoogleStatus) return;
    loadAds();
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked or already filled */ }
  }, [id]);
  if (!ADS.client) return import.meta.env.DEV ? <div className={'adbox dev ' + className}>Ad slot “{slot}” (set VITE_ADSENSE_CLIENT to show real ads)</div> : null;
  if (!id) return null;   // only the client id is set: Auto ads decide where ads go
  return (
    <div className={'adbox ' + className} aria-label="Advertisement">
      <small>Advertisement</small>
      <ins ref={ref} className="adsbygoogle" style={{ display: 'block' }} data-ad-client={ADS.client} data-ad-slot={id} data-ad-format="auto" data-full-width-responsive="true" />
    </div>
  );
}
