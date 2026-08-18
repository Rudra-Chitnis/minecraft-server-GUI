export interface GitCommandResult {
  success: boolean
  exitCode: number
  stdout: string
  stderr: string
}

export interface GitRepositoryStatus {
  branch: string
  head: string
  remoteHead: string | null
  clean: boolean
}

export interface GitSyncResult {
  success: boolean
  message: string
  localHead?: string
  remoteHead?: string
}