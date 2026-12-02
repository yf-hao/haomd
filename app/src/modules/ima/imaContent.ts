type JsonRecord = Record<string, unknown>

const IMAGE_URL_KEYS = [
  'url', 'src', 'imageUrl', 'image_url', 'resourceUrl', 'resource_url',
  'downloadUrl', 'download_url', 'originalUrl', 'original_url', 'thumbnailUrl', 'thumbnail_url',
]
const TEXT_KEYS = ['text', 'plainText', 'plain_text', 'markdown', 'md', 'value', 'insert']
const CHILD_KEYS = ['blocks', 'children', 'nodes', 'elements', 'ops', 'content', 'document', 'body', 'data']

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : null
}

function getString(record: JsonRecord, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function imageUrl(record: JsonRecord, depth = 0): string | null {
  if (depth > 5) return null
  const direct = getString(record, IMAGE_URL_KEYS)
  if (direct) return direct
  const imageValue = record.image ?? record.img ?? record.picture
  if (typeof imageValue === 'string' && /^(https?:|data:image\/)/i.test(imageValue)) return imageValue
  for (const key of ['image', 'img', 'asset', 'attrs', 'attributes', 'props', 'data']) {
    const nested = asRecord(record[key])
    if (nested) {
      const found = imageUrl(nested, depth + 1)
      if (found) return found
    }
  }
  return null
}

function isImageNode(record: JsonRecord): boolean {
  const markers = ['type', 'kind', 'nodeType', 'node_type', 'blockType', 'block_type']
    .map((key) => record[key])
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase()
  return /image|picture|photo|img/.test(markers) || ['image', 'img', 'picture'].some((key) => key in record)
}

function renderNode(value: unknown, depth = 0): string {
  if (depth > 20 || value == null) return ''
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try { return renderNode(JSON.parse(trimmed), depth + 1) } catch { /* Keep ordinary Markdown unchanged. */ }
    }
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') return ''
  if (Array.isArray(value)) return value.map((item) => renderNode(item, depth + 1)).filter(Boolean).join('\n\n')

  const record = asRecord(value)
  if (!record) return ''

  if (isImageNode(record)) {
    const src = imageUrl(record)
    const alt = getString(record, ['alt', 'title', 'name', 'caption']) ?? 'IMA 图片'
    return src ? `![${alt}](${src})` : `> [${alt} — image URL unavailable from IMA]`
  }

  if ('insert' in record) return renderNode(record.insert, depth + 1)

  const text = getString(record, TEXT_KEYS.filter((key) => key !== 'insert'))
  if (text) return text

  for (const key of CHILD_KEYS) {
    if (!(key in record)) continue
    const rendered = renderNode(record[key], depth + 1)
    if (rendered) return rendered
  }

  const inlineChildren = Object.entries(record)
    .filter(([key]) => !/^(id|type|kind|style|attrs|attributes|props|meta|metadata|created|updated|time|format)$/i.test(key))
    .map(([, child]) => renderNode(child, depth + 1))
    .filter(Boolean)
  return inlineChildren.join('')
}

/** Convert IMA's JSON note payload into Markdown that the read-only preview can render. */
export function imaContentToMarkdown(content: string): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    return content
  }

  // Some responses wrap the JSON document in a JSON string.
  if (typeof parsed === 'string') {
    const wrappedContent = parsed
    try { parsed = JSON.parse(wrappedContent) } catch { return wrappedContent }
  }

  const markdown = renderNode(parsed).trim()
  return markdown || content
}
