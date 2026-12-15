import { readFile } from 'node:fs/promises'

export async function readJson(filePath: string, label: string): Promise<unknown> {
  let contents: string
  try {
    contents = await readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`${label} not found: ${filePath}`)
    }
    throw error
  }

  try {
    return JSON.parse(contents) as unknown
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${filePath}`, { cause: error })
  }
}
