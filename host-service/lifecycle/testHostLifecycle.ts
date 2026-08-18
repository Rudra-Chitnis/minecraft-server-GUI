import { createInterface } from 'node:readline'

import {
  hostLifecycle
} from './hostLifecycle'

const terminal =
  createInterface({
    input: process.stdin,
    output: process.stdout
  })

hostLifecycle.configure({
  onStateChange: (
    state
  ) => {
    console.log(
      `[HOST STATE] ${state}`
    )
  },

  onLog: (
    message
  ) => {
    console.log(
      `[HOST] ${message}`
    )
  },

  onError: (
    error
  ) => {
    console.error(
      `[HOST ERROR] ${error.message}`
    )
  }
})

function ask(
  question: string
): Promise<string> {
  return new Promise(
    (resolve) => {
      terminal.question(
        question,
        resolve
      )
    }
  )
}

async function main(): Promise<void> {
  console.log('')
  console.log(
    '======================================'
  )
  console.log(
    ' Minecraft Host Lifecycle Test'
  )
  console.log(
    '======================================'
  )
  console.log('')

  const passphrase =
    await ask(
      'Enter Git SSH passphrase: '
    )

  console.log('')

  await hostLifecycle.start({
    passphrase
  })

  console.log('')
  console.log(
    'Minecraft is ONLINE.'
  )
  console.log(
    'Type "stop" and press Enter to stop it.'
  )

  terminal.on(
    'line',
    async (input) => {
      const command =
        input.trim().toLowerCase()

      if (
        command !== 'stop'
      ) {
        console.log(
          'Type "stop" to stop the server.'
        )

        return
      }

      try {
        await hostLifecycle.stop({
          passphrase,
          commitMessage:
            'chore: synchronize Minecraft server state'
        })

        console.log('')
        console.log(
          '======================================'
        )
        console.log(
          ' HOST LIFECYCLE OFFLINE'
        )
        console.log(
          '======================================'
        )

        terminal.close()
        process.exit(0)
      } catch (error) {
        console.error('')

        console.error(
          '[LIFECYCLE ERROR]',
          error instanceof Error
            ? error.message
            : error
        )
      }
    }
  )
}

void main().catch(
  (error) => {
    console.error(
      '[LIFECYCLE START ERROR]',
      error instanceof Error
        ? error.message
        : error
    )

    terminal.close()

    process.exit(1)
  }
)