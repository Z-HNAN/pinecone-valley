import { readFile } from 'node:fs/promises'

export async function loadLore(lorePath: string): Promise<string> {
  const lore = (await readFile(lorePath, 'utf8')).trim()
  if (!lore) throw new Error(`World lore must not be empty: ${lorePath}`)
  return lore
}
