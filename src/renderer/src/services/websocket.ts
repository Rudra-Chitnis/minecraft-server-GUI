import type {
  ServerData,
  ServerEvent
} from '../types/server'

const WEBSOCKET_URL =
  'ws://localhost:8787/ws'

const RECONNECT_DELAY = 2000

export type WebSocketStatus =
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DISCONNECTED'

export interface WebSocketHandlers {
  onStateChanged: (
    data: ServerData
  ) => void

  onEvent: (
    event: ServerEvent
  ) => void

  onStatusChange: (
    status: WebSocketStatus
  ) => void

  onError: (
    error: Error
  ) => void
}

interface WebSocketMessage {
  type: string
  data?: ServerData | ServerEvent
}

const EVENT_TYPES = [
  'HOST_CONNECTED',
  'HOST_DISCONNECTED',
  'RECOVERY_REQUIRED',
  'GIT_SYNC_STARTED',
  'GIT_SYNC_COMPLETED',
  'GIT_SYNC_FAILED',
  'SERVER_LOG',
  'ERROR'
]

export class ServerWebSocket {
  private socket: WebSocket | null = null

  private handlers: WebSocketHandlers

  private reconnectTimer:
    ReturnType<typeof setTimeout> | null = null

  private shouldReconnect = false

  private connectionId = 0

  constructor(
    handlers: WebSocketHandlers
  ) {
    this.handlers = handlers
  }

  connect(): void {
    /*
     * The connection is now intended to stay alive.
     *
     * If the backend temporarily disappears, we will
     * automatically attempt to reconnect.
     */
    this.shouldReconnect = true

    this.clearReconnectTimer()

    /*
     * Close any previous socket before creating
     * a new connection.
     */
    this.closeCurrentSocket()

    this.handlers.onStatusChange(
      'CONNECTING'
    )

    const connectionId =
      ++this.connectionId

    const socket =
      new WebSocket(WEBSOCKET_URL)

    this.socket = socket

    socket.onopen = () => {
      /*
       * Ignore events from an obsolete socket.
       */
      if (
        connectionId !==
        this.connectionId
      ) {
        return
      }

      console.log(
        '[WS] Connected to server'
      )

      this.handlers.onStatusChange(
        'CONNECTED'
      )
    }

    socket.onmessage = (
      message
    ) => {
      /*
       * Ignore messages from an obsolete socket.
       */
      if (
        connectionId !==
        this.connectionId
      ) {
        return
      }

      try {
        const parsed =
          JSON.parse(
            message.data
          ) as WebSocketMessage

        /*
         * ----------------------------------------------------
         * SERVER STATE
         * ----------------------------------------------------
         */

        if (
          parsed.type ===
          'STATE_CHANGED'
        ) {
          if (
            parsed.data
          ) {
            this.handlers.onStateChanged(
              parsed.data as ServerData
            )
          }

          return
        }

        /*
         * ----------------------------------------------------
         * SERVER EVENTS
         * ----------------------------------------------------
         */

        if (
          EVENT_TYPES.includes(
            parsed.type
          )
        ) {
          if (
            parsed.data
          ) {
            this.handlers.onEvent(
              parsed.data as ServerEvent
            )
          }

          return
        }

        /*
         * Unknown message types are ignored.
         */
        console.warn(
          '[WS] Unknown message type:',
          parsed.type
        )
      } catch (error) {
        console.error(
          '[WS] Invalid message:',
          error
        )

        this.handlers.onError(
          new Error(
            'Received invalid WebSocket message'
          )
        )
      }
    }

    socket.onerror = () => {
      /*
       * onerror is usually followed by onclose.
       * We report the error here but allow onclose
       * to handle reconnection.
       */
      if (
        connectionId !==
        this.connectionId
      ) {
        return
      }

      this.handlers.onError(
        new Error(
          'WebSocket connection failed'
        )
      )
    }

    socket.onclose = () => {
      /*
       * Never allow an old socket to modify
       * the state of the current socket.
       */
      if (
        connectionId !==
        this.connectionId
      ) {
        return
      }

      console.log(
        '[WS] Connection closed'
      )

      this.socket = null

      this.handlers.onStatusChange(
        'DISCONNECTED'
      )

      /*
       * Reconnect only if disconnect() was
       * not explicitly called.
       */
      if (
        this.shouldReconnect
      ) {
        this.scheduleReconnect()
      }
    }
  }

  disconnect(): void {
    /*
     * Explicit disconnect means:
     *
     * DO NOT reconnect.
     */
    this.shouldReconnect = false

    this.clearReconnectTimer()

    /*
     * Invalidate the current socket.
     */
    this.connectionId++

    this.closeCurrentSocket()

    this.handlers.onStatusChange(
      'DISCONNECTED'
    )
  }

  private closeCurrentSocket(): void {
    if (!this.socket) {
      return
    }

    const socket =
      this.socket

    this.socket = null

    /*
     * Remove handlers first so the old socket
     * cannot affect our current connection state.
     */
    socket.onopen = null
    socket.onmessage = null
    socket.onerror = null
    socket.onclose = null

    if (
      socket.readyState ===
        WebSocket.OPEN ||
      socket.readyState ===
        WebSocket.CONNECTING
    ) {
      socket.close()
    }
  }

  private scheduleReconnect(): void {
    if (
      !this.shouldReconnect ||
      this.reconnectTimer !== null
    ) {
      return
    }

    console.log(
      `[WS] Reconnecting in ${RECONNECT_DELAY}ms`
    )

    this.reconnectTimer =
      setTimeout(() => {
        this.reconnectTimer = null

        if (
          this.shouldReconnect
        ) {
          this.connect()
        }
      }, RECONNECT_DELAY)
  }

  private clearReconnectTimer(): void {
    if (
      this.reconnectTimer === null
    ) {
      return
    }

    clearTimeout(
      this.reconnectTimer
    )

    this.reconnectTimer = null
  }
}