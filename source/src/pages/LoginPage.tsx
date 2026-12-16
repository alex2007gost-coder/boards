import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, type FieldErrors } from '../api'
import { useAuth } from '../auth'
import Field from '../components/Field'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})

  async function submit(event: FormEvent) {
    event.preventDefault()
    setErrors({})
    try {
      await login(email, password)
      navigate('/')
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors)
    }
  }

  return (
    <form className="card card_narrow" onSubmit={submit} noValidate>
      <h1 className="card__title">Вход</h1>
      <Field label="Email" name="email" type="email" value={email} onChange={setEmail} errors={errors.email} />
      <Field label="Пароль" name="password" type="password" value={password} onChange={setPassword} errors={errors.password} />
      <button className="btn btn_full" type="submit">Войти</button>
      <p className="muted">Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></p>
    </form>
  )
}
