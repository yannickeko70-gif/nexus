import { useRef, useState, type TouchEvent } from 'react'

const LONG_PRESS = 420
const MAX_SLIDE = 72
const TRIGGER = 52

type Gesture = { x: number; y: number; timer: ReturnType<typeof setTimeout>; mode: 'wait' | 'slide' | 'done' }

/** Au doigt : appui long pour les actions, glissement vers la droite pour répondre. */
export function useMessageGestures({ onLongPress, onSlide }: { onLongPress: () => void; onSlide: (() => void) | null }) {
  const gesture = useRef<Gesture | null>(null)
  const [offset, setOffset] = useState(0)

  const finish = () => {
    if (gesture.current) clearTimeout(gesture.current.timer)
    gesture.current = null
    setOffset(0)
  }

  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length > 1) return finish()
    const { clientX: x, clientY: y } = event.touches[0]
    const timer = setTimeout(() => {
      if (!gesture.current) return
      gesture.current.mode = 'done'
      navigator.vibrate?.(12)
      onLongPress()
    }, LONG_PRESS)
    gesture.current = { x, y, timer, mode: 'wait' }
  }

  const onTouchMove = (event: TouchEvent) => {
    const current = gesture.current
    if (!current || current.mode === 'done') return
    const dx = event.touches[0].clientX - current.x
    const dy = event.touches[0].clientY - current.y

    if (current.mode === 'wait') {
      if (Math.hypot(dx, dy) < 10) return
      clearTimeout(current.timer)
      // Mouvement vertical : la personne fait défiler la discussion.
      if (!onSlide || dx < 0 || Math.abs(dy) > dx) {
        current.mode = 'done'
        return
      }
      current.mode = 'slide'
    }
    setOffset(Math.max(0, Math.min(MAX_SLIDE, dx * 0.8)))
  }

  const onTouchEnd = (event: TouchEvent) => {
    const wasHandled = gesture.current?.mode !== 'wait'
    if (gesture.current?.mode === 'slide' && offset >= TRIGGER) {
      navigator.vibrate?.(8)
      onSlide?.()
    }
    // Évite qu'un clic parte ensuite sur la photo ou le lien touché.
    if (wasHandled && event.cancelable) event.preventDefault()
    finish()
  }

  return { offset, ready: offset >= TRIGGER, handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: finish } }
}
