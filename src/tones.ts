import type { Tone } from './settings.js'

const rate = 22050
// Each partial has a frequency ratio, relative level and decay rate (per second).
const instruments = {
  felt: [[1, 1, 7.8], [2, 0.16, 14], [3, 0.035, 24]],
  wood: [[1, 1, 23], [1.49, 0.35, 32], [2.74, 0.38, 58], [4.15, 0.12, 70]],
  bell: [[1, 1, 8.6], [2.01, 0.22, 13], [3.99, 0.08, 19]],
  round: [[1, 1, 7], [2, 0.31, 10], [3.01, 0.09, 14]],
  water: [[1, 1, 12], [2, 0.08, 21]],
  pluck: [[1, 1, 10], [2, 0.35, 17], [3, 0.18, 29], [4, 0.1, 36]],
  classic: [[1, 0.8, 8], [1.5, 0.2, 8]],
} as const

interface Score {
  voice: keyof typeof instruments
  attack: number
  duration: number
  notes: [start: number, frequency: number, level: number][]
}

const scores: Record<Tone, Score> = {
  soft: { voice: 'felt', attack: 0.014, duration: 0.79, notes: [[0, 659.26, 0.8], [0.165, 523.25, 1]] },
  wood: { voice: 'wood', attack: 0.003, duration: 0.44, notes: [[0, 493.88, 1], [0.18, 493.88, 0.84]] },
  rise: { voice: 'bell', attack: 0.008, duration: 0.68, notes: [[0, 523.25, 0.86], [0.135, 783.99, 0.85]] },
  fall: { voice: 'round', attack: 0.01, duration: 0.87, notes: [[0, 392, 0.95], [0.205, 293.66, 1]] },
  drop: { voice: 'water', attack: 0.006, duration: 0.41, notes: [[0, 880, 1]] },
  harp: { voice: 'pluck', attack: 0.004, duration: 0.82, notes: [[0, 440, 1], [0.12, 554.37, 0.86], [0.24, 659.26, 0.83]] },
  classic: { voice: 'classic', attack: 0.008, duration: 0.45, notes: [[0, 880, 0.8]] },
}

export function createChime(audio: AudioContext, tone: Tone): AudioBuffer {
  const { voice, attack, duration, notes } = scores[tone]
  const buffer = audio.createBuffer(1, Math.round(rate * duration), rate)
  const samples = buffer.getChannelData(0)
  for (const [start, frequency, level] of notes) {
    const offset = Math.round(rate * start)
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / rate
      const envelope = Math.min(1, t / attack, (samples.length - 1 - i) / 440)
      // The drop bends up to its final pitch within the first 80 ms.
      const cycles = frequency * t + (voice === 'water' ? 8 * Math.expm1(-45 * t) : 0)
      let value = 0
      for (const [ratio, weight, decay] of instruments[voice]) {
        value += weight * Math.sin(2 * Math.PI * cycles * ratio) * Math.exp(-decay * t)
      }
      samples[i] = samples[i]! + value * level * envelope
    }
  }
  if (tone !== 'classic') {
    let peak = 0
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
    const scale = (voice === 'wood' ? 0.88 : 0.66) / peak
    for (let i = 0; i < samples.length; i++) samples[i] = samples[i]! * scale
  }
  return buffer
}
