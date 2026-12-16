import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, type Board, type BoardObject, type FieldErrors, type User } from '../api'
import { useAuth } from '../auth'
import BoardCanvas from '../components/BoardCanvas'
import Field from '../components/Field'
import { useBoardSocket } from '../useBoardSocket'

const TOOLS: { type: BoardObject['type']; label: string }[] = [
  { type: 'text', label: 'Текст' },
  { type: 'rect', label: 'Прямоугольник' },
  { type: 'circle', label: 'Круг' },
  { type: 'line', label: 'Линия' },
]

export default function BoardEditor() {
  const { id } = useParams()
  const { user } = useAuth()
  const [board, setBoard] = useState<Board | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState<BoardObject | null>(null)
  const [pending, setPending] = useState<number | null>(null)
  const [email, setEmail] = useState('')
  const [shareErrors, setShareErrors] = useState<FieldErrors>({})
  const fileInput = useRef<HTMLInputElement>(null)
  const { objects, focus, connected, send } = useBoardSocket(board ? `boards/${board.id}` : null, (holder: User) =>
    setNotice(`Объект сейчас редактирует ${holder.name}`),
  )

  useEffect(() => {
    api<Board>(`boards/${id}`)
      .then(setBoard)
      .catch((e: ApiError) => setError(e.status === 403 ? 'Нет доступа к этой доске' : 'Доска не найдена'))
  }, [id])

  useEffect(() => {
    if (pending !== null && focus[pending]?.id === user?.id) {
      const obj = objects.find((item) => item.id === pending)
      if (obj) setDraft({ ...obj })
      setPending(null)
    }
  }, [focus, pending, objects, user])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 2500)
    return () => window.clearTimeout(timer)
  }, [notice])

  function releaseDraft() {
    if (draft) send({ type: 'blur', object_id: draft.id, object: draft })
    setDraft(null)
  }

  function select(obj: BoardObject) {
    const holder = focus[obj.id]
    if (holder && holder.id !== user?.id) {
      setNotice(`Объект сейчас редактирует ${holder.name}`)
      return
    }
    releaseDraft()
    setPending(obj.id)
    send({ type: 'focus', object_id: obj.id })
  }

  function addObject(type: BoardObject['type']) {
    releaseDraft()
    send({ type: 'create', object: { type } })
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !board) return
    const form = new FormData()
    form.append('image', file)
    try {
      const image = await api<{ src: string; width: number; height: number }>(`boards/${board.id}/images`, { method: 'POST', body: form })
      const scale = Math.min(1, 400 / image.width, 300 / image.height)
      const width = image.width * scale
      const height = image.height * scale
      releaseDraft()
      send({ type: 'create', object: { type: 'image', src: image.src, width, height } })
    } catch (e) {
      if (e instanceof ApiError) setNotice(e.errors.image?.[0] ?? e.message)
    }
  }

  async function share(event: FormEvent) {
    event.preventDefault()
    if (!board) return
    setShareErrors({})
    try {
      const data = await api<{ editors: User[] }>(`boards/${board.id}/share`, { method: 'POST', body: { email } })
      setBoard({ ...board, editors: data.editors })
      setEmail('')
    } catch (e) {
      if (e instanceof ApiError) setShareErrors(e.errors)
    }
  }

  async function publish() {
    if (!board) return
    const data = await api<{ hash: string }>(`boards/${board.id}/publish`, { method: 'POST' })
    setBoard({ ...board, is_public: true, hash: data.hash })
  }

  if (error) return <p className="empty">{error}. <Link to="/boards">К моим доскам</Link></p>
  if (!board) return <p className="muted center">Загрузка…</p>

  const publicUrl = board.hash ? `${location.origin}/board/${board.hash}` : ''

  return (
    <section className="editor">
      <div className="page-head">
        <div>
          <Link className="back" to="/boards">← Мои доски</Link>
          <h1 className="page-head__title">{board.title}</h1>
        </div>
        <span className={`status${connected ? ' status_on' : ''}`}>{connected ? 'В сети' : 'Подключение…'}</span>
      </div>

      <div className="toolbar">
        {TOOLS.map((tool) => (
          <button className="btn btn_ghost" type="button" key={tool.type} onClick={() => addObject(tool.type)}>{tool.label}</button>
        ))}
        <button className="btn btn_ghost" type="button" onClick={() => fileInput.current?.click()}>Изображение</button>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={uploadImage} />
        {draft && draft.type !== 'image' && (
          <label className="toolbar__color">
            Цвет
            <input type="color" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} />
          </label>
        )}
        {draft && <span className="muted">Кликните вне объекта, чтобы сохранить изменения</span>}
      </div>

      {notice && <div className="notice">{notice}</div>}

      <BoardCanvas
        objects={objects}
        focus={focus}
        me={user}
        draft={draft}
        editable
        onSelect={select}
        onBackground={releaseDraft}
        onDraft={setDraft}
      />

      <div className="editor__panels">
        <form className="panel" onSubmit={share} noValidate>
          <h2 className="panel__title">Доступ</h2>
          <p className="muted">
            Редакторы: {board.owner.name}
            {board.editors?.map((editor) => `, ${editor.name}`)}
          </p>
          <div className="inline-form">
            <Field label="Email пользователя" name="email" type="email" value={email} onChange={setEmail} errors={shareErrors.email} />
            <button className="btn" type="submit">Дать доступ</button>
          </div>
        </form>
        <div className="panel">
          <h2 className="panel__title">Публичная ссылка</h2>
          {publicUrl ? (
            <p className="link-box">
              <a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a>
            </p>
          ) : (
            <button className="btn" type="button" onClick={publish}>Создать ссылку</button>
          )}
        </div>
      </div>
    </section>
  )
}
