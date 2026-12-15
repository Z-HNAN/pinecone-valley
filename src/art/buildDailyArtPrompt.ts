import { access, readFile } from 'node:fs/promises'
import path from 'node:path'

export type ArtSubjectRef = {
  id: string
  name: string
}

export type DailyArtInput = {
  date: string
  dailyReport: string
  characters: ArtSubjectRef[]
  locations?: ArtSubjectRef[]
}

export type UploadImageItem = {
  order: number
  type: 'character'
  id: string
  name: string
  imagePath: string
}

export type DailyArtOutput = {
  uploadImages: UploadImageItem[]
  prompt: string
}

export type BuildDailyArtPromptOptions = {
  worldRoot: string
  assetsDir?: string
}

type AssetType = 'character' | 'location'

type ArtAsset = {
  type: AssetType
  id: string
  name: string
  profile: string
  refImagePath?: string
}

const DEFAULT_STYLE_PROMPT = '温暖童话绘本风，柔和手绘感，治愈、小镇日常、生活化。'
const ID_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function assertString(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${field} must be a non-empty string`)
  }
}

function validateSubjects(
  value: unknown,
  field: 'characters' | 'locations',
  required: boolean,
): ArtSubjectRef[] {
  if (value === undefined && !required) {
    return []
  }
  if (!Array.isArray(value) || (required && value.length === 0)) {
    throw new Error(`${field} must be ${required ? 'a non-empty' : 'an'} array of art subjects`)
  }

  const seen = new Set<string>()
  for (const subject of value) {
    if (!subject || typeof subject !== 'object') {
      throw new Error(`Invalid ${field} art subject`)
    }
    const { id, name } = subject as Partial<ArtSubjectRef>
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
      throw new Error(`Invalid ${field} asset ID: ${String(id)}`)
    }
    if (typeof name !== 'string' || name.trim().length === 0) {
      throw new Error(`Invalid ${field} asset name for ID: ${id}`)
    }
    if (seen.has(id)) {
      throw new Error(`Duplicate ${field} asset ID: ${id}`)
    }
    seen.add(id)
  }
  return value
}

function validateInput(input: DailyArtInput): {
  date: string
  dailyReport: string
  characters: ArtSubjectRef[]
  locations: ArtSubjectRef[]
} {
  if (!input || typeof input !== 'object') {
    throw new Error('Daily art input must be an object')
  }

  assertString(input.date, 'date')
  if (!DATE_PATTERN.test(input.date)) {
    throw new Error('date must use YYYY-MM-DD format')
  }
  assertString(input.dailyReport, 'dailyReport')

  return {
    date: input.date,
    dailyReport: input.dailyReport.trim(),
    characters: validateSubjects(input.characters, 'characters', true),
    locations: validateSubjects(input.locations, 'locations', false),
  }
}

function resolveArtRoot(worldRoot: string, assetsDir: string): string {
  if (path.isAbsolute(assetsDir)) {
    throw new Error('assetsDir must be relative to worldRoot')
  }

  const resolvedWorldRoot = path.resolve(worldRoot)
  const artRoot = path.resolve(resolvedWorldRoot, assetsDir)
  const relative = path.relative(resolvedWorldRoot, artRoot)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('assetsDir must stay within worldRoot')
  }
  return artRoot
}

function assetDirectoryName(type: AssetType): string {
  return type === 'character' ? 'characters' : 'locations'
}

function displayPath(worldRoot: string, filePath: string): string {
  return path.relative(worldRoot, filePath).split(path.sep).join('/')
}

async function readRequiredFile(
  filePath: string,
  errorMessage: string,
): Promise<string> {
  try {
    return await readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(errorMessage)
    }
    throw error
  }
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false
    }
    throw error
  }
}

async function loadAsset(
  worldRoot: string,
  artRoot: string,
  type: AssetType,
  subject: ArtSubjectRef,
): Promise<ArtAsset> {
  const { id, name } = subject
  const assetDirectory = path.join(artRoot, assetDirectoryName(type), id)
  const profilePath = path.join(assetDirectory, 'profile.md')
  const profileDisplayPath = displayPath(worldRoot, profilePath)
  const profile = (await readRequiredFile(
    profilePath,
    `Missing ${type} profile: ${profileDisplayPath}`,
  )).trim()
  if (!profile) {
    throw new Error(`Empty ${type} profile: ${profileDisplayPath}`)
  }
  const asset: ArtAsset = {
    type,
    id,
    name: name.trim(),
    profile,
  }

  if (type === 'character') {
    const refImagePath = path.join(assetDirectory, 'ref.png')
    const refImageDisplayPath = displayPath(worldRoot, refImagePath)
    if (!await fileExists(refImagePath)) {
      throw new Error(`Missing character reference image: ${refImageDisplayPath}`)
    }
    asset.refImagePath = refImageDisplayPath
  }

  return asset
}

async function loadStylePrompt(worldRoot: string, artRoot: string): Promise<string> {
  const stylePath = path.join(artRoot, 'style.md')
  if (!await fileExists(stylePath)) {
    return DEFAULT_STYLE_PROMPT
  }

  const styleDisplayPath = displayPath(worldRoot, stylePath)
  const style = (await readFile(stylePath, 'utf8')).trim()
  if (!style) {
    throw new Error(`Empty style profile: ${styleDisplayPath}`)
  }
  return style
}

function buildPrompt(
  uploadImages: UploadImageItem[],
  characterAssets: ArtAsset[],
  locationAssets: ArtAsset[],
  dailyReport: string,
  stylePrompt: string,
): string {
  const referenceList = uploadImages
    .map((item) => `${item.order}. ${item.name}（${item.id}）：${item.imagePath}`)
    .join('\n')

  const characterProfiles = characterAssets
    .map((asset) => `### ${asset.name}（${asset.id}）\n${asset.profile}`)
    .join('\n\n')

  const locationProfiles = locationAssets.length === 0
    ? ''
    : `\n\n## 地点背景资料\n\n${locationAssets
      .map((asset) => `### ${asset.name}（${asset.id}）\n${asset.profile}`)
      .join('\n\n')}`

  return `请根据下面的小镇日报生成一幅插画。

先读完整篇日报，再从故事里选择一个最能承载当日人物关系或情绪变化、同时适合视觉表达的瞬间。可以画动作、停顿或对话发生时的神态；不要要求日报为插画重新安排情节。日报决定事件与可用事实，你负责选择画面和构图；后附的角色、地点、参考图与画风资料仅用于保持背景知识和视觉一致性，不得扩写日报中没有发生的事件。

只生成一幅无文字插画，不要生成标题、说明文字、对话气泡或水印。

## 小镇日报（主要依据）

${dailyReport}

## 参考图对应关系

参考图编号与 World 根目录下的相对路径如下。能读取本地 World 时请自行找到图片；若图片作为附件上传，请按编号对应：

${referenceList}

## 角色背景资料

${characterProfiles}${locationProfiles}

## 全局画风

${stylePrompt}`
}

export async function buildDailyArtPrompt(
  input: DailyArtInput,
  options: BuildDailyArtPromptOptions,
): Promise<DailyArtOutput> {
  const validated = validateInput(input)
  const worldRoot = path.resolve(options.worldRoot)
  const artRoot = resolveArtRoot(worldRoot, options.assetsDir ?? 'assets/illustration')

  const [characterAssets, locationAssets, stylePrompt] = await Promise.all([
    Promise.all(validated.characters.map((subject) => loadAsset(worldRoot, artRoot, 'character', subject))),
    Promise.all(validated.locations.map((subject) => loadAsset(worldRoot, artRoot, 'location', subject))),
    loadStylePrompt(worldRoot, artRoot),
  ])

  const uploadImages = characterAssets.map((asset, index): UploadImageItem => ({
    order: index + 1,
    type: 'character',
    id: asset.id,
    name: asset.name,
    imagePath: asset.refImagePath!,
  }))

  return {
    uploadImages,
    prompt: buildPrompt(
      uploadImages,
      characterAssets,
      locationAssets,
      validated.dailyReport,
      stylePrompt,
    ),
  }
}
