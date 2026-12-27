import { t } from '../i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_VOICE_SECONDS } from '../lib/constants'
import type { Voice } from '../lib/types'

const BARS = 40
// L'AAC se lit partout, iPhone compris ; l'Opus sert de solution de repli.
const FORMATS = [
  { type: 'audio/mp4;codecs=mp4a.40.2', extension: 'm4a' },
  { type: 'audio/webm;codecs=opus', extension: 'weba' },
  { type: 'audio/mp4', extension: 'm4a' },
  { type: 'audio/ogg;codecs=opus', extension: 'ogg' },
]

export type Recording = { file: File; voice: Voice }

type Session = {
  recorder: MediaRecorder
  stream: MediaStream
  audio: AudioContext
  chunks: Blob[]
  levels: number[]
  startedAt: number
  extension: string
}

/** Ramène toutes les mesures à 40 barres, de 0 à 100. */
function toBars(levels: number[]) {
  const peak = Math.max(...levels, 0.05)
  return Array.from({ length: BARS }, (_, index) => {
    const slice = levels.slice(Math.floor((index * levels.length) / BARS), Math.max(1, Math.ceil(((index + 1) * levels.length) / BARS)))
    return Math.round((Math.max(0, ...slice) / peak) * 100)
  })
}

export function useRecorder() {
  const session = useRef<Session | null>(null)
  const [isRecording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState<number[]>([])

  const release = useCallback(() => {
    const current = session.current
    session.current = null
    current?.stream.getTracks().forEach((track) => track.stop())
    void current?.audio.close()
    setRecording(false)
    setSeconds(0)
    setLevels([])
  }, [])

  useEffect(() => release, [release])

  const start = useCallback(async () => {
    if (session.current) return
    if (!navigator.mediaDevices || !('MediaRecorder' in window)) throw new Error(t("Ce navigateur ne permet pas d'enregistrer un message vocal."))

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      throw new Error(t("Nexus n'a pas accès au micro. Autorise-le dans les réglages du navigateur, puis réessaie."))
    }

    const format = FORMATS.find((item) => MediaRecorder.isTypeSupported(item.type))
    const recorder = new MediaRecorder(stream, { mimeType: format?.type, audioBitsPerSecond: 32_000 })
    const audio = new AudioContext()
    // Sur iPhone, l'analyse du son démarre en pause.
    void audio.resume()
    const analyser = audio.createAnalyser()
    analyser.fftSize = 1024
    audio.createMediaStreamSource(stream).connect(analyser)

    const current: Session = { recorder, stream, audio, chunks: [], levels: [], startedAt: Date.now(), extension: format?.extension ?? 'weba' }
    recorder.ondataavailable = (event) => event.data.size > 0 && current.chunks.push(event.data)
    session.current = current
    recorder.start(1000)
    setRecording(true)

    const samples = new Float32Array(analyser.fftSize)
    const measure = () => {
      if (session.current !== current) return
      analyser.getFloatTimeDomainData(samples)
      current.levels.push(Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length))
      const elapsed = (Date.now() - current.startedAt) / 1000
      setSeconds(elapsed)
      setLevels(current.levels.slice(-BARS))
      // Limite atteinte : on arrête d'enregistrer, la personne peut encore envoyer.
      if (elapsed >= MAX_VOICE_SECONDS && recorder.state === 'recording') recorder.pause()
      else setTimeout(measure, 100)
    }
    measure()
  }, [])

  const stop = useCallback(async (): Promise<Recording | null> => {
    const current = session.current
    if (!current) return null
    const duration = Math.min(MAX_VOICE_SECONDS, Math.round((Date.now() - current.startedAt) / 1000))

    await new Promise<void>((resolve) => {
      current.recorder.onstop = () => resolve()
      current.recorder.stop()
    })
    const waveform = toBars(current.levels)
    release()
    if (duration < 1) return null

    const type = current.recorder.mimeType.split(';')[0]
    return { file: new File(current.chunks, `message-vocal.${current.extension}`, { type }), voice: { duration, waveform } }
  }, [release])

  return { isRecording, seconds, levels, start, stop, cancel: release }
}
