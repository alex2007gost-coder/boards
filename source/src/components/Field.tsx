type Props = {
  label: string
  name: string
  type?: string
  value: string
  onChange: (value: string) => void
  errors?: string[]
}

export default function Field({ label, name, type = 'text', value, onChange, errors }: Props) {
  const invalid = Boolean(errors?.length)
  return (
    <label className={`field${invalid ? ' field_error' : ''}`}>
      <span className="field__label">{label}</span>
      <input className="field__input" name={name} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
      {errors?.map((error) => (
        <span className="field__error" key={error}>{error}</span>
      ))}
    </label>
  )
}
