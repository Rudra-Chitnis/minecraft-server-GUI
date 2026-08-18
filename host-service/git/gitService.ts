import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import type {
  GitCommandResult,
  GitRepositoryStatus,
  GitSyncResult
} from './gitTypes'

const execFileAsync = promisify(execFile)

const REPOSITORY_PATH =
  'D:\\minecraft-server'

const REMOTE_NAME = 'origin'
const REMOTE_BRANCH = 'main'

const ASKPASS_PATH =
  'D:\\Minecraft\\minecraft-server-gui\\host-service\\git\\askpass.cmd'

let gitOperationRunning = false

async function runGit(
  args: string[],
  passphrase?: string
): Promise<GitCommandResult> {
  try {
    const environment = {
      ...process.env,

      /*
       * Tell OpenSSH to use our askpass helper.
       */
      SSH_ASKPASS: ASKPASS_PATH,

      /*
       * Force OpenSSH to use askpass rather than
       * waiting for an interactive terminal.
       */
      SSH_ASKPASS_REQUIRE: 'force',

      /*
       * The passphrase exists only in this child
       * process environment.
       */
      MINECRAFT_GIT_PASSPHRASE:
        passphrase ?? ''
    }

    const result =
      await execFileAsync(
        'git',
        args,
        {
          cwd: REPOSITORY_PATH,
          windowsHide: true,
          env: environment,
          maxBuffer:
            10 * 1024 * 1024
        }
      )

    return {
      success: true,
      exitCode: 0,
      stdout: result.stdout,
      stderr: result.stderr
    }
  } catch (error: any) {
    return {
      success: false,
      exitCode:
        typeof error.code === 'number'
          ? error.code
          : 1,
      stdout:
        error.stdout ?? '',
      stderr:
        error.stderr ??
        error.message ??
        'Git command failed'
    }
  }
}

function acquireGitLock(): void {
  if (gitOperationRunning) {
    throw new Error(
      'Another Git operation is already running.'
    )
  }

  gitOperationRunning = true
}

function releaseGitLock(): void {
  gitOperationRunning = false
}

export async function getRepositoryStatus(
  passphrase?: string
): Promise<GitRepositoryStatus> {
  const branchResult =
    await runGit([
      'branch',
      '--show-current'
    ])

  if (!branchResult.success) {
    throw new Error(
      branchResult.stderr
    )
  }

  const headResult =
    await runGit([
      'rev-parse',
      'HEAD'
    ])

  if (!headResult.success) {
    throw new Error(
      headResult.stderr
    )
  }

  const remoteResult =
    await runGit(
      [
        'ls-remote',
        REMOTE_NAME,
        `refs/heads/${REMOTE_BRANCH}`
      ],
      passphrase
    )

  let remoteHead:
    string | null = null

  if (remoteResult.success) {
    remoteHead =
      remoteResult.stdout
        .trim()
        .split(/\s+/)[0] ??
      null
  }

  const statusResult =
    await runGit([
      'status',
      '--porcelain'
    ])

  if (!statusResult.success) {
    throw new Error(
      statusResult.stderr
    )
  }

  return {
    branch:
      branchResult.stdout.trim(),

    head:
      headResult.stdout.trim(),

    remoteHead,

    clean:
      statusResult.stdout
        .trim()
        .length === 0
  }
}

export async function pullRepository(
  passphrase: string
): Promise<GitSyncResult> {
  acquireGitLock()

  try {
    const result =
      await runGit(
        [
          'pull',
          '--ff-only',
          REMOTE_NAME,
          REMOTE_BRANCH
        ],
        passphrase
      )

    if (!result.success) {
      return {
        success: false,
        message:
          result.stderr ||
          'Git pull failed.'
      }
    }

    const status =
      await getRepositoryStatus(
        passphrase
      )

    return {
      success: true,

      message:
        'Git pull completed successfully.',

      localHead:
        status.head,

      remoteHead:
        status.remoteHead ??
        undefined
    }
  } finally {
    releaseGitLock()
  }
}

export async function pushRepository(
  passphrase: string,
  commitMessage: string
): Promise<GitSyncResult> {
  acquireGitLock()

  try {
    const status =
      await runGit([
        'status',
        '--porcelain'
      ])

    if (!status.success) {
      return {
        success: false,
        message:
          status.stderr ||
          'Unable to inspect repository.'
      }
    }

    /*
     * Nothing changed.
     */
    if (
      status.stdout
        .trim()
        .length === 0
    ) {
      const repository =
        await getRepositoryStatus(
          passphrase
        )

      return {
        success: true,

        message:
          'Repository is already synchronized.',

        localHead:
          repository.head,

        remoteHead:
          repository.remoteHead ??
          undefined
      }
    }

    /*
     * Development-stage behavior.
     *
     * Later we will replace this with an
     * explicit managed-file list.
     */
    const addResult =
      await runGit([
        'add',
        '-A'
      ])

    if (!addResult.success) {
      return {
        success: false,
        message:
          addResult.stderr ||
          'Git add failed.'
      }
    }

    const commitResult =
      await runGit([
        'commit',
        '-m',
        commitMessage
      ])

    if (!commitResult.success) {
      return {
        success: false,
        message:
          commitResult.stderr ||
          'Git commit failed.'
      }
    }

    const pushResult =
      await runGit(
        [
          'push',
          REMOTE_NAME,
          REMOTE_BRANCH
        ],
        passphrase
      )

    if (!pushResult.success) {
      return {
        success: false,
        message:
          pushResult.stderr ||
          'Git push failed.'
      }
    }

    const repository =
      await getRepositoryStatus(
        passphrase
      )

    if (
      !repository.remoteHead ||
      repository.remoteHead !==
        repository.head
    ) {
      return {
        success: false,

        message:
          'Git push completed, but remote HEAD verification failed.',

        localHead:
          repository.head,

        remoteHead:
          repository.remoteHead ??
          undefined
      }
    }

    return {
      success: true,

      message:
        'Git push and remote verification completed successfully.',

      localHead:
        repository.head,

      remoteHead:
        repository.remoteHead
    }
  } finally {
    releaseGitLock()
  }
}