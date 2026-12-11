export type ClipboardWriter = Pick<Clipboard, 'writeText'>

export async function copyToClipboard(text: string, clipboard: ClipboardWriter | undefined = navigator.clipboard): Promise<boolean> {
  try {
    if (!clipboard?.writeText) return false
    await clipboard.writeText(text)
    return true
  } catch { return false }
}
