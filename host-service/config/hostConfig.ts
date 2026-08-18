import {
  existsSync
} from 'node:fs'

import {
  execFile
} from 'node:child_process'

import {
  promisify
} from 'node:util'

import {
  platform
} from 'node:process'

const execFileAsync =
  promisify(execFile)

export type HostPlatform =
  | 'windows'
  | 'linux'
  | 'macos'
  | 'unknown'

export interface HostConfig {
  minecraftPath: string
  javaPath: string | null
  javaVersion: number
  minimumMemory: string
  maximumMemory: string
}

const DEFAULT_MINECRAFT_PATH =
  'D:\\minecraft-server'

const DEFAULT_JAVA_VERSION = 21

const DEFAULT_MINIMUM_MEMORY =
  '10G'

const DEFAULT_MAXIMUM_MEMORY =
  '12G'

export function getHostPlatform():
  HostPlatform {
  switch (platform) {
    case 'win32':
      return 'windows'

    case 'linux':
      return 'linux'

    case 'darwin':
      return 'macos'

    default:
      return 'unknown'
  }
}

export function getDefaultHostConfig():
  HostConfig {
  return {
    minecraftPath:
      DEFAULT_MINECRAFT_PATH,

    javaPath:
      null,

    javaVersion:
      DEFAULT_JAVA_VERSION,

    minimumMemory:
      DEFAULT_MINIMUM_MEMORY,

    maximumMemory:
      DEFAULT_MAXIMUM_MEMORY
  }
}

export async function
discoverJava(): Promise<string | null> {
  /*
   * First check JAVA_HOME.
   */
  const javaHome =
    process.env.JAVA_HOME

  if (javaHome) {
    const javaExecutable =
      process.platform === 'win32'
        ? `${javaHome}\\bin\\java.exe`
        : `${javaHome}/bin/java`

    if (
      existsSync(
        javaExecutable
      )
    ) {
      return javaExecutable
    }
  }

  /*
   * Then ask the operating system
   * to locate java from PATH.
   */
  try {
    const command =
      process.platform === 'win32'
        ? 'where.exe'
        : 'which'

    const result =
      await execFileAsync(
        command,
        ['java']
      )

    const firstPath =
      result.stdout
        .split(/\r?\n/)
        .map(
          (line) => line.trim()
        )
        .find(Boolean)

    if (firstPath) {
      return firstPath
    }
  } catch {
    /*
     * Java was not found.
     */
  }

  return null
}

export async function
validateJava(
  javaPath: string
): Promise<boolean> {
  try {
    const result =
      await execFileAsync(
        javaPath,
        ['-version']
      )

    const output =
      `${result.stdout}\n${result.stderr}`

    const match =
      output.match(
        /version\s+"(\d+)/
      )

    if (!match) {
      return false
    }

    const version =
      Number(match[1])

    return (
      version ===
      DEFAULT_JAVA_VERSION
    )
  } catch {
    return false
  }
}

export async function
resolveJava(
  configuredPath:
    string | null
): Promise<string> {
  /*
   * Prefer an explicitly configured
   * Java executable.
   */
  if (
    configuredPath &&
    existsSync(configuredPath)
  ) {
    const valid =
      await validateJava(
        configuredPath
      )

    if (valid) {
      return configuredPath
    }

    throw new Error(
      `Configured Java executable is not Java ${DEFAULT_JAVA_VERSION}: ${configuredPath}`
    )
  }

  /*
   * Otherwise discover Java from
   * JAVA_HOME or PATH.
   */
  const discovered =
    await discoverJava()

  if (!discovered) {
    throw new Error(
      `Java ${DEFAULT_JAVA_VERSION} was not found. Install Java ${DEFAULT_JAVA_VERSION} or configure its executable path.`
    )
  }

  const valid =
    await validateJava(
      discovered
    )

  if (!valid) {
    throw new Error(
      `Java ${DEFAULT_JAVA_VERSION} is required, but the discovered Java executable is not compatible: ${discovered}`
    )
  }

  return discovered
}