import { t } from '../../i18n'
import { faPause, faPlay } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Icon } from '../../components/Icon'
import { formatDuration } from '../../lib/format'
import type { Attachment } from '../../lib/types'
import { notify } from '../../stores/ui'

// Un seul message vocal à la fois.
let playing: HTMLAudioElement | null = null

export function VoicePlayer({ file, own }: { file: Attachment; own: boolean }) {
  const { duration, waveform } = file.voice!
  const audio = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setPlaying] = useState(false)
  const [time, setTime] = useState(0)

  useEffect(
    () => () => {
      if (!audio.current) return
      audio.current.pause()
      URL.revokeObjectURL(audio.current.src)
    },
    [],
  )

  // Suivi image par image : la progression reste fluide.
  useEffect(() => {
    if (!isPlaying) return
    let frame = requestAnimationFrame(function follow() {
      setTime(audio.current?.currentTime ?? 0)
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [isPlaying])

  /** Le fichier est téléchargé à la première écoute seulement. */
  const load = async () => {
    if (audio.current) return audio.current
    const response = await fetch(file.url, { credentials: 'include' })
    if (!response.ok) throw new Error(t('Message vocal introuvable'))
    const element = new Audio(URL.createObjectURL(await response.blob()))
    element.onplay = () => setPlaying(true)
    element.onpause = () => setPlaying(false)
    element.onended = () => {
      element.currentTime = 0
      setTime(0)
    }
    audio.current = element
    return element
  }

  const play = async (from?: number) => {
    try {
      const element = await load()
      if (from === undefined && !element.paused) return element.pause()
      if (from !== undefined) element.currentTime = from
      if (playing !== element) playing?.pause()
      playing = element
      await element.play()
    } catch {
      notify(t("Ce message vocal n'a pas pu être lu."))
    }
  }

  const seek = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    void play(((event.clientX - box.left) / box.width) * duration)
  }

  const progress = Math.min(1, time / duration)
  const bars = waveform.length > 0 ? waveform : Array.from({ length: 40 }, () => 30)

  return (
    <div className="flex w-64 max-w-full items-center gap-3 p-2.5">
      <button
        type="button"
        aria-label={isPlaying ? t('Mettre en pause') : t('Écouter le message vocal, {0}', formatDuration(duration))}
        onClick={() => void play()}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-on-brand hover:bg-brand-deep"
      >
        <Icon icon={isPlaying ? faPause : faPlay} size={14} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-8 cursor-pointer items-center gap-[2px]" onClick={seek} aria-hidden="true">
          {bars.map((level, index) => (
            <span
              key={index}
              className={`flex-1 rounded-full ${index / bars.length < progress ? 'bg-accent' : own ? 'bg-own-muted/45' : 'bg-muted/45'}`}
              style={{ height: `${Math.max(10, level)}%` }}
            />
          ))}
        </div>
        <span className={`text-xs tabular-nums ${own ? 'text-own-muted' : 'text-muted'}`}>
          {formatDuration(isPlaying || time > 0 ? time : duration)}
        </span>
      </div>
    </div>
  )
}
