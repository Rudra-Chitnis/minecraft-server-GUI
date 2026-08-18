import { create } from 'zustand'
import type {
  ServerData,
  ServerEvent,
  ServerState
} from '../types/server'

const MAX_EVENTS = 100

interface ServerStore extends ServerData {
  setServerState: (
    state: ServerState
  ) => void

  setActiveHost: (
    id: string | null,
    name: string | null
  ) => void

  setSessionId: (
    sessionId: string | null
  ) => void

  setRecoveryRequired: (
    required: boolean
  ) => void

  setPiConnected: (
    connected: boolean
  ) => void

  setMinecraftEndpoint: (
    host: string | null,
    port: number | null
  ) => void

  addEvent: (
    event: ServerEvent
  ) => void

  clearEvents: () => void

  applyServerData: (
    data: ServerData
  ) => void
}

export const useServerStore =
  create<ServerStore>((set) => ({
    /*
     * --------------------------------------------------------
     * INITIAL STATE
     * --------------------------------------------------------
     */

    serverState: 'UNKNOWN',

    activeHostId: null,

    activeHostName: null,

    sessionId: null,

    recoveryRequired: false,

    piConnected: false,

    minecraftHost: null,

    minecraftPort: null,

    events: [],

    /*
     * --------------------------------------------------------
     * SERVER STATE
     * --------------------------------------------------------
     */

    setServerState: (
      state
    ) => {
      set({
        serverState: state
      })
    },

    /*
     * --------------------------------------------------------
     * ACTIVE HOST
     * --------------------------------------------------------
     */

    setActiveHost: (
      id,
      name
    ) => {
      set({
        activeHostId: id,
        activeHostName: name
      })
    },

    /*
     * --------------------------------------------------------
     * SESSION
     * --------------------------------------------------------
     */

    setSessionId: (
      sessionId
    ) => {
      set({
        sessionId
      })
    },

    /*
     * --------------------------------------------------------
     * RECOVERY
     * --------------------------------------------------------
     */

    setRecoveryRequired: (
      required
    ) => {
      set({
        recoveryRequired:
          required
      })
    },

    /*
     * --------------------------------------------------------
     * PI CONNECTION
     * --------------------------------------------------------
     */

    setPiConnected: (
      connected
    ) => {
      set({
        piConnected:
          connected
      })
    },

    /*
     * --------------------------------------------------------
     * MINECRAFT ENDPOINT
     * --------------------------------------------------------
     */

    setMinecraftEndpoint: (
      host,
      port
    ) => {
      set({
        minecraftHost: host,
        minecraftPort: port
      })
    },

    /*
     * --------------------------------------------------------
     * EVENTS
     * --------------------------------------------------------
     */

    addEvent: (
      event
    ) => {
      set((state) => {
        const updatedEvents = [
          ...state.events,
          event
        ]

        return {
          events:
            updatedEvents.slice(
              -MAX_EVENTS
            )
        }
      })
    },

    clearEvents: () => {
      set({
        events: []
      })
    },

    /*
     * --------------------------------------------------------
     * COMPLETE SERVER SNAPSHOT
     * --------------------------------------------------------
     *
     * This is the most important function in the store.
     *
     * The backend sends the authoritative ServerData object,
     * and we replace the corresponding local state with it.
     */

    applyServerData: (
      data
    ) => {
      set({
        serverState:
          data.serverState,

        activeHostId:
          data.activeHostId,

        activeHostName:
          data.activeHostName,

        sessionId:
          data.sessionId,

        recoveryRequired:
          data.recoveryRequired,

        piConnected:
          data.piConnected,

        minecraftHost:
          data.minecraftHost,

        minecraftPort:
          data.minecraftPort,

        events:
          data.events.slice(
            -MAX_EVENTS
          )
      })
    }
  }))