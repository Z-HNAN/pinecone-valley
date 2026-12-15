import { loadEnvFile } from 'node:process'
import { statSync } from 'node:fs'
import path from 'node:path'
import { projectRoot } from '../utils/path.ts'

const secretsFileEnvVar = 'PINECONE_SECRETS_FILE'
const defaultSecretsFile = path.join(projectRoot, '.secrets', 'deepseek.env')

// loadEnvFile never overwrites an existing process.env entry, so the first
// source to define a variable wins and shell exports beat every file.
function loadEnvFileIfPresent(filePath: string): boolean {
  try {
    loadEnvFile(filePath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error
    }
    return false
  }
}

function warnIfSharedWithOtherUsers(filePath: string): void {
  const mode = statSync(filePath).mode & 0o777
  if ((mode & 0o077) !== 0) {
    console.warn(`[config] ${filePath} is readable by other users (mode ${mode.toString(8)}); run: chmod 600 ${filePath}`)
  }
}

// Cannot use src/utils/logger.ts here: the logger imports this module.
const configuredSecretsFile = process.env[secretsFileEnvVar]
const secretsFile = configuredSecretsFile
  ? path.resolve(projectRoot, configuredSecretsFile)
  : defaultSecretsFile

// Secrets load first so a credential left behind in .env cannot shadow them.
if (loadEnvFileIfPresent(secretsFile)) {
  warnIfSharedWithOtherUsers(secretsFile)
}

loadEnvFileIfPresent(path.join(projectRoot, '.env'))
