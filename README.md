# Apex Foundry Works

Source for https://apexfoundryworks.com: free card and tile game apps. GitHub Pages serves this repo from `main`, folder `/`.

| Path | What it is |
|---|---|
| `index.html` | Homepage |
| `blog/` | Blog posts, one folder each, plus `feed.xml` (RSS). Add new posts to `blog/index.html` and `feed.xml` too |
| `about/` | About page |
| `faq/` | FAQ page |
| `contact/` | Contact form (Web3Forms) |
| `assets/` | Shared icon, images and `site.css` |
| `mahjong/` | Mahjong Hand Finder, see its README |
| `boltforge/` | BoltForge: bolt, nut and washer generator for 3D printing (STL and 3MF). Web app at `/boltforge/`, Mac app source and tests inside; see its README and VERSIONS.md |
| `CNAME` | Custom domain. Don't delete it |

Pinochle and Euchre each get their own folder when they're built.

## Making a change

1. `git switch main && git pull`, then `git switch -c mahjong/short-description`
2. Preview: `python3 -m http.server 8000`, then open http://localhost:8000
3. Commit, push the branch and merge it with a pull request. Merging to `main` publishes the site.
4. Tag releases per app, for example `mahjong-v2.6.0`.

This repo is public. Never commit an unlocked card file or card photos.
