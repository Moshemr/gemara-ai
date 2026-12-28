import { brand, slogan, studyDescription } from '../src/brand.ts'
import { origin, studyPath } from '../src/urls.ts'

// Render before the app loads, including when the reader fails to start.
export const brandHtml = {
  name: 'brand-html',
  transformIndexHtml(html) {
    const values = { brand, slogan, studyDescription, origin, studyPath }
    return html.replace(/{{(\w+)}}/g, (_, key) => {
      if (!Object.hasOwn(values, key)) throw new Error('Unknown brand field ' + key)
      return values[key].replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
    })
  },
}
