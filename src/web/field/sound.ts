import type { DoneSound } from '../../shared/types';

/**
 * Sound after "Done" (idea D): a short tone made in code (WebAudio, no sound files) and,
 * when the phone has a voice for the app's language, the result spoken aloud (Web Speech).
 * Everything runs on the phone: no server calls, no data.
 *
 * iPhone only plays sound after a tap, so `unlockSound()` is called from the "Done" tap itself;
 * the result sound plays a moment later when the server answers.
 */

type Ctx = AudioContext;
let ctx: Ctx | null = null;

function audio(): Ctx | null {
  if (ctx) return ctx;
  const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Call inside the tap on "Done": lets iPhone play sound and speak afterwards. */
export function unlockSound(mode: DoneSound) {
  if (mode === 'off') return;
  const c = audio();
  if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
  if (c) {
    // A silent blip inside the tap is what actually unlocks audio on older iPhones.
    const o = c.createOscillator();
    const g = c.createGain();
    g.gain.value = 0;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.01);
  }
  if (mode === 'voice' && 'speechSynthesis' in window) {
    try {
      // An empty utterance inside the tap unlocks speech on iPhone.
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.getVoices();
    } catch {
      /* no speech */
    }
  }
}

/** Two short tones. Success: high "ting-ting". Failure: low "toot-toot". Returns the length in seconds. */
function tones(kind: 'ok' | 'fail'): number {
  const c = audio();
  if (!c) return 0;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
  const notes = kind === 'ok'
    ? [{ f: 1318.5, at: 0, len: 0.14 }, { f: 1760, at: 0.17, len: 0.22 }]
    : [{ f: 311, at: 0, len: 0.22 }, { f: 311, at: 0.3, len: 0.3 }];
  const t0 = c.currentTime + 0.02;
  for (const n of notes) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = kind === 'ok' ? 'sine' : 'square';
    o.frequency.value = n.f;
    const peak = kind === 'ok' ? 0.35 : 0.18;
    g.gain.setValueAtTime(0.0001, t0 + n.at);
    g.gain.exponentialRampToValueAtTime(peak, t0 + n.at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.len);
    o.connect(g).connect(c.destination);
    o.start(t0 + n.at);
    o.stop(t0 + n.at + n.len + 0.02);
  }
  const last = notes[notes.length - 1];
  return last.at + last.len;
}

/** A phone voice for this language (e.g. th → th-TH), or null when the phone has none. */
export function voiceFor(lang: string, voices: Pick<SpeechSynthesisVoice, 'lang'>[]): Pick<SpeechSynthesisVoice, 'lang'> | null {
  const want = lang.toLowerCase().replace('_', '-');
  return (
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === `${want}-${want}`) ??
    voices.find((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === want.split('-')[0]) ??
    null
  );
}

function speak(text: string, lang: string, delayMs: number) {
  if (!('speechSynthesis' in window) || !text) return;
  const synth = window.speechSynthesis;
  const voice = voiceFor(lang, synth.getVoices());
  // No voice for this language on the phone: the tone alone is the signal.
  if (!voice) return;
  setTimeout(() => {
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice as SpeechSynthesisVoice;
      u.lang = voice.lang;
      u.rate = 1;
      synth.speak(u);
    } catch {
      /* ignore */
    }
  }, delayMs);
}

/** Play the result of "Done" with the profile's sound setting. */
export function playDoneSound(kind: 'ok' | 'fail', mode: DoneSound, text: string, lang: string) {
  if (mode === 'off') return;
  let len = 0;
  try {
    len = tones(kind);
  } catch {
    len = 0;
  }
  if (mode === 'voice') speak(text, lang, Math.round(len * 1000) + 120);
}

/** Short tones for the scan screen (idea I): [frequency Hz, seconds, wave][]. Best effort, never throws. */
export function beep(seq: [number, number, OscillatorType?][], volume = 0.15) {
  try {
    const c = audio();
    if (!c || !seq.length) return;
    if (c.state === 'suspended') void c.resume().catch(() => undefined);
    let t = c.currentTime + 0.01;
    for (const [f, d, type] of seq) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type ?? 'sine';
      o.frequency.value = f;
      g.gain.value = volume;
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + d);
      t += d + 0.04;
    }
  } catch {
    /* no sound */
  }
}

/** iPhone plays sound only after a tap: call from any tap before scanning starts. */
export function unlockBeep() {
  try {
    const c = audio();
    if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
  } catch {
    /* ignore */
  }
}
