import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { BoardObject, User } from '../api'
import { CANVAS_HEIGHT, CANVAS_WIDTH, clampGeometry, resizeFromCorner, type Geometry } from '../geometry'
import type { FocusMap } from '../useBoardSocket'

type Props = {
  objects: BoardObject[]
  focus: FocusMap
  me?: User | null
  draft?: BoardObject | null
  editable?: boolean
  onSelect?: (object: BoardObject) => void
  onBackground?: () => void
  onDraft?: (object: BoardObject) => void
}

type Drag = { mode: 'move' | 'resize' | 'rotate'; startX: number; startY: number; start: Geometry }

export default function BoardCanvas({ objects, focus, me, draft, editable, onSelect, onBackground, onDraft }: Props) {
  const wrapper = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const drag = useRef<Drag | null>(null)

  useEffect(() => {
    const element = wrapper.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / CANVAS_WIDTH)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  function point(event: { clientX: number; clientY: number }) {
    const rect = surface.current!.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }
  }

  function startDrag(event: ReactPointerEvent, mode: Drag['mode']) {
    if (!draft) return
    event.stopPropagation()
    event.preventDefault()
    const p = point(event)
    drag.current = { mode, startX: p.x, startY: p.y, start: draft }
    ;(event.target as Element).setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: ReactPointerEvent) {
    const current = drag.current
    if (!current || !draft || !onDraft) return
    const p = point(event)
    const dx = p.x - current.startX
    const dy = p.y - current.startY
    let next: Geometry
    if (current.mode === 'move') {
      next = clampGeometry({ ...current.start, x: current.start.x + dx, y: current.start.y + dy })
    } else if (current.mode === 'resize') {
      next = resizeFromCorner(current.start, dx, dy, draft.type === 'image', draft.type === 'line')
    } else {
      const cx = current.start.x + current.start.width / 2
      const cy = current.start.y + current.start.height / 2
      const angle = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90
      next = clampGeometry({ ...current.start, rotation: Math.round((angle + 360) % 360) })
    }
    onDraft({ ...draft, ...next })
  }

  function onPointerUp() {
    drag.current = null
  }

  return (
    <div className="canvas-wrap" ref={wrapper} style={{ height: CANVAS_HEIGHT * scale }}>
      <div
        className="canvas"
        ref={surface}
        style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT, transform: `scale(${scale})` }}
        onPointerDown={() => editable && onBackground?.()}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {objects.map((original) => {
          const mine = draft?.id === original.id
          const obj = mine && draft ? draft : original
          const holder = focus[obj.id]
          const other = holder && holder.id !== me?.id
          return (
            <div
              key={obj.id}
              className={`object object_${obj.type}${mine ? ' object_mine' : ''}${other ? ' object_locked' : ''}`}
              style={{
                left: obj.x,
                top: obj.y,
                width: obj.width,
                height: obj.height,
                transform: `rotate(${obj.rotation}deg)`,
                ...(holder ? { '--holder': other ? '#e5484d' : '#2f6fed' } : {}),
              } as CSSProperties}
              onPointerDown={(event) => {
                if (!editable) return
                event.stopPropagation()
                if (mine) startDrag(event, 'move')
                else onSelect?.(original)
              }}
            >
              {obj.type === 'rect' && <div className="shape" style={{ background: obj.color }} />}
              {obj.type === 'circle' && <div className="shape shape_circle" style={{ background: obj.color }} />}
              {obj.type === 'line' && <div className="shape shape_line" style={{ background: obj.color }} />}
              {obj.type === 'image' && <img className="shape" src={obj.src} alt="" draggable={false} />}
              {obj.type === 'text' &&
                (mine ? (
                  <textarea
                    className="shape shape_text"
                    style={{ color: obj.color }}
                    value={obj.text}
                    onPointerDown={(event) => event.stopPropagation()}
                    onChange={(event) => onDraft?.({ ...obj, text: event.target.value })}
                  />
                ) : (
                  <div className="shape shape_text" style={{ color: obj.color }}>{obj.text}</div>
                ))}
              {holder && <span className="object__label">{holder.name}</span>}
              {mine && (
                <>
                  <span className="handle handle_resize" onPointerDown={(event) => startDrag(event, 'resize')} />
                  <span className="handle handle_rotate" onPointerDown={(event) => startDrag(event, 'rotate')} />
                  {obj.type === 'text' && <span className="handle handle_move" onPointerDown={(event) => startDrag(event, 'move')} />}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
