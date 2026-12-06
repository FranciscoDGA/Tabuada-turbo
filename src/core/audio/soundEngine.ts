let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const AudioCtor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) {
    return null;
  }
  try {
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioCtor();
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function playTone(
  frequency: number,
  durationSec: number,
  startOffsetSec: number,
  type: OscillatorType,
  gainPeak: number,
): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  try {
    const startTime = ctx.currentTime + startOffsetSec;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + durationSec + 0.02);
  } catch {
    // Falha silenciosa se o navegador bloquear áudio
  }
}

export const soundEngine = {
  unlock(): void {
    getAudioContext();
  },
  playCorrect(enabled: boolean): void {
    if (!enabled) return;
    playTone(523.25, 0.1, 0, 'sine', 0.12);
    playTone(659.25, 0.14, 0.07, 'sine', 0.13);
  },
  playWrong(enabled: boolean): void {
    if (!enabled) return;
    playTone(240, 0.16, 0, 'triangle', 0.11);
    playTone(195, 0.18, 0.1, 'triangle', 0.09);
  },
  playTimeout(enabled: boolean): void {
    if (!enabled) return;
    playTone(330, 0.12, 0, 'sine', 0.09);
    playTone(260, 0.16, 0.1, 'sine', 0.08);
  },
  playRoundComplete(enabled: boolean): void {
    if (!enabled) return;
    playTone(523.25, 0.12, 0, 'sine', 0.12);
    playTone(659.25, 0.12, 0.1, 'sine', 0.12);
    playTone(783.99, 0.22, 0.2, 'sine', 0.14);
  },
  playLevelUp(enabled: boolean): void {
    if (!enabled) return;
    playTone(523.25, 0.1, 0, 'triangle', 0.13);
    playTone(659.25, 0.1, 0.09, 'triangle', 0.13);
    playTone(783.99, 0.1, 0.18, 'triangle', 0.13);
    playTone(1046.5, 0.26, 0.27, 'triangle', 0.15);
  },
};
