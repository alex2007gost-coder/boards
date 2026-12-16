import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, type FieldErrors } from '../api'
import Field from '../components/Field'

export default function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', name: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const update = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setErrors({})
    try {
      await api('register', { method: 'POST', body: form })
      navigate('/login')
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors)
    }
  }

  return (
    <form className="card card_narrow" onSubmit={submit} noValidate>
      <h1 className="card__title">Регистрация</h1>
      <Field label="Email" name="email" type="email" value={form.email} onChange={update('email')} errors={errors.email} />
      <Field label="Имя (латиницей)" name="name" value={form.name} onChange={update('name')} errors={errors.name} />
      <Field label="Пароль" name="password" type="password" value={form.password} onChange={update('password')} errors={errors.password} />
      <button className="btn btn_full" type="submit">Зарегистрироваться</button>
      <p className="muted">Уже есть аккаунт? <Link to="/login">Войти</Link></p>
    </form>
  )
}
