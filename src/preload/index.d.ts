export interface GitSyncResult {
  success: boolean
  message: string
  localHead?: string
  remoteHead?: string
}

export type MinecraftProcessState =
  | 'STOPPED'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'

export interface MinecraftResult {
  success: boolean
  message: string
  state: MinecraftProcessState
}

export interface GitApi {
  pull: (
    passphrase: string
  ) => Promise<GitSyncResult>

  push: (
    passphrase: string,
    commitMessage: string
  ) => Promise<GitSyncResult>
}

export interface MinecraftApi {
  start: () => Promise<MinecraftResult>

  stop: () => Promise<MinecraftResult>

  getState: () => Promise<MinecraftResult>

  onStateChanged: (
    callback: (
      state: MinecraftProcessState
    ) => void
  ) => () => void

  onLog: (
    callback: (
      message: string
    ) => void
  ) => () => void

  onReady: (
    callback: () => void
  ) => () => void

  onStopped: (
    callback: (
      exitCode: number | null
    ) => void
  ) => () => void

  onError: (
    callback: (
      message: string
    ) => void
  ) => () => void
}

declare global {
  interface Window {
    electron: typeof import('@electron-toolkit/preload').electronAPI

    api: {
      git: GitApi
      minecraft: MinecraftApi
    }
  }
}