import {
  createServer,
  type IncomingMessage,
  type ServerResponse
} from 'node:http'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'

type ServerState =
  | 'OFFLINE'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'
  | 'SYNCING'
  | 'RECOVERY_REQUIRED'
  | 'UNKNOWN'

interface ServerEvent {
  id: string
  type: string
  message: string
  timestamp: string
}

interface ServerData {
  serverState: ServerState
  activeHostId: string | null
  activeHostName: string | null
  sessionId: string | null
  recoveryRequired: boolean
  piConnected: boolean
  minecraftHost: string | null
  minecraftPort: number | null
  events: ServerEvent[]
}

const PORT = 8787

let serverState: ServerState = 'OFFLINE'

let activeHostId: string | null = null
let activeHostName: string | null = null
let sessionId: string | null = null

let recoveryRequired = false

const minecraftHost = 'localhost'
const minecraftPort = 25565

const events: ServerEvent[] = []

/*
 * ============================================================
 * HTTP SERVER
 * ============================================================
 */

const httpServer = createServer(
  async (
    request: IncomingMessage,
    response: ServerResponse
  ) => {
    /*
     * CORS
     *
     * Required during local development because the Electron
     * renderer is running from localhost:5173.
     */
    response.setHeader(
      'Access-Control-Allow-Origin',
      '*'
    )

    response.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, OPTIONS'
    )

    response.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization'
    )

    response.setHeader(
      'Content-Type',
      'application/json'
    )

    /*
     * Handle CORS preflight requests.
     */
    if (request.method === 'OPTIONS') {
      response.writeHead(204)
      response.end()
      return
    }

    const url = new URL(
      request.url ?? '/',
      `http://localhost:${PORT}`
    )

    /*
     * --------------------------------------------------------
     * HEALTH
     * --------------------------------------------------------
     */

    if (
      request.method === 'GET' &&
      url.pathname === '/api/health'
    ) {
      sendJson(response, 200, {
        success: true,
        data: {
          status: 'ok'
        }
      })

      return
    }

    /*
     * --------------------------------------------------------
     * SERVER STATUS
     * --------------------------------------------------------
     */

    if (
      request.method === 'GET' &&
      url.pathname === '/api/status'
    ) {
      sendJson(response, 200, {
        success: true,
        data: getServerData()
      })

      return
    }

    /*
     * --------------------------------------------------------
     * MINECRAFT ENDPOINT
     * --------------------------------------------------------
     */

    if (
      request.method === 'GET' &&
      url.pathname === '/api/server/endpoint'
    ) {
      sendJson(response, 200, {
        success: true,
        data: {
          host: minecraftHost,
          port: minecraftPort
        }
      })

      return
    }

    /*
     * --------------------------------------------------------
     * START SESSION
     * --------------------------------------------------------
     */

    if (
      request.method === 'POST' &&
      url.pathname === '/api/sessions/start'
    ) {
      handleStart(response)
      return
    }

    /*
     * --------------------------------------------------------
     * STOP SESSION
     *
     * /api/sessions/:sessionId/stop
     * --------------------------------------------------------
     */

    if (
      request.method === 'POST' &&
      url.pathname.match(
        /^\/api\/sessions\/[^/]+\/stop$/
      )
    ) {
      const requestedSessionId =
        url.pathname.split('/')[3]

      handleStop(
        response,
        requestedSessionId
      )

      return
    }

    /*
     * --------------------------------------------------------
     * RECOVER SESSION
     *
     * /api/sessions/:sessionId/recover
     * --------------------------------------------------------
     */

    if (
      request.method === 'POST' &&
      url.pathname.match(
        /^\/api\/sessions\/[^/]+\/recover$/
      )
    ) {
      const requestedSessionId =
        url.pathname.split('/')[3]

      handleRecover(
        response,
        requestedSessionId
      )

      return
    }
    /*
    * --------------------------------------------------------
    * MOCK HOST DISCONNECT
    *
    * Development-only endpoint used to simulate the
    * Active Host disappearing unexpectedly.
    * --------------------------------------------------------
    */
    if (
    request.method === 'POST' &&
    url.pathname === '/api/mock/host-disconnect'
    ) {
    handleMockHostDisconnect(response)
    return
    }

    /*
     * --------------------------------------------------------
     * UNKNOWN ENDPOINT
     * --------------------------------------------------------
     */

    sendJson(response, 404, {
      success: false,
      error: 'Endpoint not found'
    })
  }
)

/*
 * ============================================================
 * WEBSOCKET SERVER
 * ============================================================
 */

const websocketServer = new WebSocketServer({
  server: httpServer,
  path: '/ws'
})

websocketServer.on(
  'connection',
  (socket) => {
    console.log('[WS] GUI connected')

    /*
     * Immediately send the current authoritative state
     * to the newly connected GUI.
     */
    socket.send(
      JSON.stringify({
        type: 'STATE_CHANGED',
        data: getServerData()
      })
    )

    socket.on('close', () => {
      console.log('[WS] GUI disconnected')
    })
  }
)

/*
 * ============================================================
 * START SERVER
 * ============================================================
 */

httpServer.listen(PORT, () => {
  console.log('')
  console.log('======================================')
  console.log(' Minecraft Server Mock Backend')
  console.log('======================================')
  console.log(`HTTP:      http://localhost:${PORT}`)
  console.log(`WebSocket: ws://localhost:${PORT}/ws`)
  console.log(`State:     ${serverState}`)
  console.log('======================================')
  console.log('')
})

/*
 * ============================================================
 * SERVER DATA
 * ============================================================
 */

function getServerData(): ServerData {
  return {
    serverState,

    activeHostId,

    activeHostName,

    sessionId,

    recoveryRequired,

    /*
     * The mock backend is always considered reachable.
     */
    piConnected: true,

    /*
     * Minecraft endpoint should only be exposed when
     * the Minecraft server is actually ONLINE.
     */
    minecraftHost:
      serverState === 'ONLINE'
        ? minecraftHost
        : null,

    minecraftPort:
      serverState === 'ONLINE'
        ? minecraftPort
        : null,

    events
  }
}

/*
 * ============================================================
 * HTTP RESPONSE HELPER
 * ============================================================
 */

function sendJson(
  response: ServerResponse,
  statusCode: number,
  data: unknown
): void {
  response.writeHead(statusCode)

  response.end(
    JSON.stringify(data)
  )
}

/*
 * ============================================================
 * EVENT SYSTEM
 * ============================================================
 */

function createEvent(
  type: string,
  message: string
): ServerEvent {
  const event: ServerEvent = {
    id: randomUUID(),

    type,

    message,

    timestamp:
      new Date().toISOString()
  }

  events.push(event)

  broadcast({
    type,
    data: event
  })

  return event
}

/*
 * ============================================================
 * WEBSOCKET BROADCAST
 * ============================================================
 */

function broadcast(message: unknown): void {
  const payload =
    JSON.stringify(message)

  websocketServer.clients.forEach(
    (client) => {
      if (
        client.readyState ===
        WebSocket.OPEN
      ) {
        client.send(payload)
      }
    }
  )
}

/*
 * ============================================================
 * STATE MANAGEMENT
 * ============================================================
 */

function changeState(
  state: ServerState
): void {
  serverState = state

  /*
   * Send the new authoritative state.
   */
  broadcast({
    type: 'STATE_CHANGED',
    data: getServerData()
  })

  /*
   * Also create a visible event for the event feed.
   */
  createEvent(
    'STATE_CHANGED',
    `Server state changed to ${state}`
  )

  console.log(
    `[STATE] ${state}`
  )
}

/*
 * ============================================================
 * START SESSION
 * ============================================================
 */

function handleStart(
  response: ServerResponse
): void {
  /*
   * The server can only be started from OFFLINE.
   */
  if (serverState !== 'OFFLINE') {
    sendJson(response, 409, {
      success: false,
      error:
        `Server cannot start while state is ${serverState}`
    })

    return
  }

  /*
   * Create a new session.
   */
  sessionId = randomUUID()

  /*
   * Assign the mock user as the Active Host.
   */
  activeHostId = 'mock-user-1'

  activeHostName = 'Mock User'

  recoveryRequired = false

  /*
   * Return the session ID immediately.
   */
  sendJson(response, 200, {
    success: true,
    data: {
      sessionId
    }
  })

  /*
   * Notify the GUI that the host connected.
   */
  createEvent(
    'HOST_CONNECTED',
    'Mock User became the Active Host'
  )

  /*
   * Server begins starting.
   */
  changeState('STARTING')

  /*
   * Simulated Minecraft startup logs.
   */

  setTimeout(() => {
    createEvent(
      'SERVER_LOG',
      'Starting Minecraft server...'
    )
  }, 1000)

  setTimeout(() => {
    createEvent(
      'SERVER_LOG',
      'Loading world...'
    )
  }, 2000)

  setTimeout(() => {
    createEvent(
      'SERVER_LOG',
      'Preparing spawn...'
    )
  }, 3000)

  /*
   * Server becomes ONLINE after 5 seconds.
   */
  setTimeout(() => {
    changeState('ONLINE')

    createEvent(
      'SERVER_LOG',
      'Done'
    )
  }, 5000)
}

/*
 * ============================================================
 * STOP SESSION
 * ============================================================
 */

function handleStop(
  response: ServerResponse,
  requestedSessionId: string
): void {
  /*
   * STOP is only valid while ONLINE.
   */
  if (serverState !== 'ONLINE') {
    sendJson(response, 409, {
      success: false,
      error:
        `Server cannot be stopped while state is ${serverState}`
    })

    return
  }

  /*
   * The requested session must match the current
   * Active Host session.
   */
  if (
    !sessionId ||
    requestedSessionId !== sessionId
  ) {
    sendJson(response, 403, {
      success: false,
      error:
        'Only the Active Host can stop the server'
    })

    return
  }

  /*
   * Accept the request.
   */
  sendJson(response, 200, {
    success: true
  })

  /*
   * Server begins stopping.
   */
  changeState('STOPPING')

  createEvent(
    'SERVER_LOG',
    'Saving world...'
  )

  /*
   * Simulate Minecraft shutdown and
   * Git synchronization.
   */
  setTimeout(() => {
    createEvent(
      'SERVER_LOG',
      'Stopping Minecraft server...'
    )

    createEvent(
      'GIT_SYNC_STARTED',
      'Git synchronization started'
    )

    changeState('SYNCING')
  }, 2000)

  /*
   * Synchronization completes.
   */
  setTimeout(() => {
    createEvent(
      'GIT_SYNC_COMPLETED',
      'Git synchronization completed'
    )

    /*
     * Only after successful synchronization
     * do we clear the Active Host/session.
     */
    activeHostId = null

    activeHostName = null

    sessionId = null

    changeState('OFFLINE')
  }, 5000)
}

/*
 * ============================================================
 * RECOVERY
 * ============================================================
 */

function handleRecover(
  response: ServerResponse,
  requestedSessionId: string
): void {
  /*
   * Recovery is only valid when the backend
   * has explicitly entered recovery-required state.
   */
  if (!recoveryRequired) {
    sendJson(response, 409, {
      success: false,
      error:
        'Recovery is not currently required'
    })

    return
  }

  /*
   * The recovery request must belong to the
   * current Active Host session.
   */
  if (
    !sessionId ||
    requestedSessionId !== sessionId
  ) {
    sendJson(response, 403, {
      success: false,
      error:
        'Only the Active Host can recover the server'
    })

    return
  }

  /*
   * Accept recovery.
   */
  sendJson(response, 200, {
    success: true
  })

  createEvent(
    'GIT_SYNC_STARTED',
    'Recovery synchronization started'
  )

  /*
   * Recovery performs synchronization.
   */
  changeState('SYNCING')

  setTimeout(() => {
    /*
     * Recovery completed successfully.
     */
    recoveryRequired = false

    createEvent(
      'GIT_SYNC_COMPLETED',
      'Recovery synchronization completed'
    )

    /*
     * Clear the session only after successful
     * recovery synchronization.
     */
    activeHostId = null

    activeHostName = null

    sessionId = null

    changeState('OFFLINE')
  }, 4000)
}
/*
 * ============================================================
 * MOCK ACTIVE HOST DISCONNECT
 * ============================================================
 *
 * Development/testing only.
 *
 * Simulates the Active Host suddenly disappearing while
 * the Minecraft server is ONLINE.
 */

function handleMockHostDisconnect(
  response: ServerResponse
): void {
  /*
   * The simulation only makes sense when the server
   * is currently ONLINE and has an Active Host.
   */
  if (
    serverState !== 'ONLINE' ||
    !sessionId ||
    !activeHostId
  ) {
    sendJson(response, 409, {
      success: false,
      error:
        'Active Host disconnect can only be simulated while the server is ONLINE'
    })

    return
  }

  /*
   * Accept the simulation request.
   */
  sendJson(response, 200, {
    success: true
  })

  /*
   * Notify the GUI that the Active Host disappeared.
   */
  createEvent(
    'HOST_DISCONNECTED',
    'Active Host disconnected unexpectedly'
  )

  /*
   * Lock the server and require recovery.
   */
  recoveryRequired = true

  changeState(
    'RECOVERY_REQUIRED'
  )

  console.log(
    '[RECOVERY] Active Host disconnected'
  )

  console.log(
    '[RECOVERY] Server locked'
  )
}