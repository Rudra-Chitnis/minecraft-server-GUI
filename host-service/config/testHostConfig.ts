import {
  getHostPlatform,
  getDefaultHostConfig,
  resolveJava
} from './hostConfig'

async function main(): Promise<void> {
  console.log(
    '======================================'
  )

  console.log(
    ' Minecraft Host Configuration Test'
  )

  console.log(
    '======================================'
  )

  console.log(
    `Platform: ${getHostPlatform()}`
  )

  const config =
    getDefaultHostConfig()

  console.log(
    `Minecraft Path: ${config.minecraftPath}`
  )

  console.log(
    `Required Java: ${config.javaVersion}`
  )

  console.log(
    `Memory: ${config.minimumMemory} - ${config.maximumMemory}`
  )

  console.log('')
  console.log(
    'Discovering Java...'
  )

  const javaPath =
    await resolveJava(
      config.javaPath
    )

  console.log(
    `Java Found: ${javaPath}`
  )

  console.log('')
  console.log(
    'Host configuration is valid.'
  )
}

void main().catch((error) => {
  console.error('')
  console.error(
    'Host configuration validation failed.'
  )

  console.error(
    error instanceof Error
      ? error.message
      : error
  )

  process.exit(1)
})