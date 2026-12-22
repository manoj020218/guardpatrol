import { ApiError } from '../lib/api'

export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  const e = error instanceof ApiError ? error : null
  return (
    <div className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad" role="alert">
      <b>{e?.message ?? (error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.')}</b>
      {e?.errors?.length ? <ul className="mt-1 list-disc pl-5">{e.errors.map((x) => <li key={x.path}>{x.path}: {x.message}</li>)}</ul> : null}
    </div>
  )
}
