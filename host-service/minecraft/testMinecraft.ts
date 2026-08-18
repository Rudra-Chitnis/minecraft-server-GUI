import { createInterface } from 'node:readline'

import {
  minecraftService
} from './minecraftService'

minecraftService.configure({
  onStateChange: (state) => {
    console.log(
      `[MINECRAFT STATE] ${state}`
    )
  },

  onLog: (message) => {
    console.log(
      `[MINECRAFT] ${message}`
    )
  },

  onReady: () => {
    console.log('')
    console.log(
      '======================================'
    )
    console.log(
      ' MINECRAFT SERVER IS ONLINE'
    )
    console.log(
      '======================================'
    )
    console.log('')
    console.log(
      'Type "stop" and press Enter to stop the server.'
    )
  },

  onStopped: (exitCode) => {
    console.log('')
    console.log(
      '======================================'
    )
    console.log(
      ' MINECRAFT SERVER STOPPED'
    )
    console.log(
      ` Exit code: ${exitCode ?? 'unknown'}`
    )
    console.log(
      '======================================'
    )

    terminal.close()

    process.exit(
      exitCode ?? 0
    )
  },

  onError: (error) => {
    console.error(
      `[MINECRAFT ERROR] ${error.message}`
    )
  }
})

const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true
})

terminal.on(
  'line',
  (input) => {
    const command =
      input.trim().toLowerCase()

    console.log(
      `[TEST] Command received: ${command}`
    )

    if (command === 'stop') {
      if (
        minecraftService.getState() !==
        'ONLINE'
      ) {
        console.log(
          `[MINECRAFT] Cannot stop server while state is ${minecraftService.getState()}`
        )

        return
      }

      console.log(
        '[TEST] Calling minecraftService.stop()...'
      )

      try {
        minecraftService.stop()
      } catch (error) {
        console.error(
          '[MINECRAFT STOP ERROR]',
          error
        )
      }

      return
    }

    if (command === 'status') {
      console.log(
        `[MINECRAFT] Current state: ${minecraftService.getState()}`
      )

      return
    }

    console.log(
      '[MINECRAFT] Available commands: stop, status'
    )
  }
)

async function main(): Promise<void> {
  console.log(
    '======================================'
  )

  console.log(
    ' Real Minecraft Host Test'
  )

  console.log(
    '======================================'
  )

  console.log(
    'Starting real Minecraft server...'
  )

  await minecraftService.start()

  console.log('')
  console.log(
    'Waiting for Minecraft server...'
  )
}

void main().catch((error) => {
  console.error('')
  console.error(
    '[MINECRAFT START ERROR]'
  )

  console.error(
    error instanceof Error
      ? error.message
      : error
  )

  process.exit(1)
})