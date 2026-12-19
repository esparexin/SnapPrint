const MUTE_STORAGE_KEY = 'snapprint_portal_sound_muted';
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundAlertsMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundAlertsMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function unlockSoundAlerts(): void {
  getAudioContext();
}

function playTone(freqHz: number, durationMs: number, delayMs = 0): void {
  if (isSoundAlertsMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delayMs / 1000;
    const stop = start + durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqHz, start);
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, stop);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(stop);
  } catch {
    // Ignore blocked autoplay contexts until user interacts
  }
}

export function playNewOrderBeep(): void {
  playTone(880, 110, 0);
  playTone(1175, 150, 140);
}

export function playPrintExecutedBeep(): void {
  playTone(660, 170, 0);
}

export function playAlertWarningBeep(): void {
  playTone(440, 140, 0);
  playTone(349, 200, 170);
}
