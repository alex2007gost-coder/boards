import { useCallback, useEffect, useRef, useState } from 'react'
import { socketUrl, type BoardObject, type User } from './api'

type Message =
  | { type: 'init'; objects: BoardObject[] }
  | { type: 'create'; object: BoardObject; user: User }
  | { type: 'update'; object: BoardObject; user: User }
  | { type: 'focus'; object_id: number; user: User }
  | { type: 'focus_denied'; object_id: number; user: User }
  | { type: 'blur'; object_id: number }

export type FocusMap = Record<number, User>

export function useBoardSocket(path: string | null, onDenied?: (user: User) => void) {
  const [objects, setObjects] = useState<BoardObject[]>([])
  const [focus, setFocus] = useState<FocusMap>({})
  const [connected, setConnected] = useState(false)
  const socket = useRef<WebSocket | null>(null)
  const deniedRef = useRef(onDenied)
  deniedRef.current = onDenied

  useEffect(() => {
    if (!path) return
    let closed = false
    let retry: number | undefined

    function connect() {
      const ws = new WebSocket(socketUrl(path!))
      socket.current = ws
      ws.onopen = () => setConnected(true)
      ws.onclose = () => {
        setConnected(false)
        if (!closed) retry = window.setTimeout(connect, 1500)
      }
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as Message
        if (message.type === 'init') {
          setObjects(message.objects)
          const map: FocusMap = {}
          message.objects.forEach((obj) => {
            if (obj.focused_by) map[obj.id] = obj.focused_by
          })
          setFocus(map)
        } else if (message.type === 'create') {
          setObjects((list) => [...list, message.object])
        } else if (message.type === 'update') {
          setObjects((list) => list.map((obj) => (obj.id === message.object.id ? message.object : obj)))
        } else if (message.type === 'focus') {
          setFocus((map) => {
            const next: FocusMap = {}
            Object.entries(map).forEach(([id, user]) => {
              if (user.id !== message.user.id) next[Number(id)] = user
            })
            next[message.object_id] = message.user
            return next
          })
        } else if (message.type === 'blur') {
          setFocus((map) => {
            const next = { ...map }
            delete next[message.object_id]
            return next
          })
        } else if (message.type === 'focus_denied') {
          deniedRef.current?.(message.user)
        }
      }
    }

    connect()
    return () => {
      closed = true
      window.clearTimeout(retry)
      socket.current?.close()
    }
  }, [path])

  const send = useCallback((data: unknown) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(data))
  }, [])

  return { objects, focus, connected, send }
}
