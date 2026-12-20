# Apex Foundry Works

Source for https://apexfoundryworks.com: free game, golf and 3D printing apps. GitHub Pages serves this repo from `main`, folder `/`.

| Path | What it is |
|---|---|
| `index.html` | Homepage. Opened from the Home Screen on iPhone or iPad it shows the app view instead: an iPhone-style folder of app icons (`assets/app-folder.css` and `.js`). Apps opened from the folder show a "‹ Apex apps" bar at the top to get back (`assets/back-to-apps.js`; Mahjong loads it, BoltForge inlines it, so rebuild BoltForge after changing it). Anyone can switch views with the link at the bottom; for testing, add `?view=app` or `?view=site`, and `?dots=1` shows the new-version dots |
| `blog/` | Blog posts, one folder each, plus `feed.xml` (RSS). Add new posts to `blog/index.html` and `feed.xml` too |
| `about/` | About page |
| `faq/` | FAQ page |
| `terms/` | Terms of Use, in plain English and in Kurt's own name. Every page footer links to it. If an app or the site ever shuts down, post a notice in the app and on the site a few weeks ahead reminding people to Export |
| `contact/` | Contact form (Web3Forms, using the Apex Foundry Works key). The public email is hello@apexfoundryworks.com (About page and business card) |
| `assets/` | Shared icon, `site.css`, `install.js` (the 📲 Add to Home Screen button and its iPhone, iPad and Mac guide; BoltForge inlines it, so rebuild BoltForge after changing it), `icons/` (Home Screen icons), homepage preview images, and `share.png` (the 1200 × 630 picture shown when a link to the site is shared) |
| `brand/` | Business card source and print files, see its README |
| `manifest.webmanifest` | Makes the site installable (Home Screen app). BoltForge has its own in `boltforge/` |
| `sitemap.xml`, `robots.txt` | For search engines. Add new pages to `sitemap.xml` |
| `404.html` | Page-not-found page |
| `mahjong/` | Mahjong Hand Finder, see its README |
| `boltforge/` | BoltForge: bolt, nut and washer generator for 3D printing (STL and 3MF). Web app at `/boltforge/` with a how-to video at `/boltforge/howtouseapp.html`. The Mac app runs the web version in a native window; see its README and VERSIONS.md |
| `CNAME` | Custom domain. Don't delete it |

Pinochle and Euchre each get their own folder when they're built.

## Products and names

| Family | Product | Status | What it does |
|---|---|---|---|
| Table games | Mahjong Hand Finder (MJ Finder) | Live, `/mahjong/` | Tap in your tiles and see which hands on the card fit |
| Table games | Zamboni Race | Live, [centerlinesports.app/zamboni-race](https://centerlinesports.app/zamboni-race/) | Party game: everyone steers a Zamboni from their phone while the big screen shows the race. Its code lives in the centerlinesports/platform repo; this site links to it |
| Table games | Pinochle | Coming soon | Count meld and keep score |
| Table games | Euchre | Coming soon | Keep score and track who called trump |
| 3D printing | BoltForge | Live, `/boltforge/` | Bolts, nuts and washers to print (STL and 3MF) |
| 3D printing | ShopForge | Coming soon | Wood jigs, fixtures and shop tools to print |
| Golf | FairwayWorks | Coming soon | The golf family name. Its tools are listed below |
| Golf | FairwayWorks Scorecard | Planned | Track fairways, greens, putts and more |
| Golf | FairwayWorks Tee Maker | Planned | 3D-printed golf mat tees in different heights |
| Golf | FairwayWorks Course Finder | Planned | Golf courses near you, by location (latitude and longitude) |

Naming: 3D printing tools end in "Forge" (BoltForge, ShopForge). Golf tools share the FairwayWorks name, written as "FairwayWorks" plus what the tool does.

## Where everything lives

GitHub is the source of truth. The Mac folders are copies, so pull before you start work.

| GitHub (source of truth) | Mac folder | Notes |
|---|---|---|
| [apexfoundryworks/platform](https://github.com/apexfoundryworks/platform) | `~/Developer/apexfoundryworks/platform` | Main site, https://apexfoundryworks.com |
| [apexfoundryworksapp/platform](https://github.com/apexfoundryworksapp/platform) | none | Apex backup, https://apexfoundryworksapp.github.io/platform/, copied automatically. Don't edit it |
| [centerlinesports/platform](https://github.com/centerlinesports/platform) | `~/Developer/centerlinesports/platform` | Main site, https://centerlinesports.app |
| [centerlinesportsapp/platform](https://github.com/centerlinesportsapp/platform) | none | Centerline backup, https://centerlinesportsapp.github.io/platform/, copied automatically. Don't edit it |

## Making a change

1. `git switch main && git pull`, then `git switch -c mahjong/short-description`
2. Preview: `python3 -m http.server 8000`, then open http://localhost:8000
3. Commit, push the branch and merge it with a pull request. Merging to `main` publishes the site. It also updates the copy at https://apexfoundryworksapp.github.io/platform/ (see `.github/workflows/copy-to-second-repo.yml`). Never edit the copy directly; the next update replaces it.
4. Tag releases per app, for example `mahjong-v2.6.0`.

This repo is public. Never commit an unlocked card file or card photos.

## License

Copyright (c) 2026 Kurt Crockett (Apex Foundry Works). All rights reserved. The code is public so the site can be hosted, but it is not open source. See [LICENSE](LICENSE).
