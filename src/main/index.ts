import {
  app,
  shell,
  BrowserWindow,
  ipcMain
} from 'electron'
import { join } from 'path'
import {
  electronApp,
  optimizer,
  is
} from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

import {
  pullRepository,
  pushRepository
} from '../../host-service/git/gitService'

import {
  minecraftService
} from '../../host-service/minecraft/minecraftService'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,

    ...(process.platform === 'linux'
      ? { icon }
      : {}),

    webPreferences: {
      preload: join(
        __dirname,
        '../preload/index.js'
      ),

      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler(
    (details) => {
      shell.openExternal(details.url)

      return {
        action: 'deny'
      }
    }
  )

  if (
    is.dev &&
    process.env['ELECTRON_RENDERER_URL']
  ) {
    mainWindow.loadURL(
      process.env['ELECTRON_RENDERER_URL']
    )
  } else {
    mainWindow.loadFile(
      join(
        __dirname,
        '../renderer/index.html'
      )
    )
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId(
    'com.electron'
  )

  app.on(
    'browser-window-created',
    (_, window) => {
      optimizer.watchWindowShortcuts(
        window
      )
    }
  )

  /*
   * ==================================================
   * GIT PULL
   * ==================================================
   */

  ipcMain.handle(
    'git:pull',
    async (_, passphrase: string) => {
      if (
        typeof passphrase !== 'string' ||
        passphrase.length === 0
      ) {
        return {
          success: false,
          message:
            'Git passphrase is required.'
        }
      }

      try {
        return await pullRepository(
          passphrase
        )
      } catch (error) {
        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : 'Git pull failed.'
        }
      }
    }
  )

  /*
   * ==================================================
   * GIT PUSH
   * ==================================================
   */

  ipcMain.handle(
    'git:push',
    async (
      _,
      payload: {
        passphrase: string
        commitMessage: string
      }
    ) => {
      if (
        !payload ||
        typeof payload.passphrase !==
          'string' ||
        payload.passphrase.length === 0
      ) {
        return {
          success: false,
          message:
            'Git passphrase is required.'
        }
      }

      if (
        typeof payload.commitMessage !==
          'string' ||
        payload.commitMessage.trim()
          .length === 0
      ) {
        return {
          success: false,
          message:
            'Commit message is required.'
        }
      }

      try {
        return await pushRepository(
          payload.passphrase,
          payload.commitMessage.trim()
        )
      } catch (error) {
        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : 'Git push failed.'
        }
      }
    }
  )

  /*
   * ==================================================
   * MINECRAFT START
   * ==================================================
   */

  ipcMain.handle(
    'minecraft:start',
    async () => {
      try {
        await minecraftService.start()

        return {
          success: true,
          message:
            'Minecraft server start initiated.',
          state:
            minecraftService.getState()
        }
      } catch (error) {
        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : 'Minecraft server failed to start.',
          state:
            minecraftService.getState()
        }
      }
    }
  )

  /*
   * ==================================================
   * MINECRAFT STOP
   * ==================================================
   */

  ipcMain.handle(
    'minecraft:stop',
    async () => {
      try {
        minecraftService.stop()

        return {
          success: true,
          message:
            'Minecraft server stop initiated.',
          state:
            minecraftService.getState()
        }
      } catch (error) {
        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : 'Minecraft server failed to stop.',
          state:
            minecraftService.getState()
        }
      }
    }
  )

  /*
   * ==================================================
   * MINECRAFT STATE
   * ==================================================
   */

  ipcMain.handle(
    'minecraft:state',
    async () => {
      return {
        success: true,
        state:
          minecraftService.getState()
      }
    }
  )

  /*
   * ==================================================
   * MINECRAFT EVENTS
   * ==================================================
   *
   * Forward Minecraft process events to the renderer.
   */

  minecraftService.configure({
    onStateChange: (state) => {
      BrowserWindow
        .getAllWindows()
        .forEach((window) => {
          window.webContents.send(
            'minecraft:state-changed',
            state
          )
        })
    },

    onLog: (message) => {
      BrowserWindow
        .getAllWindows()
        .forEach((window) => {
          window.webContents.send(
            'minecraft:log',
            message
          )
        })
    },

    onReady: () => {
      BrowserWindow
        .getAllWindows()
        .forEach((window) => {
          window.webContents.send(
            'minecraft:ready'
          )
        })
    },

    onStopped: (exitCode) => {
      BrowserWindow
        .getAllWindows()
        .forEach((window) => {
          window.webContents.send(
            'minecraft:stopped',
            exitCode
          )
        })
    },

    onError: (error) => {
      BrowserWindow
        .getAllWindows()
        .forEach((window) => {
          window.webContents.send(
            'minecraft:error',
            error.message
          )
        })
    }
  })

  createWindow()

  app.on('activate', () => {
    if (
      BrowserWindow.getAllWindows()
        .length === 0
    ) {
      createWindow()
    }
  })
})

app.on(
  'window-all-closed',
  () => {
    if (
      process.platform !== 'darwin'
    ) {
      app.quit()
    }
  }
)