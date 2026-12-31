export function dafNumber(number: number) {
  const hundreds = Math.floor(number / 100)
  const rest = number % 100
  const prefix = 'ת'.repeat(Math.floor(hundreds / 4)) + ['', 'ק', 'ר', 'ש'][hundreds % 4]
  const letters =
    prefix +
    (rest === 15
      ? 'טו'
      : rest === 16
        ? 'טז'
        : 'יכלמנסעפצ'.charAt(Math.floor(rest / 10) - 1) + 'אבגדהוזחט'.charAt((rest % 10) - 1))
  return letters.length === 1 ? letters + '׳' : letters.slice(0, -1) + '״' + letters.slice(-1)
}

export function pageName(ref: string) {
  const match = /^(\d+)(a|b)(?:\.|$)/.exec(ref)
  if (!match) throw new Error('Invalid folio reference: ' + ref)
  return dafNumber(Number(match[1])) + (match[2] === 'a' ? ' ע״א' : ' ע״ב')
}

// A continuation belongs to the next amud even when its words appear here.
export function nextPage(ref: string) {
  const page = ref.split('.')[0]
  const daf = Number.parseInt(page)
  return page.endsWith('a') ? daf + 'b' : daf + 1 + 'a'
}

export const sourceUrl = (ref: string, rashi = false) =>
  'https://www.sefaria.org/' + (rashi ? 'Rashi_on_' : '') + 'Megillah.' + ref + '?lang=he'
