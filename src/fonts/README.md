# Variable numeral and punctuation fonts

These WOFF2 subsets retain the original Latin digit, space and punctuation
glyphs from `@fontsource-variable/heebo` and
`@fontsource-variable/frank-ruhl-libre` 5.3.1. Both fonts and the subsets
use the SIL Open Font License 1.1. See [OFL.txt](OFL.txt) for the notices
and terms.

The subsets also keep `CHcefhijoprsx` as reference shapes for automatic
hinting. Removing them changes how Chromium rasterizes the digits at small
sizes, even with identical outlines and advance widths. These letters are
outside the CSS Unicode ranges, so visible Latin text still uses the original
fonts.

Load `numerals.css` after both Fontsource stylesheets. Its Unicode ranges
select the subsets for the listed characters and leave Latin letters and
Hebrew text to the original fonts. Keep the CSS ranges in sync with
`points` below.

## Regeneration

Run these commands from the project root with the lockfile dependencies
installed and `pyftsubset` from FontTools 4.61.1 on your PATH. The project’s
existing wawoff2 2.0.1 handles decompression and compression. The subsets
preserve the variable weight axes, hinting and applicable OpenType features.

```sh
set -eu
tmp="$(mktemp -d)"
points='U+0020-0040,U+00A0,U+00B7,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+2044,U+2212'
for family in heebo frank-ruhl-libre; do
  source_file="node_modules/@fontsource-variable/$family/files/$family-latin-wght-normal.woff2"
  node_modules/.bin/woff2_decompress.js "$source_file" "$tmp/source.ttf"
  pyftsubset "$tmp/source.ttf" --output-file="$tmp/numerals.ttf" \
    --unicodes="$points" --text=CHcefhijoprsx --no-ignore-missing-unicodes \
    --layout-features='*' --name-IDs='*' --legacy-kern --no-recalc-timestamp
  node_modules/.bin/woff2_compress.js "$tmp/numerals.ttf" "src/fonts/$family-numerals.woff2"
done
unlink "$tmp/source.ttf"
unlink "$tmp/numerals.ttf"
rmdir "$tmp"
```
