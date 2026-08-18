import {
  contextBridge,
  ipcRenderer
} from 'electron'

import {
  electronAPI
} from '@electron-toolkit/preload'

interface GitSyncResult {
  success: boolean
  message: string
  localHead?: string
  remoteHead?: string
}

type MinecraftProcessState =
  | 'STOPPED'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'

interface MinecraftResult {
  success: boolean
  message: string
  state: MinecraftProcessState
}

const gitApi = {
  pull: (
    passphrase: string
  ): Promise<GitSyncResult> => {
    return ipcRenderer.invoke(
      'git:pull',
      passphrase
    )
  },

  push: (
    passphrase: string,
    commitMessage: string
  ): Promise<GitSyncResult> => {
    return ipcRenderer.invoke(
      'git:push',
      {
        passphrase,
        commitMessage
      }
    )
  }
}

const minecraftApi = {
  start: (): Promise<MinecraftResult> => {
    return ipcRenderer.invoke(
      'minecraft:start'
    )
  },

  stop: (): Promise<MinecraftResult> => {
    return ipcRenderer.invoke(
      'minecraft:stop'
    )
  },

  getState: (): Promise<MinecraftResult> => {
    return ipcRenderer.invoke(
      'minecraft:state'
    )
  },

  onStateChanged: (
    callback: (
      state: MinecraftProcessState
    ) => void
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      state: MinecraftProcessState
    ) => {
      callback(state)
    }

    ipcRenderer.on(
      'minecraft:state-changed',
      listener
    )

    return () => {
      ipcRenderer.removeListener(
        'minecraft:state-changed',
        listener
      )
    }
  },

  onLog: (
    callback: (
      message: string
    ) => void
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      message: string
    ) => {
      callback(message)
    }

    ipcRenderer.on(
      'minecraft:log',
      listener
    )

    return () => {
      ipcRenderer.removeListener(
        'minecraft:log',
        listener
      )
    }
  },

  onReady: (
    callback: () => void
  ): (() => void) => {
    const listener = () => {
      callback()
    }

    ipcRenderer.on(
      'minecraft:ready',
      listener
    )

    return () => {
      ipcRenderer.removeListener(
        'minecraft:ready',
        listener
      )
    }
  },

  onStopped: (
    callback: (
      exitCode: number | null
    ) => void
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      exitCode: number | null
    ) => {
      callback(exitCode)
    }

    ipcRenderer.on(
      'minecraft:stopped',
      listener
    )

    return () => {
      ipcRenderer.removeListener(
        'minecraft:stopped',
        listener
      )
    }
  },

  onError: (
    callback: (
      message: string
    ) => void
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      message: string
    ) => {
      callback(message)
    }

    ipcRenderer.on(
      'minecraft:error',
      listener
    )

    return () => {
      ipcRenderer.removeListener(
        'minecraft:error',
        listener
      )
    }
  }
}

const api = {
  git: gitApi,
  minecraft: minecraftApi
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld(
    'electron',
    electronAPI
  )

  contextBridge.exposeInMainWorld(
    'api',
    api
  )
} else {
  // @ts-ignore
  window.electron = electronAPI

  // @ts-ignore
  window.api = api
}