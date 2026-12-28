// Inspect the first bytes instead of trusting the browser-provided MIME or extension.
export function uploadFolder(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return 'general'
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null
}
export async function validUploadSignature(file: File): Promise<boolean> {
  if (!(file instanceof Blob) || file.size < 8) return false
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const text = new TextDecoder().decode(b)
  switch (file.type) {
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    case 'image/png': return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
    case 'image/gif': return text.startsWith('GIF87a') || text.startsWith('GIF89a')
    case 'image/webp': return text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP'
    case 'video/mp4': return text.slice(4, 8) === 'ftyp'
    case 'application/pdf': return text.startsWith('%PDF-')
    default: return false
  }
}
