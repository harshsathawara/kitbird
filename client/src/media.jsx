import { useEffect, useState } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import coreURL from '@ffmpeg/core?url';            // the engine is bundled with your site, so it also works offline after the first load
import wasmURL from '@ffmpeg/core/wasm?url';
import { Progress } from './ui.jsx';
import { download, errText, kb, toast } from './util.js';
import { MAX_BYTES, MIME } from './mediaLogic.js';

let ff = null, loading = null, onProg = null, tail = [];
async function engine() {
  if (ff) return ff;
  loading ||= (async () => {
    const f = new FFmpeg();
    f.on('progress', ({ progress }) => onProg?.(Math.min(1, Math.max(0, progress))));
    f.on('log', ({ message }) => { tail.push(message); if (tail.length > 8) tail.shift(); });
    await f.load({ coreURL, wasmURL }); ff = f; return f;
  })().finally(() => { loading = null; });
  return loading;
}
export const cancelMedia = () => { ff?.terminate(); ff = null; };

/* Run ffmpeg on one file. `args(inName, outName)` builds the command. Resolves to a Blob. */
export async function runMedia(file, args, ext, onProgress) {
  if (file.size > MAX_BYTES) throw new Error('This file is too large for in-browser processing (limit about 800 MB).');
  onProg = onProgress; tail = [];
  const f = await engine(), inn = 'input' + ((file.name.match(/\.[a-z0-9]{1,5}$/i) || [''])[0].toLowerCase()), out = 'out.' + ext;
  try {
    await f.writeFile(inn, await fetchFile(file));
    if ((await f.exec(args(inn, out))) !== 0) throw new Error('This file could not be processed. ' + (tail.filter(Boolean).pop() || ''));
    return new Blob([await f.readFile(out)], { type: MIME[ext] || 'application/octet-stream' });
  } finally { onProg = null; try { await f.deleteFile(inn); await f.deleteFile(out); } catch { /* already gone */ } }
}

/* [state, run, stop, clear]. run(fn) calls fn(onProgress) and expects { blob, name, extra }. */
export function useJob() {
  const [st, setSt] = useState({ busy: false, pct: -1, note: '', out: null });
  useEffect(() => () => { if (st.out) URL.revokeObjectURL(st.out.url); }, [st.out]);
  const run = async fn => {
    setSt({ busy: true, pct: -1, note: 'Loading the converter (first time only, about 30 MB)…', out: null });
    try {
      const r = await fn(p => setSt(s => ({ ...s, pct: p, note: 'Working… keep this tab open' })));
      setSt({ busy: false, pct: 1, note: '', out: { ...r, url: URL.createObjectURL(r.blob) } });
    } catch (e) { setSt({ busy: false, pct: -1, note: '', out: null }); toast(/terminate/i.test(errText(e)) ? 'Cancelled' : '⚠ ' + errText(e)); }
  };
  return [st, run, cancelMedia, () => setSt({ busy: false, pct: -1, note: '', out: null })];
}

/* Object URL and duration (seconds, 0 if unknown) of the picked file. */
export function useMediaInfo(file) {
  const [info, set] = useState({ url: '', dur: 0 });
  useEffect(() => {
    if (!file) { set({ url: '', dur: 0 }); return; }
    const url = URL.createObjectURL(file), v = document.createElement(file.type.startsWith('audio') ? 'audio' : 'video');
    v.preload = 'metadata'; v.onloadedmetadata = () => set({ url, dur: Number.isFinite(v.duration) ? v.duration : 0 }); v.onerror = () => set({ url, dur: 0 }); v.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return info;
}

export const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
export const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;
export const baseName = f => f.name.replace(/\.[^.]+$/, '') || 'file';

export const Go = ({ ok, st, go, stop, label }) => <>
  {st.busy ? <button className="ghost" onClick={stop}>Cancel</button> : <button disabled={!ok} onClick={go}>{label}</button>}
  {st.busy && <Progress pct={st.pct} text={st.note} />}</>;

export const Result = ({ out }) => out && <div className="result done">
  {out.blob.type.startsWith('video') ? <video src={out.url} controls style={{ maxWidth: '100%', maxHeight: 360 }} /> : out.blob.type.startsWith('image') ? <img src={out.url} alt="Result" style={{ maxWidth: '100%', maxHeight: 360 }} /> : <audio src={out.url} controls />}
  <p><b>{kb(out.blob.size)}</b>{out.extra}</p><button onClick={() => download(out.blob, out.name)}>Download</button></div>;
