// Compact projection of lessons.ts, checked against the source in learning.test.mjs.
// Use stable step IDs (including split segments) and keep cross-amud sugyot intact.
export const sugyot: Record<string, string[]> = {
  '4a.1': ['4a.1', '4a.2', '4a.3', '4a.4'],
  '4a.5-1': ['4a.5-1'],
  '4a.5-2': ['4a.5-2', '4a.6', '4a.7'],
  '4a.8': ['4a.8', '4a.9-1', '4a.9-2', '4a.10'],
  '4a.11': ['4a.11', '4b.1', '4b.2', '4b.3', '4b.4'],
  '4b.5': ['4b.5', '4b.6'],
  '4b.7': [
    '4b.7',
    '4b.8',
    '4b.9',
    '4b.10',
    '4b.11',
    '4b.12',
    '4b.13',
    '4b.14',
    '4b.15',
    '4b.16',
    '4b.17',
  ],
  '4b.18': ['4b.18', '4b.19', '4b.20'],
  '4b.21': ['4b.21', '4b.22', '4b.23', '4b.24'],
  '5a.1': ['5a.1'],
  '5a.2': ['5a.2', '5a.3', '5a.4'],
  '5a.5': ['5a.5', '5a.6', '5a.7'],
  '5a.8': ['5a.8', '5a.9', '5a.10', '5a.11'],
  '5a.12': ['5a.12', '5a.13'],
  '5a.14': ['5a.14', '5a.15', '5a.16', '5a.17', '5a.18'],
  '5a.19': ['5a.19', '5b.1', '5b.2'],
  '5b.3': ['5b.3', '5b.4', '5b.5', '5b.6', '5b.7', '5b.8'],
  '5b.9': ['5b.9', '5b.10', '5b.11', '5b.12', '5b.13'],
  '5b.14': ['5b.14', '5b.15', '5b.16'],
  '5b.17': ['5b.17'],
  '5b.18': ['5b.18'],
}
export const dafim: Record<string, string[]> = {}
for (const id of Object.values(sugyot).flat()) {
  const daf = id.split('.')[0].slice(0, -1)
  ;(dafim[daf] ??= []).push(id)
}
export const tractateKey = Object.keys(dafim).join(',')
