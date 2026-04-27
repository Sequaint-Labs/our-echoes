# Brand assets for ads

Pre-rendered logo PNGs sized for Google Ads (Search, Performance Max, Display)
and other ad platforms (Meta, LinkedIn, etc.).

## What's here

```
src/                                                # editable SVG sources
├── square.svg                                      # square mark on cream plate (1:1)
├── square-transparent.svg                          # mark only, transparent background
├── landscape.svg                                   # mark + "OurEchoes.org" wordmark on cream plate (4:1)
└── landscape-transparent.svg                       # mark + wordmark, transparent background

png/                                                # rasterized outputs
├── echoes-square-128.png                           # min size for Google Ads square logo
├── echoes-square-256.png
├── echoes-square-512.png
├── echoes-square-1200.png                          # recommended size for Google Ads square logo (1:1)
├── echoes-square-transparent-512.png
├── echoes-square-transparent-1200.png
├── echoes-landscape-600x150.png                    # min size for Google Ads landscape logo
├── echoes-landscape-1200x300.png                   # recommended size for Google Ads landscape logo (4:1)
└── echoes-landscape-transparent-1200x300.png
```

## Google Ads cheat sheet

| Asset slot                  | Aspect | Min size  | Recommended | File                                       |
|-----------------------------|--------|-----------|-------------|--------------------------------------------|
| Square logo (Search/PMax)   | 1:1    | 128×128   | 1200×1200   | `echoes-square-1200.png`                   |
| Landscape logo (PMax)       | 4:1    | 512×128   | 1200×300    | `echoes-landscape-1200x300.png`            |

For dark-background placements use the transparent variants.

## Regenerating

If the brand mark changes (`app/icon.svg` or `components/branding/echoes-mark.tsx`),
update the SVGs in `src/` to match, then re-run:

```bash
node scripts/build-brand-ads.mjs
```

Requires `sharp` (already a devDependency).
