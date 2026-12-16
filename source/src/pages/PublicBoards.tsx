import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Board } from '../api'
import { useAuth } from '../auth'

export default function PublicBoards() {
  const { user } = useAuth()
  const [boards, setBoards] = useState<Board[]>([])
  const [sortByLikes, setSortByLikes] = useState(false)
  const [minLikes, setMinLikes] = useState(0)

  useEffect(() => {
    const query = new URLSearchParams({ min_likes: String(minLikes), ...(sortByLikes ? { sort: 'likes' } : {}) })
    api<{ data: Board[] }>(`boards/public?${query}`).then((data) => setBoards(data.data))
  }, [sortByLikes, minLikes, user])

  async function toggleLike(board: Board) {
    const data = await api<{ liked: boolean; likes: number }>(`boards/${board.id}/like`, { method: 'POST' })
    setBoards((list) => list.map((item) => (item.id === board.id ? { ...item, ...data } : item)))
  }

  return (
    <section>
      <div className="page-head">
        <h1 className="page-head__title">Публичные доски</h1>
        <div className="filters">
          <label className="filters__item">
            <input type="checkbox" checked={sortByLikes} onChange={(e) => setSortByLikes(e.target.checked)} />
            Сначала популярные
          </label>
          <label className="filters__item">
            Лайков не меньше
            <input className="filters__number" type="number" min={0} value={minLikes} onChange={(e) => setMinLikes(Math.max(0, Number(e.target.value)))} />
          </label>
        </div>
      </div>
      {boards.length === 0 ? (
        <p className="empty">Публичных досок пока нет.</p>
      ) : (
        <ul className="board-list">
          {boards.map((board) => (
            <li className="board-card" key={board.id}>
              <Link className="board-card__title" to={`/board/${board.hash}`}>{board.title}</Link>
              <span className="muted">Автор: {board.owner.name}</span>
              <button
                className={`like${board.liked ? ' like_active' : ''}`}
                type="button"
                disabled={!user}
                title={user ? 'Нравится' : 'Войдите, чтобы ставить лайки'}
                onClick={() => toggleLike(board)}
              >
                ♥ {board.likes}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
