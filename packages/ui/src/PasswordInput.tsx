import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { showLabel?: string; hideLabel?: string }

/** Password / PIN box with an eye button to see what is being typed. */
export function PasswordInput({ className = 'input', showLabel = 'Show password', hideLabel = 'Hide password', ...rest }: Props) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...rest} className={`${className} pr-12`} type={show ? 'text' : 'password'} />
      <button
        aria-label={show ? hideLabel : showLabel}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500 hover:text-navy"
        onClick={() => setShow((s) => !s)}
        tabIndex={-1}
        type="button"
      >
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  )
}
