import { useState } from 'react'

interface GitSyncResult {
  success: boolean
  message: string
  localHead?: string
  remoteHead?: string
}

interface GitAuthModalProps {
  open: boolean
  title: string
  description: string
  operation: 'pull' | 'push'
  commitMessage?: string
  onSuccess: (result: GitSyncResult) => void
  onCancel: () => void
}

function GitAuthModal({
  open,
  title,
  description,
  operation,
  commitMessage,
  onSuccess,
  onCancel
}: GitAuthModalProps): React.JSX.Element | null {
  const [passphrase, setPassphrase] = useState('')
  const [showPassphrase, setShowPassphrase] =
    useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(
    null
  )

  if (!open) {
    return null
  }

  async function handleAuthenticate() {
    if (!passphrase.trim()) {
      setError('Please enter your SSH passphrase.')
      return
    }

    try {
      setLoading(true)
      setError(null)

      let result: GitSyncResult

      if (operation === 'pull') {
        result = await window.api.git.pull(
          passphrase
        )
      } else {
        result = await window.api.git.push(
          passphrase,
          commitMessage ??
            'chore: synchronize Minecraft server'
        )
      }

      /*
       * Clear the passphrase immediately after
       * the Git operation completes.
       */
      setPassphrase('')

      if (!result.success) {
        setError(result.message)
        return
      }

      onSuccess(result)
    } catch (error) {
      console.error(error)

      setPassphrase('')

      setError(
        error instanceof Error
          ? error.message
          : 'Git authentication failed.'
      )
    } finally {
      setLoading(false)
    }
  }

  function handleCancel() {
    if (loading) {
      return
    }

    setPassphrase('')
    setError(null)
    onCancel()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-zinc-500">
            Git Authentication
          </p>

          <h2 className="text-xl font-semibold text-zinc-100">
            {title}
          </h2>

          <p className="mt-2 text-sm leading-6 text-zinc-400">
            {description}
          </p>
        </div>

        <label
          htmlFor="git-passphrase"
          className="mb-2 block text-sm font-medium text-zinc-300"
        >
          SSH Passphrase
        </label>

        <div className="relative">
          <input
            id="git-passphrase"
            type={
              showPassphrase
                ? 'text'
                : 'password'
            }
            value={passphrase}
            onChange={(event) => {
              setPassphrase(event.target.value)
              setError(null)
            }}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !loading
              ) {
                void handleAuthenticate()
              }

              if (
                event.key === 'Escape' &&
                !loading
              ) {
                handleCancel()
              }
            }}
            autoFocus
            autoComplete="off"
            disabled={loading}
            placeholder="Enter SSH passphrase"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 pr-20 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-50"
          />

          <button
            type="button"
            onClick={() =>
              setShowPassphrase(
                (current) => !current
              )
            }
            disabled={loading}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showPassphrase
              ? 'Hide'
              : 'Show'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-900/50 bg-red-950/30 px-4 py-3">
            <p className="text-sm text-red-400">
              {error}
            </p>
          </div>
        )}

        <div className="mt-6 rounded-lg bg-zinc-950 px-4 py-3">
          <p className="text-xs leading-5 text-zinc-500">
            Your passphrase is used only for this
            Git synchronization operation and is
            not saved by the application.
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={handleCancel}
            disabled={loading}
            className="rounded-lg border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() =>
              void handleAuthenticate()
            }
            disabled={
              loading ||
              !passphrase.trim()
            }
            className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-600"
          >
            {loading
              ? 'Authenticating...'
              : 'Authenticate'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default GitAuthModal