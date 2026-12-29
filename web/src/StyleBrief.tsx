import { useId } from 'react'
import './style-brief.css'

type Props = { value: string; onChange: (text: string) => void; disabled?: boolean }

export default function StyleBrief({ value, onChange, disabled }: Props) {
  const id = useId()
  return (
    <div className="style-brief">
      <label htmlFor={id}>Describe your style</label>
      <textarea
        id={id}
        aria-describedby={id + '-help'}
        required
        maxLength={400}
        rows={3}
        value={value}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        placeholder="Cream paper, coral accents, large serif type and slow upward motion"
      />
      <small id={id + '-help'}>Choose colors, type and movement. The engine smooths the timing, easing and transitions.</small>
    </div>
  )
}
