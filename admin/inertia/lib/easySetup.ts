export type EasySetupProfileId = 'core' | 'essential' | 'basecamp' | 'expedition' | 'custom'

export const EASY_SETUP_PROFILES: Array<{
  id: EasySetupProfileId
  name: string
  description: string
  contentGuidance: string
  capabilities: string[]
}> = [
  {
    id: 'core',
    name: 'Core',
    description: 'The everyday OFFGRID workspace: maps, files, books and notes. Add optional tools any time.',
    contentGuidance: 'Keep this setup small. You can add maps and reference downloads later.',
    capabilities: ['maps', 'filemanager', 'books', 'notes'],
  },
  {
    id: 'essential',
    name: 'Essential',
    description: 'Core tools plus offline references, translation and data utilities. Choose the regions and archives you need.',
    contentGuidance: 'Choose a few regional maps and practical reference collections; review their catalog sizes before confirming.',
    capabilities: ['maps', 'filemanager', 'books', 'notes', 'information', 'translation', 'datatools'],
  },
  {
    id: 'basecamp',
    name: 'Digital Basecamp',
    description: 'A balanced starting point for reference, learning, local AI, books, translation and play.',
    contentGuidance: 'Build a balanced library with selected maps, references and models. Nothing is selected for download automatically.',
    capabilities: ['maps', 'filemanager', 'books', 'notes', 'information', 'education', 'ai', 'translation', 'datatools', 'retro'],
  },
  {
    id: 'expedition',
    name: 'Expedition',
    description: 'A broad offline toolkit for longer trips. Select content deliberately; large downloads are never added automatically.',
    contentGuidance: 'Consider broader map and reference coverage for long trips. Check each catalog size and the destination service storage before downloading.',
    capabilities: ['maps', 'filemanager', 'books', 'notes', 'information', 'education', 'ai', 'translation', 'datatools', 'retro'],
  },
  {
    id: 'custom',
    name: 'Custom',
    description: 'Start with no preset and choose each capability yourself.',
    contentGuidance: 'Choose only the tools and content that fit your needs.',
    capabilities: [],
  },
]

export type EasySetupAvailability = 'ready' | 'available' | 'unavailable' | 'unsupported'

export function easySetupAvailability(input: {
  installed: boolean
  supported: boolean
  available?: boolean
}): EasySetupAvailability {
  if (input.installed) return 'ready'
  if (!input.supported) return 'unsupported'
  if (input.available === false) return 'unavailable'
  return 'available'
}

export function parseCatalogSize(value: string | number | null | undefined): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  if (!value) return null
  const match = value.trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB|KiB|MiB|GiB|TiB)?$/i)
  if (!match) return null
  // A unitless catalog string is ambiguous (bytes, MiB, or a rounded display
  // value). Do not turn it into a fabricated storage estimate.
  if (!match[2]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount) || amount < 0) return null
  const unit = match[2].toLowerCase()
  const powers: Record<string, number> = {
    b: 0, kb: 1000, mb: 1000 ** 2, gb: 1000 ** 3, tb: 1000 ** 4,
    kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4,
  }
  return amount * powers[unit]
}

export function sumKnownSizes(sizes: Array<number | null | undefined>) {
  return sizes.reduce((sum, value) => sum + (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0), 0)
}
