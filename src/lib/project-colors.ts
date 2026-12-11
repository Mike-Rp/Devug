export const PROJECT_COLOR_PRESETS = [
  { name: 'Blue', hex: '#0A84FF' },
  { name: 'Purple', hex: '#BF5AF2' },
  { name: 'Pink', hex: '#FF375F' },
  { name: 'Red', hex: '#FF453A' },
  { name: 'Orange', hex: '#FF9F0A' },
  { name: 'Yellow', hex: '#FFD60A' },
  { name: 'Green', hex: '#30D158' },
  { name: 'Teal', hex: '#64D2FF' },
] as const

export function normalizeProjectHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, '')
  return /^[0-9a-fA-F]{6}$/.test(hex) ? `#${hex.toUpperCase()}` : null
}
