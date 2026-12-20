# Mahjong Hand Finder – Technical Architecture

| | |
|---|---|
| **App** | Mahjong Hand Finder (MJ Finder) |
| **Live** | https://apexfoundryworks.com/mahjong/ |
| **Repo** | `apexfoundryworks/platform`, folder `mahjong/` |
| **Owner** | Kurt Crockett |
| **Last updated** | December 13, 2026 |

This document explains how the app is built: where the card data lives, how it is read, locked, edited and written back, how hands are ranked, and how the app works offline, updates itself and is tested. For what the app does from a player's point of view, see [README.md](README.md) and [mahjong.md](mahjong.md).

---

## 1. Goals and constraints

- **No server of our own.** Everything is static files on GitHub Pages. The app runs entirely in the browser.
- **One file.** The whole app (HTML, CSS, JavaScript) is `mahjong.html`, so it is easy to copy, publish and keep on a Mac.
- **Phone first.** Designed for iPhone in portrait, installed to the Home Screen; also works on iPad and Mac.
- **Card kept private.** The hands file is published on a public site, so it is encrypted with a card password.
- **Works at the table.** Opens without internet after the first visit, and stays fast on older phones.
- **Admin edits from a phone.** The card can be changed and published from the app itself, with automatic backups.

---

## 2. System context

```mermaid
flowchart LR
  subgraph Phone["Player's phone (Safari / Home Screen app)"]
    APP["mahjong.html<br/>(UI + ranking engine)"]
    SW["sw.js<br/>(offline copy)"]
    LS[("localStorage /<br/>sessionStorage")]
    APP <--> LS
    APP <--> SW
  end
  subgraph GitHub["GitHub"]
    PAGES["GitHub Pages<br/>static website"]
    REPO["Repo apexfoundryworks/platform<br/>mahjong/ folder"]
    API["GitHub REST API<br/>(contents)"]
    ACT["GitHub Actions<br/>tests + publish retry"]
  end
  SW -- "GET page, card file" --> PAGES
  REPO -- "pages build and deployment" --> PAGES
  APP -- "Admin only: read / write card,<br/>backups, card list (token)" --> API
  API --> REPO
  REPO -- "push" --> ACT
```

- **Players** only ever read static files from GitHub Pages.
- **The admin** writes to the repo through the GitHub REST API with a personal access token. GitHub then republishes the website.
- **GitHub Actions** runs the automatic checks and retries a failed website publish.

---

## 3. Files

| File | Role |
|---|---|
| `mahjong.html` | The whole app: markup, styles and one script block |
| `index.html` | Short link; redirects to `mahjong.html` |
| `mahjong_hands.json` | The default card (locked) |
| `mahjong_hands_YEAR.json` | Extra cards (for example 2027), if started |
| `mahjong_cards.json` | Card list and default card (exists once there is more than one card) |
| `backups/*.json` | Copies of a card saved before each publish or restore |
| `sw.js` | Service worker: offline copy of the app |
| `*.mp4`, `installapp.html`, `howtouseapp.html` | Help videos and their pages |
| `flyer.pdf`, `qr.png`, `flyer-source/` | Printable flyer, its QR code, and their source |
| `mahjong_icon.png`, `mahjong_guru_*`, `mahjong_guru_voice.mp3` | Icon and Mahjong Guru assets |
| `tests/` | Automatic checks (Playwright) |
| `../.github/workflows/mahjong-tests.yml` | Runs the checks on every push to `mahjong/` |
| `../.github/workflows/pages-retry.yml` | Re-runs a failed website publish |

---

## 4. Inside `mahjong.html`

The script is one block. Its main parts, in order:

```mermaid
flowchart TB
  A["Storage helpers<br/>store / sess"] --> B["Tiles and pattern parser<br/>parseHand → variants"]
  B --> C["Card loader<br/>textToJson / jsonToText / loadCard"]
  C --> D["Ranking engine<br/>fastMiss, score, dead and chance checks"]
  D --> E["Helpers<br/>Charleston, safe discards, call helper, joker swap"]
  E --> F["Rendering<br/>rack, picker, results, View card"]
  F --> G["Settings, What's new, game log, share links"]
  G --> H["Lock and admin<br/>crypto, admin tabs, Hand builder"]
  H --> I["GitHub client<br/>publish, cards, backups"]
  I --> J["Startup, update check,<br/>service worker registration"]
```

State is held in a few top-level variables (`hand`, `dead`, `jx`, `card`, `mode`, `history` for Undo, `F` for feature settings) and saved to `localStorage` after every change. Rendering is plain DOM: each change re-renders the rack, the picker and the results.

---

## 5. Data model

### 5.1 Card (plain JSON)

```json
{
  "card": "2026 Card",
  "year": 2026,
  "admin": "p2$150000$<salt>$<hash>",
  "settings": { "preset": "simple", "need": true, "pass3": false },
  "sections": [
    {
      "name": "2468",
      "page": 1,
      "sectionorder": 2,
      "totalrows": 8,
      "hands": [
        {
          "row": 1,
          "name": "Kongs",
          "pattern": "FF 2222/1 44/2 66/2 8888/1",
          "description": "Any 2 suits",
          "concealed": false,
          "points": 30
        }
      ]
    }
  ]
}
```

- `admin` (optional): hash of the admin password (see 7.2).
- `settings` (optional): starting settings for players (see 10).
- `pattern`: the hand in the app's pattern syntax (see 8.1). `-or-` separates alternatives.

### 5.2 Locked card (what is published)

```json
{
  "locked": true,
  "admin": "p2$150000$...",
  "settings": { "preset": "simple" },
  "encrypted": {
    "v": 1, "alg": "AES-GCM", "kdf": "PBKDF2-SHA256", "iter": 250000,
    "salt": "<base64, 16 bytes>", "iv": "<base64, 12 bytes>", "data": "<base64 ciphertext>"
  }
}
```

`admin` and `settings` sit **outside** the encryption on purpose: admin sign-in and the starting settings work before anyone types the card password. Everything else (the hands) is inside `data`.

### 5.3 Card list (`mahjong_cards.json`)

```json
{
  "default": "mahjong_hands.json",
  "cards": [
    { "file": "mahjong_hands.json", "label": "2026" },
    { "file": "mahjong_hands_2027.json", "label": "2027" }
  ]
}
```

Without this file there is exactly one card, `mahjong_hands.json`.

### 5.4 Backups

`backups/<card file stem>_<YYYYMMDD-HHMMSS>.json`, for example `mahjong_hands_2027_20261213-141054.json`. Each is the file exactly as it was before a publish or restore. The newest 20 per card are kept.

### 5.5 Text format (admin editing)

The **Hands** tab edits the card as text, converted to and from JSON by `textToJson` and `jsonToText`:

```
# 2468 | page 1
Kongs | FF 2222/1 44/2 66/2 8888/1 | X | 30 | Any 2 suits
```

---

## 6. Reading the card

### 6.1 Startup sequence

```mermaid
sequenceDiagram
  participant App as mahjong.html
  participant SW as sw.js
  participant Pages as GitHub Pages
  participant LS as localStorage
  App->>SW: GET mahjong_cards.json (no-store)
  SW->>Pages: network first
  Pages-->>App: card list (or 404 = one card)
  App->>LS: chosen card = mj.cardfile if listed, else default
  App->>SW: GET <card file> (no-store)
  SW-->>App: card JSON (network, or saved copy when offline)
  App->>LS: compare file signature with mj.filesig
  alt same file as last time
    App->>LS: use saved copy (mj.locked / mj.card)
  else new file and no unpublished admin edits
    App->>App: useJson(file)
  else new file but admin has unpublished edits
    App->>App: keep the edits, show a note
  end
  opt card is locked
    App->>App: ask for card password (once per session)
    App->>App: unlockJson → plain JSON
  end
  App->>App: jsonToText → loadCard → parseHand for each hand
  App->>App: render rack, picker, results
```

- **File signature** (`fileSig`): the encrypted `data` string for a locked card, or the whole JSON for a plain one. A different signature means a new card was published.
- **Switching cards** clears the saved copy of the old card (`mj.locked`, `mj.card`, `mj.filesig`, `mj.dirty`, `mj.title`) before loading the new one.
- **Offline**: if the card file can't be fetched, the saved copy is used.
- **Reload mahjong_hands.json** (admin, Hands tab) reads the file straight from the GitHub API, so a publish shows up immediately instead of after the website rebuild (about a minute).

### 6.2 Unlocking

`unlockJson(j, pw)` derives an AES-256 key from the password with PBKDF2-SHA256 (salt and iteration count from the file) and decrypts `data` with AES-GCM. A wrong password fails the GCM check, and the app shows "wrong password". The decrypted text is kept in `sessionStorage` (`mj.card`) for the session, so the password is asked once per session, not on every reload.

With **Ask for the password** off (the default since v2.22; stored as `mj.ask`), the app also saves the password as a non-extractable PBKDF2 `CryptoKey` in IndexedDB (database `mjfinder`, store `keys`). `askUnlock` tries it first and only shows the password box if it fails, so it keeps working after the card is republished, until the password changes. The card file stays encrypted. Turning the setting back on deletes the key.

---

## 7. Writing the card

### 7.1 Publish

```mermaid
sequenceDiagram
  participant Admin as Admin (Publish tab)
  participant App as mahjong.html
  participant API as GitHub REST API
  Admin->>App: card password, tap Publish to GitHub
  App->>App: textToJson(editor text)
  App->>API: GET contents/mahjong/<card file>
  API-->>App: current file + sha
  App->>App: unlock current file with the password
  alt password does not match the file
    App-->>Admin: ask to type the NEW password again
  end
  App->>App: compare old vs new hands (review)
  App-->>Admin: "2 hands added (Winds) ... Confirm publish"
  Admin->>App: Confirm publish
  App->>API: PUT backups/<stem>_<timestamp>.json (old content)
  App->>App: lockJson(new JSON, password)
  App->>API: PUT contents/mahjong/<card file> (with sha)
  App->>API: list backups, DELETE beyond the newest 20
  API-->>App: OK
  Note over API: GitHub republishes the website (~1 min)
```

- **Concurrency**: every `PUT` sends the `sha` read just before. If the file changed in between, GitHub answers `409` and nothing is overwritten; the admin publishes again.
- **Validation before publishing**: no hands, or any pattern errors, blocks publishing.
- **Errors** are translated into plain messages: `401` token expired or wrong, `403` token lacks Contents: Read and write, `404` file or repo not visible to the token.

### 7.2 Passwords

| | Card password | Admin password |
|---|---|---|
| Purpose | Encrypts the hands | Unlocks admin mode |
| Stored as | Not stored; used to derive the key | `p2$150000$<salt>$<PBKDF2-SHA256 hash>` in the card's `admin` field and `mj.adminhash` |
| Algorithm | PBKDF2-SHA256, 250,000 iterations → AES-256-GCM, random 16-byte salt and 12-byte IV per lock | PBKDF2-SHA256, 150,000 iterations, random 16-byte salt |
| Change | Publish with a new password (typed twice) | Change admin password, then publish |

### 7.3 Other writes

| Action | API calls |
|---|---|
| **Restore a backup** | GET the backup; GET the target card (sha); PUT a backup of the current file; PUT the backup's content to the card; prune |
| **Start a new card year** | Check the password against the current card; PUT `mahjong_hands_YEAR.json` (locked copy of the open hands); PUT `mahjong_cards.json` (created if missing) |
| **Make default card** | GET and PUT `mahjong_cards.json` with a new `default` |

### 7.4 GitHub access token

- A **fine-grained personal access token**, limited to the `ai` repo with **Contents: Read and write**.
- Saved only in that device's `localStorage` (`mj.ghtoken`), never in any published file.
- Sent as `Authorization: Bearer` to `api.github.com` only. **Forget token on this device** removes it.

### 7.5 End to end: from an edit to players' phones (swim lanes)

One lane per actor, shaded by who owns it. Read top to bottom; numbers mark the order of steps. Boxes show choices (*alt*), steps that run at the same time (*par*) and steps that only happen sometimes (*opt*).

```mermaid
sequenceDiagram
  autonumber
  box rgba(232,190,70,0.18) Admin
    actor Admin
  end
  box rgba(15,90,60,0.16) Admin's device
    participant App as MJ Finder (admin)
  end
  box rgba(47,79,208,0.14) GitHub
    participant API as REST API
    participant Repo as Repo + Actions
    participant Pages as GitHub Pages
  end
  box rgba(124,58,237,0.14) Players
    participant Phone as Players' phones
  end
  Admin->>App: Edit hands (Builder or Hands tab)
  Admin->>App: Publish tab: card password, Publish to GitHub
  App->>API: Read the current card and its sha
  API-->>App: Card + sha
  alt password does not open the current card
    App-->>Admin: Type the NEW password again
  else password matches
    App-->>Admin: List of changes (added, removed, moved)
  end
  Admin->>App: Confirm publish
  App->>API: Save the old file to backups/
  App->>App: Lock the new card (AES-256-GCM)
  App->>API: Upload the card (PUT with sha)
  App->>API: Delete backups beyond the newest 20
  App-->>Admin: Published, old file saved as a backup
  API->>Repo: New commit
  par checks
    Repo->>Repo: Mahjong smoke tests (Chromium + WebKit)
  and website
    Repo->>Pages: pages build and deployment (1 to 5 min)
    opt the publish stalls and fails
      Repo->>Pages: Retry workflow re-runs it (up to 2 more times)
    end
  end
  Note over Phone: Later: a player opens MJ Finder
  Phone->>Pages: Fetch the card file (no-store)
  Pages-->>Phone: Card file
  alt same as the saved copy
    Phone->>Phone: Use the saved copy
  else a new card
    Phone->>Phone: Ask for the card password (once per session)
    Phone->>Phone: Show the new hands
  end
```

**What the lanes show**

- **Who waits on whom:** the admin is done within seconds (the "Published" message). Players see the change only after GitHub finishes publishing the website, usually 1 to 5 minutes later, and only the next time they open the app.
- **Where it can stop:** a wrong card password stops before anything is uploaded. A stalled website publish is retried automatically. A failed smoke test does not block the publish, but shows a red ✗ under Actions.
- **What players do:** nothing, unless the card file changed, in which case they type the card password once.

---

## 8. Ranking engine

### 8.1 Pattern syntax

Groups are separated by spaces and tagged with a suit slot: `/1`, `/2` or `/3` (different slots always mean different suits).

| Token | Meaning |
|---|---|
| `1`–`9` | Fixed number |
| `a`–`i` | Consecutive numbers starting at *n* (a = n, b = n+1, …) |
| `p`, `q` | Independent numbers (always different from each other) |
| `D` | Dragon matching the group's suit; `y` any dragon |
| `R`, `G`, `0` | Red, Green, White dragon (0 = Soap / zero) |
| `N E W S`, `w` | Winds; `w` any wind |
| `F` | Flower |
| `n=`, `p=`, `q=` | Allowed values, for example `p=3,6,9` |
| `-or-` | Alternative layouts of the same hand |

`parseHand` expands each hand into all concrete **variants** (every suit assignment, every allowed number), each a list of groups of tiles. Groups of 3 or more are marked `jok` (jokers allowed).

### 8.2 Scoring a rack against a variant

1. **`fastMiss`** (count only): pairs and singles take real tiles first; groups of 3+ take real tiles, then jokers fill the gaps. Result: how many tiles are still missing. Used to rank all variants quickly.
2. **`score`** (full match): the same rules, but records, tile by tile, which spot is filled, filled by a joker, or still needed. Only run on variants within 2 tiles of the closest.
3. **`deadCheck`**: a pair or single needs real tiles; if fewer are left than needed (4 or 8 of each tile, minus your rack and the dead tiles), that variant is dead.
4. **`chance`**: a penalty when the missing tiles are scarce (0–1 left) or more jokers are needed than remain (8 minus yours minus those on other racks).

A hand's result is its best variant: not dead first, then fewest missing plus the chance penalty, then fewer jokers. Hands are sorted with the pinned hand first, then by that result, then by points.

### 8.3 Helpers built on the engine

- **Best 3 to pass**: greedy. For each tile on the rack, remove it and measure how much further the top 5 hands get (weighted toward the closest). Pass the least costly, repeat 3 times. Ties keep tiles in pairs and singles. Jokers are never suggested.
- **Safe to pass**: tiles that none of the top 3 hands use.
- **Call helper**: add the last discard to the rack. If a hand becomes complete, it's Mahjong. If it completes a group of 3+ in an exposed hand, call it. Otherwise explain why not (pair, single, or concealed hand).
- **Joker swap**: any tile on the rack that matches a joker marked on another rack.
- **Game** (`GM`, `gRender`, `gAdvice`): a second layout over the same `hand`, `dead` and Undo. `gPhase` works out what a tap means from the number of tiles: under 13 `setup`, 13 `they` or `drew`, 14 `throw`. Ranking is `rankNow`, calls are `callCheck` (both shared with Play), and the suggested throw is the first pick of `charleston`.
- **Full Charleston** (`PR.full`, `pPass`): one shuffle deals four racks; `PR.opp` is the racks to the right, across and left. On each pass all four pass at once, the other three by `charleston` on their own ranking, so one pass ranks the card four times. `PR.at` is the step: passes 0 to 5, `ask`, `court` (courtesy) or `done`. For the courtesy pass, `pGo` sets `PR.offer` to how many tiles the player across can give up without setting back their own #1 hand. `PR.passes` keeps each pass already judged, and nothing is shown until Compare.
- **Exposed groups** (`exp`, `expCtx`, `expFit`, `xVars`, `xScore`): each group is a list of tiles (jokers as `J`) that stays in `hand`. `expFit` finds, for a variant, a separate group of 3+ of the same size and tile for each exposed group; variants without one are skipped, and so are concealed hands, so a hand with none left drops out of the ranking. `xScore` scores the concealed tiles against the groups still to fill and puts the exposed groups back as filled. `charleston`, `minMiss` and `natUse` take the same context, so a pass or throw never uses an exposed tile. The probability worker gets the allowed variants per hand (`ok`). **I called it** locks the group `callCheck` found; **Expose** (`XS`) locks or unlocks one by hand.
- **Practice** (`PR`, `pJudgeHand`, `pJudgePass`): the same ranking (`bestVar`, `byRank`) and the same `charleston` picks, run on a separate 13-tile rack. A pass that differs still counts when it costs the top 5 hands no more than the app's tile. The real rack's state is never touched. After Compare, `pbUpdate` works out the percents for the 13 tiles dealt, and `pChance` writes the line comparing them; nothing is worked out before that. The percents don't affect the score or streak.

### 8.4 Hand probability

`probWorker` runs in a web worker built from its own source (a Blob URL), so the app stays one file and works offline. If a worker can't start, the percents are simply left out. `pbUpdate` sends the card once, then the rack, unseen tiles and a request id after each change; answers to older requests are ignored.

- **One game**: shuffle the unseen tiles. Each turn you draw one tile and see three discards. Discards are called only to finish a group of 3+ (never in a concealed hand) or for Mahjong. After each tile the rack is cut back to 13, keeping what the closest version of the hand uses.
- **How long it lasts**: until the wall runs out (unseen tiles less 13 per other player, up to 25 turns), or another player wins, with a chance of `.0078 * (turn - 4)` per turn after turn 4. That rate was fitted to published American averages (about 10% wall games, about 35 tiles left after a win: ilovemahj.com/mah-jongg-statistics).
- **Result**: wins / games, over 1,200 games (stops after 3 seconds on a slow phone, never under 200). The first 200 are shown right away. The random seed is fixed, so the same tiles give the same percent. Sampling error is about 1 point.
- **Each hand** is tried on its own, with its 16 closest versions. Percents don't add up to 100.
- **Not modeled**: the Charleston, swapping for exposed jokers, and other players holding what they need.
- **Checked against exact math** for a hand one pair tile short: 80.5% (exact 80.5%) with 3 left at the start, 28.4% (exact 28.5%) with 1 left late in a game. Ranking does not use the percent.

### 8.5 Performance

Measured with a made-up 73-hand card and the CPU slowed 6× (standing in for an older iPhone): every tap is under about 60 ms, and the 14th tile with Best 3 to pass is about 31 ms. `fastMiss` was checked against the full `score` on 572,400 random comparisons with no differences.

---

## 9. Local storage

`localStorage` (kept on the device):

| Key | Holds |
|---|---|
| `mj.hand`, `mj.dead`, `mj.jx`, `mj.lastdisc`, `mj.pin`, `mj.exp` | Current rack, dead tiles, jokers on other racks, last discard, pinned hand, exposed groups |
| `mj.locked` | Saved locked card (encrypted) |
| `mj.card`, `mj.title`, `mj.dirty` | Plain card text, title, unpublished-edits flag |
| `mj.filesig`, `mj.lastfile`, `mj.cardfile`, `mj.cardidx` | Which card file was loaded, which is chosen, saved card list |
| `mj.adminhash`, `mj.ghtoken` | Admin password hash; GitHub token (admin devices only) |
| `mj.settings`, `mj.defset`, `mj.hidec`, `mj.hidep`, `mj.match` | Own settings, card's starting settings, hide concealed, hide hands with pairs, match rack to #1 hand |
| `mj.big`, `mj.login` | Personal settings: bigger tiles, ask for the password |
| `mj.practice` | Practice totals: rounds, good passes, passes made (`tot`), streak, best streak |
| `mj.game` | `1` while the Game tab is open, so a reload comes back to it |
| `mj.pfull` | `0` when Practice is set to One pass |
| `mj.log`, `mj.seennews` | Game log (up to 500 wins), last What's new seen |

`sessionStorage` (cleared when the app is closed): `mj.card` (unlocked card text), `mj.dirty`, `mj.admin` (signed in), `mj.atab` (last admin tab).

All access goes through `store` and `sess`, which ignore errors (for example, private browsing with storage blocked).

---

## 10. Settings

- Features are listed in `FEATS` (key, label, description), grouped into the Settings tabs.
- **Presets**: `ALL` (Everything) and `SIMPLE`. A saved set remembers its preset, so features added later follow it.
- **Order of precedence**: the player's own settings (`mj.settings`) → the card's starting settings (`settings` in the card file) → Everything. The settings in `LOCAL` (bigger tiles, ask for the password) are always personal and not part of the presets.
- Turning a feature off adds a class `f-no-<key>` to `<body>` (hiding its controls) and the engine skips it.
- **Dependencies**: the call helper needs Dead tiles; the panel turns them on and off together.

---

## 11. Offline and updates

### 11.1 Service worker (`sw.js`)

| Request | Strategy |
|---|---|
| Page and `.json` files | **Network first**, saved copy when offline |
| Pictures and sounds | **Saved copy first**, then network |
| Videos and `backups/` | Not cached |

The cache name (`mjfinder-vN`) is bumped when a cached asset changes (for example, a new Guru sound), so phones fetch the new one. The service worker is registered only on `apexfoundryworks.com` and `github.io` (and `localhost` for tests).

### 11.2 App updates

Each version has `<meta name="app-build" content="YYYYMMDD-HHMM">`. On open, the app fetches its own page with `cache: 'reload'` and compares the build stamp. If newer, it reloads as `mahjong.html?v=<build>`, which bypasses any stale copy. When the app comes back to the front, a bar offers **Update** instead, so nothing being typed is lost.

### 11.3 What's new

`NEWS` holds an `id` and grouped feature bullets. The card shows once per `id` to returning players (not on a first visit). Changing the `id` shows it again.

---

## 12. Sharing a hand

`mahjong.html#hand=2B.2B.4B.N&dead=N`: tile codes joined with dots, after `#` so they never reach the server. On open, the codes are validated (known tiles, no more than 4 of a tile, or 8 of Flowers and Jokers), loaded with an Undo step, and removed from the address bar (`window.history.replaceState`) so a reload doesn't load them again.

---

## 13. Security notes and limits

- **Card lock**: real encryption (AES-256-GCM). Its strength depends on the card password; a short password can be guessed offline by someone who downloads the file. Use a long one.
- **Admin mode** is a convenience gate in the app, not a security boundary: anyone with the card password can read the hands. Writing to GitHub needs the **token**, which only admin devices have.
- **Token**: limited to one repo and file contents; revocable on github.com; stored only on the admin's devices.
- **No personal data** leaves the phone. The game log and settings stay in `localStorage`.
- **Copyright**: the official NMJL card is never stored in the repo unencrypted, and tests use a made-up practice card.

---

## 14. Testing and CI

- **`tests/smoke.mjs`**: Playwright runs the real `mahjong.html` with `tests/fixture_card.json` (made-up hands) served in place of the locked card. It covers about 33 checks: tile entry, ranking, Mahjong, Best 3 to pass, dead tiles, the call helper, joker swap, Pin, Hide concealed, Settings presets, starting settings, Share hand, the game log, VoiceOver labels, admin tabs, the pull-down bar, What's new and offline use.
- **`mahjong-tests.yml`**: runs on every push to `mahjong/`, in **Chromium** and **WebKit** (Safari's engine), and uploads screenshots.
- **`pages-retry.yml`**: if GitHub's *pages build and deployment* fails (it sometimes stalls copying files), re-runs it up to 2 more times.
- **On a real iPhone**: [mahjong_iphone_checklist.md](mahjong_iphone_checklist.md) covers what automation can't (sound, status bar spacing, the share sheet, Home Screen offline).

---

## 15. Deployment

1. Change `mahjong.html` and update its `app-build` stamp.
2. Push to `main`. GitHub runs the checks and republishes the website (about 1–5 minutes).
3. Phones pick up the new version the next time the app opens.

Copies are also kept in the Mac folder `Documents/ai/projects/MahjongHandFinder` and in a Claude preview page (which reads `hands.json` instead of `mahjong_hands.json`).

---

## 16. Known limits and ideas

- The whole app is one file (~1,400 lines). Easy to deploy, but larger changes need care; the smoke tests are the safety net.
- The game log and settings stay on each phone; an export/import would let players move them to a new phone.
- The service worker updates its cached pictures and sounds only when its cache name changes.
