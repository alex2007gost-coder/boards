import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, type Board } from '../api'
import BoardCanvas from '../components/BoardCanvas'
import { useBoardSocket } from '../useBoardSocket'

export default function PublicBoard() {
  const { hash } = useParams()
  const [board, setBoard] = useState<Board | null>(null)
  const [error, setError] = useState('')
  const { objects, focus, connected } = useBoardSocket(board ? `public/${hash}` : null)

  useEffect(() => {
    api<Board>(`public/${hash}`)
      .then(setBoard)
      .catch(() => setError('Доска не найдена или закрыта'))
  }, [hash])

  if (error) return <p className="empty">{error}</p>
  if (!board) return <p className="muted center">Загрузка…</p>

  return (
    <section>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">{board.title}</h1>
          <p className="muted">Автор: {board.owner.name}. Только просмотр</p>
        </div>
        <span className={`status${connected ? ' status_on' : ''}`}>{connected ? 'Обновляется в реальном времени' : 'Подключение…'}</span>
      </div>
      <BoardCanvas objects={objects} focus={focus} />
    </section>
  )
}
