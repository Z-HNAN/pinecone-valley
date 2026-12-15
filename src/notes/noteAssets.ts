import { constants } from 'node:fs'
import { copyFile, mkdir, open, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Place, Resident, WorldNote } from '../types/world.ts'
import type { WorldPaths } from '../world/paths.ts'

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

export type NoteAssetOptions = { refImagePath?: string }

async function existingText(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function validPng(filePath: string): Promise<boolean> {
  let handle
  try {
    handle = await open(filePath, 'r')
    const signature = Buffer.alloc(PNG_SIGNATURE.length)
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0)
    return bytesRead === signature.length && signature.equals(PNG_SIGNATURE)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  } finally {
    await handle?.close()
  }
}

export async function prepareNoteAssets(
  paths: WorldPaths,
  note: WorldNote,
  options: NoteAssetOptions = {},
): Promise<string[]> {
  if (note.type === 'resident_interest') {
    if (options.refImagePath) throw new Error('--ref-image is only for a new resident Note')
    return []
  }

  const isResident = note.type === 'new_resident'
  const payload = note.payload as { resident?: Resident; place?: Place }
  const subject = (isResident ? payload.resident : payload.place)!
  const relativeDir = path.join('assets', 'illustration', isResident ? 'characters' : 'locations', subject.id)
  const assetDir = path.join(paths.root, relativeDir)
  const profilePath = path.join(assetDir, 'profile.md')
  const profile = await existingText(profilePath)
  if (profile !== null && !profile.trim()) throw new Error(`Empty Note asset profile: ${relativeDir}/profile.md`)

  const referencePath = path.join(assetDir, 'ref.png')
  if (isResident) {
    const source = options.refImagePath ? path.resolve(options.refImagePath) : referencePath
    if (!await validPng(source)) {
      throw new Error(`New resident requires a valid PNG reference image. Generate one with an image-capable Agent, then use ./note.sh approve N --ref-image <png>, or save it at ${relativeDir}/ref.png before approval.`)
    }
  } else if (options.refImagePath) {
    throw new Error('--ref-image is only for a new resident Note')
  }

  const created: string[] = []
  try {
    await mkdir(assetDir, { recursive: true })
    if (profile === null) {
      const text = isResident
        ? `${subject.name}，${(subject as Resident).species}。${subject.description.trim()}\n`
        : `${subject.name}。${subject.description.trim()}\n`
      await writeFile(profilePath, text, { flag: 'wx' })
      created.push(profilePath)
    }
    if (isResident && options.refImagePath && path.resolve(options.refImagePath) !== referencePath) {
      try {
        await copyFile(options.refImagePath, referencePath, constants.COPYFILE_EXCL)
        created.push(referencePath)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
    }
    if (isResident && !await validPng(referencePath)) {
      throw new Error(`Invalid Note reference image: ${relativeDir}/ref.png`)
    }
    return created
  } catch (error) {
    await rollbackNoteAssets(created)
    throw error
  }
}

export async function rollbackNoteAssets(created: string[]): Promise<void> {
  for (const filePath of created.reverse()) await rm(filePath, { force: true })
}
