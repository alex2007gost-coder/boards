import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, type Board, type FieldErrors } from '../api'
import Field from '../components/Field'

export default function MyBoards() {
  const [boards, setBoards] = useState<Board[]>([])
  const [title, setTitle] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})

  useEffect(() => {
    api<{ data: Board[] }>('boards').then((data) => setBoards(data.data))
  }, [])

  async function create(event: FormEvent) {
    event.preventDefault()
    setErrors({})
    try {
      const board = await api<Board>('boards', { method: 'POST', body: { title } })
      setBoards([board, ...boards])
      setTitle('')
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors)
    }
  }

  return (
    <section>
      <div className="page-head">
        <h1 className="page-head__title">Мои доски</h1>
      </div>
      <form className="inline-form" onSubmit={create} noValidate>
        <Field label="Новая доска" name="title" value={title} onChange={setTitle} errors={errors.title} />
        <button className="btn" type="submit">Создать</button>
      </form>
      {boards.length === 0 ? (
        <p className="empty">У вас пока нет досок.</p>
      ) : (
        <ul className="board-list">
          {boards.map((board) => (
            <li className="board-card" key={board.id}>
              <Link className="board-card__title" to={`/boards/${board.id}`}>{board.title}</Link>
              <span className="muted">Владелец: {board.owner.name}</span>
              {board.is_public && <span className="badge">публичная</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
