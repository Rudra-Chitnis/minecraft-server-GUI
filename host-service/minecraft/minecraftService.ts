import {
  spawn,
  type ChildProcessWithoutNullStreams
} from 'node:child_process'

import { existsSync } from 'node:fs'
import { join } from 'node:path'

import {
  getDefaultHostConfig,
  getHostPlatform,
  resolveJava,
  type HostConfig
} from '../config/hostConfig'

export type MinecraftProcessState =
  | 'STOPPED'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'

export interface MinecraftServiceHandlers {
  onStateChange?: (
    state: MinecraftProcessState
  ) => void

  onLog?: (
    message: string
  ) => void

  onReady?: () => void

  onStopped?: (
    exitCode: number | null
  ) => void

  onError?: (
    error: Error
  ) => void
}

class MinecraftService {
  private process:
    ChildProcessWithoutNullStreams | null = null

  private state:
    MinecraftProcessState = 'STOPPED'

  private handlers:
    MinecraftServiceHandlers = {}

  private config:
    HostConfig = getDefaultHostConfig()

  configure(
    handlers: MinecraftServiceHandlers
  ): void {
    this.handlers = handlers
  }

  setConfig(
    config: Partial<HostConfig>
  ): void {
    this.config = {
      ...this.config,
      ...config
    }
  }

  getState(): MinecraftProcessState {
    return this.state
  }

  isRunning(): boolean {
    return this.process !== null
  }

  async start(): Promise<void> {
    if (this.process) {
      throw new Error(
        'Minecraft server process is already running.'
      )
    }

    if (
      !existsSync(
        this.config.minecraftPath
      )
    ) {
      throw new Error(
        `Minecraft server directory was not found: ${this.config.minecraftPath}`
      )
    }

    const javaPath =
      await resolveJava(
        this.config.javaPath
      )

    const currentPlatform =
      getHostPlatform()

    const argumentFile =
      this.getArgumentFile(
        currentPlatform
      )

    if (
      !existsSync(argumentFile)
    ) {
      throw new Error(
        `NeoForge argument file was not found: ${argumentFile}`
      )
    }

    const userJvmArguments =
      join(
        this.config.minecraftPath,
        'user_jvm_args.txt'
      )

    if (
      !existsSync(
        userJvmArguments
      )
    ) {
      throw new Error(
        `Minecraft JVM argument file was not found: ${userJvmArguments}`
      )
    }

    const javaArguments = [
      `-Xms${this.config.minimumMemory}`,
      `-Xmx${this.config.maximumMemory}`,
      '@user_jvm_args.txt',
      `@${this.getRelativeArgumentFile(
        argumentFile
      )}`,
      'nogui'
    ]

    this.setState(
      'STARTING'
    )

    this.emitLog(
      `Starting Minecraft with Java: ${javaPath}`
    )

    this.emitLog(
      `Minecraft directory: ${this.config.minecraftPath}`
    )

    this.emitLog(
      `Platform: ${currentPlatform}`
    )

    this.emitLog(
      `Memory: ${this.config.minimumMemory} - ${this.config.maximumMemory}`
    )

    const child =
      spawn(
        javaPath,
        javaArguments,
        {
          cwd:
            this.config.minecraftPath,

          windowsHide: true,

          stdio: [
            'pipe',
            'pipe',
            'pipe'
          ]
        }
      )

    this.process = child

    child.stdout.setEncoding(
      'utf8'
    )

    child.stderr.setEncoding(
      'utf8'
    )

    child.stdout.on(
      'data',
      (data: string) => {
        this.handleOutput(data)
      }
    )

    child.stderr.on(
      'data',
      (data: string) => {
        this.handleOutput(data)
      }
    )

    child.on(
      'error',
      (error) => {
        this.emitLog(
          `Minecraft process error: ${error.message}`
        )

        this.handlers.onError?.(
          error
        )

        this.process = null

        this.setState(
          'STOPPED'
        )
      }
    )

    child.on(
      'close',
      (exitCode) => {
        this.emitLog(
          `Minecraft process exited with code ${
            exitCode ?? 'unknown'
          }.`
        )

        this.process = null

        this.setState(
          'STOPPED'
        )

        this.handlers.onStopped?.(
          exitCode
        )
      }
    )
  }

  stop(): void {
    const process =
      this.process

    if (!process) {
      throw new Error(
        'Minecraft server is not currently running.'
      )
    }

    if (
      this.state === 'STOPPING'
    ) {
      return
    }

    this.setState(
      'STOPPING'
    )

    this.emitLog(
      'Sending stop command to Minecraft server...'
    )

    if (
      process.stdin.destroyed
    ) {
      const error =
        new Error(
          'Minecraft process stdin is already closed.'
        )

      this.handlers.onError?.(
        error
      )

      return
    }

    process.stdin.write(
      'stop\r\n',
      'utf8',
      (error) => {
        if (error) {
          const normalizedError =
            error instanceof Error
              ? error
              : new Error(
                  'Failed to send stop command to Minecraft server.'
                )

          this.emitLog(
            `Failed to send stop command: ${normalizedError.message}`
          )

          this.handlers.onError?.(
            normalizedError
          )

          return
        }

        this.emitLog(
          'Stop command sent to Minecraft server.'
        )
      }
    )
  }

  private getArgumentFile(
    currentPlatform:
      ReturnType<typeof getHostPlatform>
  ): string {
    const relativePath =
      currentPlatform === 'windows'
        ? 'libraries\\net\\neoforged\\neoforge\\21.1.248\\win_args.txt'
        : 'libraries/net/neoforged/neoforge/21.1.248/unix_args.txt'

    return join(
      this.config.minecraftPath,
      relativePath
    )
  }

  private getRelativeArgumentFile(
    argumentFile: string
  ): string {
    const relative =
      argumentFile.replace(
        `${this.config.minecraftPath}\\`,
        ''
      )

    return relative.replace(
      /\\/g,
      '/'
    )
  }

  private handleOutput(
    output: string
  ): void {
    const lines =
      output
        .split(/\r?\n/)
        .map(
          (line) => line.trim()
        )
        .filter(Boolean)

    for (const line of lines) {
      this.emitLog(
        line
      )

      if (
        this.state === 'STARTING' &&
        this.isReadyMessage(line)
      ) {
        this.setState(
          'ONLINE'
        )

        this.handlers.onReady?.()
      }
    }
  }

  private isReadyMessage(
    line: string
  ): boolean {
    return (
      /Done \(/i.test(line) ||
      /For help, type "help"/i.test(
        line
      )
    )
  }

  private emitLog(
    message: string
  ): void {
    this.handlers.onLog?.(
      message
    )
  }

  private setState(
    state:
      MinecraftProcessState
  ): void {
    this.state = state

    this.handlers.onStateChange?.(
      state
    )
  }
}

export const minecraftService =
  new MinecraftService()