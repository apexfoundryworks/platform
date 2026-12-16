# Apex Foundry Works brand files

## Business card (`business-card/`)

<img src="business-card/business-card-front.png" width="350"> <img src="business-card/business-card-back.png" width="350">

Same layout, size and print files as the Centerline Sports card.

| File | What it is |
|---|---|
| `card.html` | The source. Card details (name, title, phone, email, address, website) are in the `CARD` block near the top. Leave a value `""` to drop that line. |
| `build.mjs` | Renders `card.html` with Playwright (or playwright-core plus the Google Chrome app) |
| `business-card.pdf` | Print-ready, 3.5 × 2 in, page 1 front, page 2 back |
| `business-card-bleed.pdf` | For a print shop: 3.75 × 2.25 in, ⅛ in bleed on every side (trims to 3.5 × 2), page 1 front, page 2 back |
| `business-card-avery-8371.pdf` | Print at home on Avery 8371 (Letter, 10 cards per sheet): page 1 fronts, page 2 backs. Print at 100% / Actual size, double-sided, flip on long edge |
| `business-card-front.png`, `business-card-back.png` | 2100 × 1200 (600 dpi) previews |

The product icons are the same SVGs as the homepage, in its order: Mahjong, Zamboni Race, Pinochle, Euchre, FairwayWorks, BoltForge, ShopForge. The logo is the site's "A" mark (`assets/favicon.svg`) with the wordmark.

To rebuild after editing `card.html`:

```sh
NODE_PATH=$(npm root -g) node brand/business-card/build.mjs
```

Colors match the site: navy `#0B1F3A`, red `#C8102E`, blue `#4FA8D8`. Text is Inter (the site font), falling back to the system font.

Note: everything in this repo is published on apexfoundryworks.com, so these files will be public at `/brand/...`.
