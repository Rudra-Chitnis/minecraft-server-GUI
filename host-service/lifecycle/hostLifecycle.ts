import {
  minecraftService,
  type MinecraftProcessState
} from '../minecraft/minecraftService'

import {
  pullRepository,
  pushRepository
} from '../git/gitService'

export type HostLifecycleState =
  | 'OFFLINE'
  | 'PULLING'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'
  | 'SYNCING'
  | 'ERROR'

export interface HostLifecycleHandlers {
  onStateChange?: (
    state: HostLifecycleState
  ) => void

  onLog?: (
    message: string
  ) => void

  onError?: (
    error: Error
  ) => void
}

export interface StartOptions {
  passphrase: string
}

export interface StopOptions {
  passphrase: string
  commitMessage: string
}

class HostLifecycle {
  private state:
    HostLifecycleState = 'OFFLINE'

  private handlers:
    HostLifecycleHandlers = {}

  private minecraftOnlineResolver:
    (() => void) | null = null

  private minecraftStoppedResolver:
    ((exitCode: number | null) => void) | null = null

  private minecraftStoppedRejecter:
    ((error: Error) => void) | null = null

  constructor() {
    minecraftService.configure({
      onStateChange: (
        state
      ) => {
        this.handleMinecraftState(
          state
        )
      },

      onLog: (
        message
      ) => {
        this.emitLog(
          `[MINECRAFT] ${message}`
        )
      },

      onReady: () => {
        this.emitLog(
          'Minecraft server is ready.'
        )

        this.minecraftOnlineResolver?.()

        this.minecraftOnlineResolver =
          null
      },

      onStopped: (
        exitCode
      ) => {
        this.emitLog(
          `Minecraft process exited with code ${
            exitCode ?? 'unknown'
          }.`
        )

        if (
          this.minecraftStoppedResolver
        ) {
          const resolver =
            this.minecraftStoppedResolver

          this.minecraftStoppedResolver =
            null

          this.minecraftStoppedRejecter =
            null

          resolver(
            exitCode
          )
        }
      },

      onError: (
        error
      ) => {
        this.emitError(
          error
        )

        if (
          this.minecraftStoppedRejecter
        ) {
          const rejecter =
            this.minecraftStoppedRejecter

          this.minecraftStoppedResolver =
            null

          this.minecraftStoppedRejecter =
            null

          rejecter(
            error
          )
        }
      }
    })
  }

  configure(
    handlers: HostLifecycleHandlers
  ): void {
    this.handlers =
      handlers
  }

  getState():
    HostLifecycleState {
    return this.state
  }

  isRunning(): boolean {
    return (
      minecraftService.isRunning()
    )
  }

  async start(
    options: StartOptions
  ): Promise<void> {
    if (
      this.state !== 'OFFLINE'
    ) {
      throw new Error(
        `Host cannot start while lifecycle state is ${this.state}.`
      )
    }

    this.setState(
      'PULLING'
    )

    this.emitLog(
      'Starting host lifecycle.'
    )

    this.emitLog(
      'Pulling latest Minecraft repository state...'
    )

    const pullResult =
      await pullRepository(
        options.passphrase
      )

    if (
      !pullResult.success
    ) {
      const error =
        new Error(
          pullResult.message
        )

      this.emitError(
        error
      )

      this.setState(
        'ERROR'
      )

      throw error
    }

    this.emitLog(
      pullResult.message
    )

    if (
      pullResult.localHead
    ) {
      this.emitLog(
        `Local HEAD: ${pullResult.localHead}`
      )
    }

    if (
      pullResult.remoteHead
    ) {
      this.emitLog(
        `Remote HEAD: ${pullResult.remoteHead}`
      )
    }

    this.setState(
      'STARTING'
    )

    this.emitLog(
      'Starting Minecraft server...'
    )

    this.minecraftOnlineResolver =
      null

    try {
      await minecraftService.start()

      await this.waitForMinecraftOnline()

      this.setState(
        'ONLINE'
      )

      this.emitLog(
        'Host lifecycle is ONLINE.'
      )
    } catch (error) {
      const normalizedError =
        this.normalizeError(
          error
        )

      this.emitError(
        normalizedError
      )

      this.setState(
        'ERROR'
      )

      throw normalizedError
    }
  }

  async stop(
    options: StopOptions
  ): Promise<void> {
    if (
      this.state !== 'ONLINE'
    ) {
      throw new Error(
        `Host cannot stop while lifecycle state is ${this.state}.`
      )
    }

    if (
      !minecraftService.isRunning()
    ) {
      throw new Error(
        'Minecraft server process is not running.'
      )
    }

    this.setState(
      'STOPPING'
    )

    this.emitLog(
      'Stopping Minecraft server...'
    )

    try {
      minecraftService.stop()

      const exitCode =
        await this.waitForMinecraftStopped()

      if (
        exitCode !== 0
      ) {
        const error =
          new Error(
            `Minecraft server exited with code ${
              exitCode ?? 'unknown'
            }.`
          )

        this.emitError(
          error
        )

        this.setState(
          'ERROR'
        )

        throw error
      }

      this.emitLog(
        'Minecraft server stopped cleanly.'
      )

      this.setState(
        'SYNCING'
      )

      this.emitLog(
        'Minecraft has fully stopped. Starting Git synchronization...'
      )

      const pushResult =
        await pushRepository(
          options.passphrase,
          options.commitMessage
        )

      if (
        !pushResult.success
      ) {
        const error =
          new Error(
            pushResult.message
          )

        this.emitError(
          error
        )

        this.setState(
          'ERROR'
        )

        throw error
      }

      this.emitLog(
        pushResult.message
      )

      if (
        pushResult.localHead
      ) {
        this.emitLog(
          `Local HEAD: ${pushResult.localHead}`
        )
      }

      if (
        pushResult.remoteHead
      ) {
        this.emitLog(
          `Remote HEAD: ${pushResult.remoteHead}`
        )
      }

      this.setState(
        'OFFLINE'
      )

      this.emitLog(
        'Host lifecycle is OFFLINE.'
      )
    } catch (error) {
      const normalizedError =
        this.normalizeError(
          error
        )

      if (
        this.state !== 'ERROR'
      ) {
        this.emitError(
          normalizedError
        )

        this.setState(
          'ERROR'
        )
      }

      throw normalizedError
    }
  }

  private waitForMinecraftOnline():
    Promise<void> {
    if (
      minecraftService.getState() ===
      'ONLINE'
    ) {
      return Promise.resolve()
    }

    return new Promise(
      (
        resolve,
        reject
      ) => {
        this.minecraftOnlineResolver =
          resolve

        const timeout =
          setTimeout(
            () => {
              this.minecraftOnlineResolver =
                null

              reject(
                new Error(
                  'Timed out waiting for Minecraft server to become ONLINE.'
                )
              )
            },
            120000
          )

        const originalResolver =
          this.minecraftOnlineResolver

        this.minecraftOnlineResolver =
          () => {
            clearTimeout(
              timeout
            )

            originalResolver?.()
          }
      }
    )
  }

  private waitForMinecraftStopped():
    Promise<number | null> {
    if (
      !minecraftService.isRunning()
    ) {
      return Promise.resolve(
        0
      )
    }

    return new Promise(
      (
        resolve,
        reject
      ) => {
        this.minecraftStoppedResolver =
          resolve

        this.minecraftStoppedRejecter =
          reject

        setTimeout(
          () => {
            if (
              this.minecraftStoppedResolver
            ) {
              this.minecraftStoppedResolver =
                null

              this.minecraftStoppedRejecter =
                null

              reject(
                new Error(
                  'Timed out waiting for Minecraft server to stop.'
                )
              )
            }
          },
          120000
        )
      }
    )
  }

  private handleMinecraftState(
    state: MinecraftProcessState
  ): void {
    this.emitLog(
      `Minecraft state: ${state}`
    )

    if (
      state === 'ONLINE'
    ) {
      this.setState(
        'ONLINE'
      )
    }

    if (
      state === 'STOPPING'
    ) {
      this.setState(
        'STOPPING'
      )
    }

    if (
      state === 'STOPPED'
    ) {
      this.emitLog(
        'Minecraft process is fully stopped.'
      )
    }
  }

  private setState(
    state: HostLifecycleState
  ): void {
    this.state =
      state

    this.handlers.onStateChange?.(
      state
    )
  }

  private emitLog(
    message: string
  ): void {
    this.handlers.onLog?.(
      message
    )
  }

  private emitError(
    error: Error
  ): void {
    this.handlers.onError?.(
      error
    )
  }

  private normalizeError(
    error: unknown
  ): Error {
    if (
      error instanceof Error
    ) {
      return error
    }

    return new Error(
      String(error)
    )
  }
}

export const hostLifecycle =
  new HostLifecycle()