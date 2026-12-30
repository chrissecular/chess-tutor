/** Every sound is synthesised, so there are no audio files to load. */
let ctx: AudioContext | undefined
let enabled = true

export const setSoundEnabled = (on: boolean) => (enabled = on)

function audio(): AudioContext | null {
  if (!enabled) return null
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(freq: number, to: number, time: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + delay
  const osc = a.createOscillator()
  const amp = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time)
  amp.gain.setValueAtTime(gain, t)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + time)
  osc.connect(amp).connect(a.destination)
  osc.start(t)
  osc.stop(t + time)
}

function noise(time: number, gain: number, cutoff: number, sweepTo = cutoff) {
  const a = audio()
  if (!a) return
  const buffer = a.createBuffer(1, a.sampleRate * time, a.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = a.createBufferSource()
  src.buffer = buffer
  const filter = a.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(cutoff, a.currentTime)
  filter.frequency.exponentialRampToValueAtTime(sweepTo, a.currentTime + time)
  const amp = a.createGain()
  amp.gain.setValueAtTime(gain, a.currentTime)
  amp.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + time)
  src.connect(filter).connect(amp).connect(a.destination)
  src.start()
}

export const sound = {
  move: () => (tone(210, 120, 0.07, 0.25, 'triangle'), noise(0.04, 0.12, 1800)),
  capture: () => (tone(160, 60, 0.14, 0.4, 'triangle'), noise(0.12, 0.3, 900, 300)),
  check: () => (tone(520, 700, 0.09, 0.12, 'square'), tone(700, 700, 0.12, 0.1, 'square', 0.09)),
  blunder: () => (tone(190, 38, 0.5, 0.5, 'sawtooth'), noise(0.4, 0.4, 700, 90)),
  wrong: () => (tone(180, 110, 0.18, 0.18, 'square'), tone(120, 80, 0.2, 0.18, 'square', 0.12)),
  /** Climbs a pentatonic scale as the streak grows. */
  right: (streak = 1) => {
    const note = 392 * 2 ** ([0, 2, 4, 7, 9][(streak - 1) % 5] / 12 + Math.min(2, Math.floor((streak - 1) / 5)))
    tone(note, note, 0.12, 0.16, 'square')
    tone(note * 1.5, note * 1.5, 0.22, 0.14, 'square', 0.08)
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.14, 'square', i * 0.1)),
  wipe: () => noise(0.35, 0.12, 400, 2600),
  tick: () => tone(900, 900, 0.025, 0.05, 'square'),
}
