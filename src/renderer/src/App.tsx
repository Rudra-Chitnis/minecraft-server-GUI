import {
  useEffect,
  useRef,
  useState
} from 'react'

import {
  getHealth,
  getStatus
} from './services/api'

import {
  ServerWebSocket,
  type WebSocketStatus
} from './services/websocket'

import {
  useServerStore
} from './stores/serverStore'

type GitOperation =
  | 'PULL'
  | 'PUSH'

type MinecraftProcessState =
  | 'STOPPED'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'

function App(): React.JSX.Element {
  const serverState =
    useServerStore(
      (state) => state.serverState
    )

  const piConnected =
    useServerStore(
      (state) => state.piConnected
    )

  const activeHostName =
    useServerStore(
      (state) => state.activeHostName
    )

  const sessionId =
    useServerStore(
      (state) => state.sessionId
    )

  const minecraftHost =
    useServerStore(
      (state) => state.minecraftHost
    )

  const minecraftPort =
    useServerStore(
      (state) => state.minecraftPort
    )

  const events =
    useServerStore(
      (state) => state.events
    )

  const applyServerData =
    useServerStore(
      (state) => state.applyServerData
    )

  const addEvent =
    useServerStore(
      (state) => state.addEvent
    )

  const setPiConnected =
    useServerStore(
      (state) => state.setPiConnected
    )

  /*
   * ==================================================
   * LOCAL MINECRAFT PROCESS STATE
   * ==================================================
   */

  const [
    minecraftState,
    setMinecraftState
  ] = useState<MinecraftProcessState>(
    'STOPPED'
  )

  const [
    starting,
    setStarting
  ] = useState(false)

  const [
    stopping,
    setStopping
  ] = useState(false)

  const [
    connectionStatus,
    setConnectionStatus
  ] = useState<WebSocketStatus>(
    'DISCONNECTED'
  )

  /*
   * ==================================================
   * GIT AUTHENTICATION STATE
   * ==================================================
   */

  const [
    gitOperation,
    setGitOperation
  ] = useState<GitOperation | null>(
    null
  )

  const [
    passphrase,
    setPassphrase
  ] = useState('')

  const [
    commitMessage,
    setCommitMessage
  ] = useState('')

  const [
    gitError,
    setGitError
  ] = useState<string | null>(
    null
  )

  const [
    gitRunning,
    setGitRunning
  ] = useState(false)

  const [
    pendingPush,
    setPendingPush
  ] = useState(false)

  /*
   * ==================================================
   * SERVER LOG SCROLLING
   * ==================================================
   */

  const logContainerRef =
    useRef<HTMLDivElement | null>(
      null
    )

  const shouldAutoScrollRef =
    useRef(true)

  /*
   * ==================================================
   * PI CONNECTION
   * ==================================================
   */

  const socketRef =
    useRef<ServerWebSocket | null>(
      null
    )

  useEffect(() => {
    let mounted = true

    async function initialize() {
      const healthy =
        await getHealth()

      if (!mounted) {
        return
      }

      if (!healthy) {
        setPiConnected(false)
        return
      }

      try {
        const status =
          await getStatus()

        if (!mounted) {
          return
        }

        applyServerData(status)
        setPiConnected(true)

        const socket =
          new ServerWebSocket({
            onStateChanged: (data) => {
              applyServerData(data)
            },

            onEvent: (event) => {
              addEvent(event)
            },

            onStatusChange: (
              status
            ) => {
              setConnectionStatus(
                status
              )

              if (
                status ===
                'CONNECTED'
              ) {
                setPiConnected(
                  true
                )
              }

              if (
                status ===
                'DISCONNECTED'
              ) {
                setPiConnected(
                  false
                )
              }
            },

            onError: (error) => {
              console.error(error)
            }
          })

        socketRef.current =
          socket

        socket.connect()
      } catch (error) {
        console.error(error)
        setPiConnected(false)
      }
    }

    void initialize()

    return () => {
      mounted = false

      socketRef.current?.disconnect()

      socketRef.current = null
    }
  }, [
    addEvent,
    applyServerData,
    setPiConnected
  ])

  /*
   * ==================================================
   * LOCAL MINECRAFT IPC EVENTS
   * ==================================================
   */

  useEffect(() => {
    const removeStateListener =
      window.api.minecraft.onStateChanged(
        (state) => {
          setMinecraftState(state)

          if (
            state === 'STARTING'
          ) {
            setStarting(true)
          }

          if (
            state === 'ONLINE'
          ) {
            setStarting(false)
            setStopping(false)
          }

          if (
            state === 'STOPPING'
          ) {
            setStopping(true)
          }

          if (
            state === 'STOPPED'
          ) {
            setStarting(false)
            setStopping(false)
          }
        }
      )

    const removeLogListener =
      window.api.minecraft.onLog(
        (message) => {
          addEvent({
            id:
              `minecraft-${Date.now()}-${Math.random()}`,
            type:
              'SERVER_LOG',
            message,
            timestamp:
              new Date().toISOString()
          })
        }
      )

    const removeReadyListener =
      window.api.minecraft.onReady(
        () => {
          setMinecraftState(
            'ONLINE'
          )

          setStarting(false)
        }
      )

    const removeStoppedListener =
      window.api.minecraft.onStopped(
        (exitCode) => {
          setMinecraftState(
            'STOPPED'
          )

          setStarting(false)
          setStopping(false)

          addEvent({
            id:
              `minecraft-stopped-${Date.now()}`,
            type:
              'STATE_CHANGED',
            message:
              `Minecraft server stopped with exit code ${
                exitCode ?? 'unknown'
              }.`,
            timestamp:
              new Date().toISOString()
          })
        }
      )

    const removeErrorListener =
      window.api.minecraft.onError(
        (message) => {
          addEvent({
            id:
              `minecraft-error-${Date.now()}`,
            type:
              'ERROR',
            message,
            timestamp:
              new Date().toISOString()
          })
        }
      )

    void window.api.minecraft
      .getState()
      .then((result) => {
        if (
          result.success
        ) {
          setMinecraftState(
            result.state
          )
        }
      })
      .catch((error) => {
        console.error(
          'Unable to read Minecraft state:',
          error
        )
      })

    return () => {
      removeStateListener()
      removeLogListener()
      removeReadyListener()
      removeStoppedListener()
      removeErrorListener()
    }
  }, [addEvent])

  /*
   * ==================================================
   * AUTO-SCROLL SERVER LOG
   * ==================================================
   */

  useEffect(() => {
    const container =
      logContainerRef.current

    if (
      !container ||
      !shouldAutoScrollRef.current
    ) {
      return
    }

    container.scrollTop =
      container.scrollHeight
  }, [events])

  function handleLogScroll() {
    const container =
      logContainerRef.current

    if (!container) {
      return
    }

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight

    shouldAutoScrollRef.current =
      distanceFromBottom < 40
  }

  /*
   * ==================================================
   * STOP → GIT PUSH
   * ==================================================
   */

  useEffect(() => {
    if (
      pendingPush &&
      minecraftState === 'STOPPED'
    ) {
      setPendingPush(false)

      setPassphrase('')
      setCommitMessage('')
      setGitError(null)
      setGitOperation('PUSH')
    }
  }, [
    pendingPush,
    minecraftState
  ])

  /*
   * ==================================================
   * START FLOW
   * ==================================================
   */

  function handleStart() {
    if (
      serverState !==
        'OFFLINE' ||
      !piConnected ||
      starting ||
      minecraftState !==
        'STOPPED'
    ) {
      return
    }

    setPassphrase('')
    setCommitMessage('')
    setGitError(null)
    setGitOperation('PULL')
  }

  /*
   * ==================================================
   * STOP FLOW
   * ==================================================
   */

  async function handleStop() {
    if (
      minecraftState !==
        'ONLINE' ||
      stopping
    ) {
      return
    }

    try {
      setStopping(true)

      const result =
        await window.api.minecraft.stop()

      if (!result.success) {
        setStopping(false)

        addEvent({
          id:
            `minecraft-stop-error-${Date.now()}`,
          type:
            'ERROR',
          message:
            result.message,
          timestamp:
            new Date().toISOString()
        })

        return
      }

      setPendingPush(true)
    } catch (error) {
      setStopping(false)

      addEvent({
        id:
          `minecraft-stop-error-${Date.now()}`,
        type:
          'ERROR',
        message:
          error instanceof Error
            ? error.message
            : 'Failed to stop Minecraft server.',
        timestamp:
          new Date().toISOString()
      })
    }
  }

  /*
   * ==================================================
   * GIT AUTHENTICATION
   * ==================================================
   */

  async function handleGitAuthenticate() {
    if (
      !gitOperation ||
      !passphrase ||
      gitRunning
    ) {
      return
    }

    if (
      gitOperation === 'PUSH' &&
      !commitMessage.trim()
    ) {
      setGitError(
        'Commit message is required.'
      )

      return
    }

    try {
      setGitRunning(true)
      setGitError(null)

      /*
       * PULL
       */

      if (
        gitOperation ===
        'PULL'
      ) {
        const result =
          await window.api.git.pull(
            passphrase
          )

        if (!result.success) {
          setGitError(
            result.message
          )

          return
        }

        setGitOperation(null)
        setPassphrase('')
        setCommitMessage('')

        setStarting(true)

        try {
          const startResult =
            await window.api.minecraft.start()

          if (
            !startResult.success
          ) {
            setStarting(false)

            addEvent({
              id:
                `minecraft-start-error-${Date.now()}`,
              type:
                'ERROR',
              message:
                startResult.message,
              timestamp:
                new Date().toISOString()
            })
          }
        } catch (error) {
          setStarting(false)

          addEvent({
            id:
              `minecraft-start-error-${Date.now()}`,
            type:
              'ERROR',
            message:
              error instanceof Error
                ? error.message
                : 'Failed to start Minecraft server.',
            timestamp:
              new Date().toISOString()
          })
        }

        return
      }

      /*
       * PUSH
       */

      if (
        gitOperation ===
        'PUSH'
      ) {
        const result =
          await window.api.git.push(
            passphrase,
            commitMessage.trim()
          )

        if (!result.success) {
          setGitError(
            result.message
          )

          return
        }

        setGitOperation(null)
        setPassphrase('')
        setCommitMessage('')
        setGitError(null)

        addEvent({
          id:
            `git-push-${Date.now()}`,
          type:
            'GIT_SYNC_COMPLETED',
          message:
            `Server changes committed and pushed successfully: "${commitMessage.trim()}"`,
          timestamp:
            new Date().toISOString()
        })
      }
    } catch (error) {
      setGitError(
        error instanceof Error
          ? error.message
          : 'Git operation failed.'
      )
    } finally {
      setGitRunning(false)
    }
  }

  function handleGitCancel() {
    if (gitRunning) {
      return
    }

    setGitOperation(null)
    setPassphrase('')
    setCommitMessage('')
    setGitError(null)
  }

  /*
   * ==================================================
   * COPY SERVER ADDRESS
   * ==================================================
   */

  async function handleCopyAddress() {
    if (
      !minecraftHost ||
      !minecraftPort
    ) {
      return
    }

    const address =
      `${minecraftHost}:${minecraftPort}`

    try {
      await navigator.clipboard.writeText(
        address
      )

      addEvent({
        id:
          `copy-address-${Date.now()}`,
        type:
          'STATE_CHANGED',
        message:
          `Minecraft server address copied: ${address}`,
        timestamp:
          new Date().toISOString()
      })
    } catch (error) {
      console.error(
        'Unable to copy Minecraft address:',
        error
      )
    }
  }

  /*
   * ==================================================
   * UI STATE
   * ==================================================
   */

  const isActiveHost =
    serverState ===
      'ONLINE' &&
    sessionId !== null &&
    activeHostName !== null

  const canStart =
    serverState ===
      'OFFLINE' &&
    piConnected &&
    minecraftState ===
      'STOPPED' &&
    !starting

  const canStop =
    minecraftState ===
      'ONLINE' &&
    !stopping

  const hasServerAddress =
    minecraftHost !== null &&
    minecraftPort !== null

  const displayedState =
    minecraftState ===
      'ONLINE'
      ? 'ONLINE'
      : minecraftState ===
          'STARTING'
        ? 'STARTING'
        : minecraftState ===
            'STOPPING'
          ? 'STOPPING'
          : serverState

  /*
   * ==================================================
   * LOG HELPERS
   * ==================================================
   */

  function formatTimestamp(
    timestamp: string
  ): string {
    const date =
      new Date(timestamp)

    return date.toLocaleTimeString(
      [],
      {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }
    )
  }

  function getEventTypeClass(
    type: string
  ): string {
    if (
      type === 'ERROR'
    ) {
      return 'text-red-400'
    }

    if (
      type === 'GIT_SYNC_FAILED'
    ) {
      return 'text-red-400'
    }

    if (
      type === 'RECOVERY_REQUIRED'
    ) {
      return 'text-amber-400'
    }

    if (
      type === 'GIT_SYNC_COMPLETED'
    ) {
      return 'text-emerald-400'
    }

    if (
      type === 'HOST_CONNECTED'
    ) {
      return 'text-emerald-400'
    }

    if (
      type === 'HOST_DISCONNECTED'
    ) {
      return 'text-amber-400'
    }

    return 'text-zinc-500'
  }

  return (
    <div className="flex h-full w-full flex-col bg-zinc-950 text-zinc-100">

      {/* ==================================================
          HEADER
          ================================================== */}

      <header className="flex h-16 shrink-0 items-center justify-between border-b border-zinc-800 px-6">

        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            Minecraft Server Control
          </h1>

          <p className="text-xs text-zinc-500">
            Shared Server Management
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm text-zinc-400">

          <span
            className={`h-2 w-2 rounded-full ${
              piConnected
                ? 'bg-green-500'
                : 'bg-zinc-500'
            }`}
          />

          {piConnected
            ? `Pi Connected · ${connectionStatus}`
            : 'Pi Disconnected'}

        </div>

      </header>

      {/* ==================================================
          MAIN CONTENT
          ================================================== */}

      <main className="flex flex-1 items-center justify-center overflow-auto p-8">

        <div className="w-full max-w-3xl">

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">

            {/* ==================================================
                SERVER STATUS
                ================================================== */}

            <div className="mb-8">

              <p className="mb-2 text-sm font-medium uppercase tracking-wider text-zinc-500">
                Server Status
              </p>

              <h2 className="text-4xl font-bold tracking-tight">
                {displayedState}
              </h2>

              <p className="mt-3 text-zinc-400">

                {minecraftState ===
                'STARTING'
                  ? 'Minecraft is starting on this host.'

                  : minecraftState ===
                      'STOPPING'
                    ? 'Minecraft is saving the world and shutting down.'

                    : minecraftState ===
                        'ONLINE'
                      ? 'The Minecraft server is running on this host.'

                      : serverState ===
                          'RECOVERY_REQUIRED'
                        ? 'The server is locked and requires recovery.'

                        : serverState ===
                            'OFFLINE'
                          ? 'The Minecraft server is currently offline.'

                          : 'The current server state could not be confirmed.'}

              </p>

              {activeHostName && (
                <p className="mt-3 text-zinc-400">
                  Active Host:{' '}
                  {activeHostName}
                </p>
              )}

            </div>

            {/* ==================================================
                SERVER CONTROLS
                ================================================== */}

            <div className="flex flex-wrap gap-3">

              {serverState ===
                'OFFLINE' && (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={
                    handleStart
                  }
                  className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-600"
                >
                  {starting
                    ? 'Starting...'
                    : 'Start Server'}
                </button>
              )}

              {(serverState ===
                'ONLINE' ||
                minecraftState ===
                  'ONLINE') &&
                (isActiveHost ||
                  minecraftState ===
                    'ONLINE') && (
                <button
                  type="button"
                  disabled={
                    !canStop
                  }
                  onClick={() =>
                    void handleStop()
                  }
                  className="rounded-lg border border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:text-zinc-600"
                >
                  {stopping
                    ? 'Stopping...'
                    : 'Stop Server'}
                </button>
              )}

            </div>

            {/* ==================================================
                SERVER ADDRESS
                ================================================== */}

            {hasServerAddress && (
              <div className="mt-7">

                <p className="mb-3 text-sm font-medium uppercase tracking-wider text-zinc-500">
                  Server Address
                </p>

                <div className="flex items-center overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">

                  <div className="min-w-0 flex-1 px-4 py-3">

                    <p className="truncate font-mono text-sm text-zinc-200">
                      {minecraftHost}:
                      {minecraftPort}
                    </p>

                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyAddress()
                    }
                    className="border-l border-zinc-800 px-4 py-3 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
                  >
                    Copy
                  </button>

                </div>

                <p className="mt-2 text-xs text-zinc-600">
                  Use this address in Minecraft Multiplayer.
                </p>

              </div>
            )}

            {/* ==================================================
                LIVE SERVER LOG
                ================================================== */}

            {events.length >
              0 && (
              <div className="mt-8 border-t border-zinc-800 pt-6">

                <div className="mb-3 flex items-center justify-between">

                  <p className="text-sm font-medium uppercase tracking-wider text-zinc-500">
                    Live Server Log
                  </p>

                  <div className="flex items-center gap-2 text-xs text-zinc-600">

                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        minecraftState ===
                        'ONLINE'
                          ? 'bg-green-500'
                          : 'bg-zinc-600'
                      }`}
                    />

                    {minecraftState ===
                    'ONLINE'
                      ? 'LIVE'
                      : 'IDLE'}

                  </div>

                </div>

                <div
                  ref={
                    logContainerRef
                  }
                  onScroll={
                    handleLogScroll
                  }
                  className="max-h-56 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2"
                >

                  {events
                    .slice(-100)
                    .map(
                      (event) => (
                        <div
                          key={
                            event.id
                          }
                          className="flex gap-3 border-b border-zinc-900 py-2 last:border-b-0"
                        >

                          <span className="shrink-0 font-mono text-[11px] text-zinc-700">
                            {
                              formatTimestamp(
                                event.timestamp
                              )
                            }
                          </span>

                          <span
                            className={`w-28 shrink-0 text-[11px] font-medium uppercase tracking-wide ${getEventTypeClass(event.type)}`}
                          >
                            {
                              event.type
                            }
                          </span>

                          <span className="min-w-0 flex-1 text-xs leading-5 text-zinc-400">
                            {
                              event.message
                            }
                          </span>

                        </div>
                      )
                    )}

                </div>

              </div>
            )}

          </div>

        </div>

      </main>

      {/* ==================================================
          GIT AUTHENTICATION MODAL
          ================================================== */}

      {gitOperation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6 backdrop-blur-sm">

          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">

            <div className="mb-6">

              <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Git Synchronization
              </p>

              <h2 className="mt-2 text-xl font-semibold text-zinc-100">

                {gitOperation ===
                'PULL'
                  ? 'Synchronize Before Starting'
                  : 'Synchronize Server Changes'}

              </h2>

              <p className="mt-2 text-sm leading-6 text-zinc-400">

                {gitOperation === 'PULL'
                  ? 'Pull the latest Minecraft server data before starting.'
                  : 'Describe the changes from this Minecraft session, then authenticate to commit and push them.'}

              </p>

            </div>

            {/* ==================================================
                COMMIT MESSAGE
                ================================================== */}

            {gitOperation ===
              'PUSH' && (
              <div className="mb-5">

                <label
                  htmlFor="git-commit-message"
                  className="mb-2 block text-sm font-medium text-zinc-300"
                >
                  Commit Message
                </label>

                <input
                  id="git-commit-message"
                  type="text"
                  value={
                    commitMessage
                  }
                  onChange={(
                    event
                  ) => {
                    setCommitMessage(
                      event.target.value
                    )

                    setGitError(
                      null
                    )
                  }}
                  onKeyDown={(
                    event
                  ) => {
                    if (
                      event.key ===
                        'Enter' &&
                      commitMessage.trim() &&
                      passphrase &&
                      !gitRunning
                    ) {
                      void handleGitAuthenticate()
                    }

                    if (
                      event.key ===
                        'Escape' &&
                      !gitRunning
                    ) {
                      handleGitCancel()
                    }
                  }}
                  disabled={
                    gitRunning
                  }
                  autoFocus
                  autoComplete="off"
                  placeholder="Describe what changed..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-50"
                />

                <p className="mt-2 text-xs text-zinc-600">
                  Example: Updated world after today's session
                </p>

              </div>
            )}

            {/* ==================================================
                SSH PASSPHRASE
                ================================================== */}

            <label
              htmlFor="git-passphrase"
              className="mb-2 block text-sm font-medium text-zinc-300"
            >
              SSH Passphrase
            </label>

            <input
              id="git-passphrase"
              type="password"
              value={
                passphrase
              }
              onChange={(
                event
              ) => {
                setPassphrase(
                  event.target.value
                )

                setGitError(
                  null
                )
              }}
              onKeyDown={(
                event
              ) => {
                if (
                  event.key ===
                  'Enter'
                ) {
                  void handleGitAuthenticate()
                }

                if (
                  event.key ===
                    'Escape' &&
                  !gitRunning
                ) {
                  handleGitCancel()
                }
              }}
              disabled={
                gitRunning
              }
              autoComplete="off"
              placeholder="Enter SSH passphrase"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 disabled:cursor-not-allowed disabled:opacity-50"
            />

            {gitError && (
              <div className="mt-4 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
                {gitError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">

              <button
                type="button"
                disabled={
                  gitRunning
                }
                onClick={
                  handleGitCancel
                }
                className="rounded-lg border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:text-zinc-600"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  !passphrase ||
                  (gitOperation ===
                    'PUSH' &&
                    !commitMessage.trim()) ||
                  gitRunning
                }
                onClick={() =>
                  void handleGitAuthenticate()
                }
                className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-600"
              >

                {gitRunning
                  ? gitOperation ===
                    'PULL'
                    ? 'Pulling...'
                    : 'Committing & Pushing...'
                  : gitOperation ===
                      'PUSH'
                    ? 'Commit & Push'
                    : 'Authenticate'}

              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  )
}

export default App