export type ServerState =
  | 'OFFLINE'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'
  | 'SYNCING'
  | 'RECOVERY_REQUIRED'
  | 'UNKNOWN'

export type ServerEventType =
  | 'STATE_CHANGED'
  | 'HOST_CONNECTED'
  | 'HOST_DISCONNECTED'
  | 'RECOVERY_REQUIRED'
  | 'GIT_SYNC_STARTED'
  | 'GIT_SYNC_COMPLETED'
  | 'GIT_SYNC_FAILED'
  | 'SERVER_LOG'
  | 'ERROR'

export interface ServerEvent {
  id: string
  type: ServerEventType
  message: string
  timestamp: string
}

export interface ServerData {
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