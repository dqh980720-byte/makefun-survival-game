// Small procedural sounds, made with WebAudio and nothing else: a chop, a
// coin-like pickup chime, a wolf's snarl, a fire's crackle and a meal's sizzle.
// No audio files, no network, and silence until the player first interacts.
let context = null;
let master = null;

export function initAudio() {
  if (context !== null) {
    if (context.state === 'suspended') void context.resume();
    return;
  }
  try {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.16;
    master.connect(context.destination);
  } catch {
    context = null;
  }
}

function tone(frequency, duration, type, slideTo, volume) {
  if (context === null || master === null) return;
  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(volume ?? 0.5, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  oscillator.connect(gain);
  gain.connect(master);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function noise(duration, volume, lowpass) {
  if (context === null || master === null) return;
  const now = context.currentTime;
  const length = Math.floor(context.sampleRate * duration);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = context.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(now);
}

export const sfx = {
  chop() { noise(0.09, 0.7, 900); tone(140, 0.08, 'triangle', 70, 0.5); },
  pickup() { tone(660, 0.09, 'sine', 990, 0.5); },
  eat() { tone(420, 0.12, 'sine', 300, 0.5); tone(520, 0.1, 'sine', 380, 0.35); },
  cook() { noise(0.35, 0.4, 2400); tone(300, 0.3, 'sine', 520, 0.3); },
  build() { noise(0.16, 0.6, 700); tone(220, 0.14, 'triangle', 330, 0.45); },
  hurt() { tone(180, 0.22, 'sawtooth', 70, 0.55); noise(0.12, 0.4, 500); },
  wolfDie() { tone(320, 0.3, 'sawtooth', 60, 0.5); },
  snarl() { tone(95, 0.5, 'sawtooth', 65, 0.4); },
  craft() { tone(520, 0.1, 'triangle', 780, 0.5); tone(780, 0.14, 'triangle', 1040, 0.4); },
  dawn() { tone(392, 0.4, 'sine', 523, 0.4); tone(523, 0.5, 'sine', 659, 0.35); },
  night() { tone(220, 0.6, 'sine', 110, 0.45); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', undefined, 0.45), i * 140)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', undefined, 0.4), i * 170)); },
};
