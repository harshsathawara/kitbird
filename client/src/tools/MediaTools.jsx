import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../ui.jsx';
import { kb, toast, track } from '../util.js';
import { audioArgs, compressArgs, fmtTime, gifArgs, parseTime, trimArgs } from '../mediaLogic.js';
import { Go, Pills, Result, Sec, baseName, runMedia, useJob, useMediaInfo } from '../media.jsx';

const NOTE = <p className="muted crp-hint">Runs on your device with ffmpeg, so your file is never uploaded. Long or large videos take a while, and a phone may be slow.</p>;
const Time = ({ l, v, s, ph }) => <label>{l}<input value={v} placeholder={ph} onChange={e => s(e.target.value)} style={{ maxWidth: 120 }} /></label>;
const range = (a, b, dur) => { const s = a.trim() ? parseTime(a) : 0, e = b.trim() ? parseTime(b) : dur; return Number.isFinite(s) && Number.isFinite(e) && e > s ? { s, e, d: e - s } : null; };

export function VideoCompressor() {
  const [file, setFile] = useState(null), [q, setQ] = useState('balanced'), [h, setH] = useState(0), [st, run, stop, clear] = useJob();
  const go = () => run(async p => ({ blob: await runMedia(file, (i, o) => compressArgs(i, o, { quality: q, height: h }), 'mp4', p), name: baseName(file) + '-compressed.mp4', extra: ` · was ${kb(file.size)}` })).then(() => track('video-compressor'));
  return (<div className="panel">
    <DropZone accept="video/*" onFiles={f => { setFile(f); clear(); }} label="Drop a video to make it smaller" hint="MP4, MOV, WebM and more" />
    {file && <div className="crp-side" style={{ maxWidth: 640 }}>
      <Sec t="Quality"><Pills value={q} onChange={setQ} options={[['small', 'Smallest file'], ['balanced', 'Balanced'], ['high', 'Best quality']]} /></Sec>
      <Sec t="Largest size"><Pills value={h} onChange={setH} options={[[0, 'Keep original'], [1080, '1080p'], [720, '720p'], [480, '480p']]} /></Sec></div>}
    <Go ok={!!file} st={st} go={go} stop={stop} label="Compress video" /><Result out={st.out} />{NOTE}
  </div>);
}

export function VideoToGif() {
  const [file, setFile] = useState(null), [start, setStart] = useState('0:00'), [len, setLen] = useState(4), [fps, setFps] = useState(12), [w, setW] = useState(480), [st, run, stop, clear] = useJob();
  const { dur } = useMediaInfo(file), s = parseTime(start), ok = !!file && Number.isFinite(s) && (!dur || s < dur);
  const go = () => run(async p => ({ blob: await runMedia(file, (i, o) => gifArgs(i, o, { start: s, dur: dur ? Math.min(len, dur - s) : len, fps, width: w }), 'gif', p), name: baseName(file) + '.gif' })).then(() => track('video-to-gif'));
  return (<div className="panel">
    <DropZone accept="video/*" onFiles={f => { setFile(f); clear(); }} label="Drop a video to turn into a GIF" hint="Short clips work best" />
    {file && <div className="crp-side" style={{ maxWidth: 640 }}>
      <Sec t="Clip"><Time l="Start at (m:ss)" v={start} s={setStart} /><label>Length {len} s<input type="range" min="1" max="15" value={len} onChange={e => setLen(+e.target.value)} /></label>{dur > 0 && <small>Video is {fmtTime(dur)} long</small>}</Sec>
      <Sec t="Smoothness"><Pills value={fps} onChange={setFps} options={[[8, '8 fps'], [12, '12 fps'], [15, '15 fps']]} /></Sec>
      <Sec t="Width"><Pills value={w} onChange={setW} options={[[320, '320 px'], [480, '480 px'], [640, '640 px']]} /></Sec></div>}
    {file && !ok && <p className="err" role="alert">Enter a start time inside the video, like 0:05.</p>}
    <Go ok={ok} st={st} go={go} stop={stop} label="Make GIF" /><Result out={st.out} />{NOTE}
  </div>);
}

export function TrimVideo() {
  const [file, setFile] = useState(null), [a, setA] = useState('0:00'), [b, setB] = useState(''), [precise, setPrecise] = useState(false), [st, run, stop, clear] = useJob();
  const { url, dur } = useMediaInfo(file), v = useRef(), r = range(a, b, dur || 1e9);
  useEffect(() => { setA('0:00'); setB(dur ? fmtTime(dur) : ''); }, [dur]);
  const ext = file ? (file.name.match(/\.([a-z0-9]{1,4})$/i) || [, 'mp4'])[1].toLowerCase() : 'mp4', outExt = precise || !['mp4', 'webm', 'mov'].includes(ext) ? 'mp4' : ext;
  const go = () => run(async p => ({ blob: await runMedia(file, (i, o) => trimArgs(i, o, { start: r.s, dur: r.d, precise: precise || outExt !== ext }), outExt, p), name: `${baseName(file)}-trimmed.${outExt}`, extra: ` · ${fmtTime(r.d)} long` })).then(() => track('trim-video'));
  const now = set => () => { if (v.current) set(fmtTime(v.current.currentTime)); };
  return (<div className="panel">
    <DropZone accept="video/*" onFiles={f => { setFile(f); clear(); }} label="Drop a video to cut" hint="Play it, then mark where to start and end" />
    {url && <video ref={v} src={url} controls style={{ maxWidth: '100%', maxHeight: 360 }} />}
    {file && <div className="crp-side" style={{ maxWidth: 640 }}>
      <Sec t="Keep this part"><div className="row"><Time l="Start" v={a} s={setA} /><button type="button" className="mini" onClick={now(setA)}>Use current time</button></div>
        <div className="row"><Time l="End" v={b} s={setB} /><button type="button" className="mini" onClick={now(setB)}>Use current time</button></div></Sec>
      <Sec t="Cutting method"><Pills value={precise} onChange={setPrecise} options={[[false, 'Fast (no quality loss)'], [true, 'Precise (re-encodes)']]} /></Sec></div>}
    {file && !r && <p className="err" role="alert">The end must be later than the start.</p>}
    <Go ok={!!r} st={st} go={go} stop={stop} label="Trim video" /><Result out={st.out} />{NOTE}
    <p className="muted crp-hint">Fast mode copies the video as is, so the cut can land a moment early at the nearest keyframe. Use Precise for an exact cut.</p>
  </div>);
}

function AudioTool({ video }) {
  const [file, setFile] = useState(null), [fmt, setFmt] = useState('mp3'), [kbps, setKbps] = useState(192), [a, setA] = useState(''), [b, setB] = useState(''), [st, run, stop, clear] = useJob();
  const { dur } = useMediaInfo(file), r = range(a, b, dur || 1e9), trimmed = !!(a.trim() || b.trim()), f = video ? 'mp3' : fmt;
  const go = () => run(async p => ({ blob: await runMedia(file, (i, o) => audioArgs(i, o, { fmt: f, kbps, start: trimmed ? r.s : 0, dur: trimmed && b.trim() ? r.d : 0 }), f, p), name: `${baseName(file)}.${f}` })).then(() => track(video ? 'extract-mp3' : 'audio-converter'));
  return (<div className="panel">
    <DropZone accept={video ? 'video/*' : 'audio/*,video/*'} onFiles={x => { setFile(x); clear(); }} label={video ? 'Drop a video to get its sound as MP3' : 'Drop an audio file to convert or trim'} hint={video ? 'MP4, MOV, WebM and more' : 'MP3, WAV, M4A, OGG, FLAC and more'} />
    {file && <div className="crp-side" style={{ maxWidth: 640 }}>
      {!video && <Sec t="Convert to"><Pills value={fmt} onChange={setFmt} options={[['mp3', 'MP3'], ['m4a', 'M4A'], ['ogg', 'OGG'], ['wav', 'WAV'], ['flac', 'FLAC']]} /></Sec>}
      {f !== 'wav' && f !== 'flac' && <Sec t="Quality"><Pills value={kbps} onChange={setKbps} options={[[128, '128 kbps'], [192, '192 kbps'], [320, '320 kbps']]} /></Sec>}
      <Sec t="Trim (optional)"><div className="row"><Time l="Start" v={a} s={setA} ph="0:00" /><Time l="End" v={b} s={setB} ph={dur ? fmtTime(dur) : 'end'} /></div></Sec></div>}
    {file && trimmed && !r && <p className="err" role="alert">Check the times: the end must be later than the start.</p>}
    <Go ok={!!file && (!trimmed || !!r)} st={st} go={go} stop={stop} label={video ? 'Extract MP3' : 'Convert'} /><Result out={st.out} />{NOTE}
  </div>);
}
export const ExtractMp3 = () => <AudioTool video />;
export const AudioConverter = () => <AudioTool />;

export function VoiceRecorder() {
  const [rec, setRec] = useState(false), [secs, setSecs] = useState(0), [clip, setClip] = useState(null), [st, run, stop, clear] = useJob();
  const mr = useRef(), chunks = useRef([]), timer = useRef();
  useEffect(() => () => { clearInterval(timer.current); mr.current?.stream.getTracks().forEach(t => t.stop()); }, []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), m = new MediaRecorder(stream); chunks.current = []; clear();
      m.ondataavailable = e => e.data.size && chunks.current.push(e.data);
      m.onstop = () => { stream.getTracks().forEach(t => t.stop()); const blob = new Blob(chunks.current, { type: m.mimeType }), ext = /mp4/.test(m.mimeType) ? 'm4a' : /ogg/.test(m.mimeType) ? 'ogg' : 'webm'; setClip({ blob, ext, url: URL.createObjectURL(blob) }); };
      m.start(); mr.current = m; setClip(null); setRec(true); setSecs(0); timer.current = setInterval(() => setSecs(s => s + 1), 1000); track('voice-recorder');
    } catch { toast('⚠ Microphone access was blocked. Allow it in your browser settings and try again.'); }
  }
  const end = () => { clearInterval(timer.current); mr.current?.stop(); setRec(false); };
  const conv = f => run(async p => ({ blob: await runMedia(new File([clip.blob], 'recording.' + clip.ext), (i, o) => audioArgs(i, o, { fmt: f }), f, p), name: `recording.${f}` }));
  return (<div className="panel">
    <div className="row">{rec ? <button onClick={end}>■ Stop ({fmtTime(secs).replace(/\.\d$/, '')})</button> : <button onClick={start}>● {clip ? 'Record again' : 'Start recording'}</button>}</div>
    {rec && <p role="status" aria-live="polite">Recording… {secs}s</p>}
    {clip && !rec && <div className="result done"><audio src={clip.url} controls /><p><b>{kb(clip.blob.size)}</b> · {clip.ext.toUpperCase()}</p>
      <div className="row"><button onClick={() => { const u = document.createElement('a'); u.href = clip.url; u.download = 'recording.' + clip.ext; u.click(); }}>Download</button>
        <button className="ghost" disabled={st.busy} onClick={() => conv('mp3')}>Convert to MP3</button><button className="ghost" disabled={st.busy} onClick={() => conv('wav')}>Convert to WAV</button></div></div>}
    {st.busy && <Go ok st={st} go={() => {}} stop={stop} label="" />}<Result out={st.out} />
    <p className="muted crp-hint">Recorded on your device and never uploaded. Your browser will ask for microphone permission.</p>
  </div>);
}
