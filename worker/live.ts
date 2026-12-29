import { outline } from '../src/data/megillah/catalog.ts'
export const sugyot: Record<string, string[]> = Object.fromEntries(
  outline.map(([, ids]) => [ids[0], ids]),
)
export const dafim: Record<string, string[]> = {}
for (const id of Object.values(sugyot).flat()) {
  const daf = id.split('.')[0].slice(0, -1)
  ;(dafim[daf] ??= []).push(id)
}
export const tractateKey = Object.keys(dafim).join(',')
