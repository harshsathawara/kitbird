/* ffmpeg argument builders and time helpers for the Audio & Video tools. Pure functions: no React, no DOM. */
export const MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac' };
export const MAX_BYTES = 800e6;                                   // the in-browser engine runs out of memory far beyond this

/* "1:23.5", "83" or 83 -> seconds. NaN when invalid. */
export const parseTime = s => { if (typeof s === 'number') return s; const p = String(s).trim().split(':').map(Number); return !p[0] && p[0] !== 0 || p.some(n => !Number.isFinite(n) || n < 0) ? NaN : p.reduce((a, n) => a * 60 + n, 0); };
export const fmtTime = t => { t = Math.max(0, t); const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };

export const CRF = { small: 33, balanced: 28, high: 23 };
export const compressArgs = (i, o, { quality = 'balanced', height = 0 } = {}) => ['-i', i, ...(height ? ['-vf', `scale=-2:min(${height}\\,ih)`] : []),
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(CRF[quality]), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', o];

export const gifArgs = (i, o, { start = 0, dur = 5, fps = 12, width = 480 } = {}) => ['-ss', String(start), '-t', String(dur), '-i', i,
  '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`, '-loop', '0', o];

/* fast = copy streams (instant, but cuts land on the nearest keyframe); precise = re-encode (frame-accurate, slower) */
export const trimArgs = (i, o, { start = 0, dur = 1, precise = false } = {}) => ['-ss', String(start), '-i', i, '-t', String(dur),
  ...(precise ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac'] : ['-c', 'copy', '-avoid_negative_ts', 'make_zero']), o];

export const AUDIO = { mp3: 'libmp3lame', wav: 'pcm_s16le', m4a: 'aac', ogg: 'libvorbis', flac: 'flac' };
export const audioArgs = (i, o, { fmt = 'mp3', kbps = 192, start = 0, dur = 0 } = {}) => [...(start ? ['-ss', String(start)] : []), '-i', i, ...(dur ? ['-t', String(dur)] : []),
  '-vn', '-c:a', AUDIO[fmt], ...(fmt === 'wav' || fmt === 'flac' ? [] : ['-b:a', kbps + 'k']), o];
