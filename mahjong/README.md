# Mahjong

**Mahjong Hand Finder (MJ Finder):** a phone web app for American mahjong. Tap in your tiles and it ranks the hands on the card by how close you are, with help for the Charleston, calling, dead tiles and joker swaps. Works on iPhone, iPad and Mac.

- **Open the app:** https://apexfoundryworks.com/mahjong/
- **How to install (video):** https://apexfoundryworks.com/mahjong/installapp.html
- **How to use (video):** https://apexfoundryworks.com/mahjong/howtouseapp.html
- **Printable flyer (front and back, with QR code):** https://apexfoundryworks.com/mahjong/flyer.pdf
- **Feature guide and pattern format:** [mahjong.md](mahjong.md)
- **Editing, publishing and backing up the card (admin):** [mahjong_updating_hands.md](mahjong_updating_hands.md)
- **2-minute iPhone check after big updates:** [mahjong_iphone_checklist.md](mahjong_iphone_checklist.md)
- **Technical architecture (how it's built):** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Version history:** [VERSIONS.md](VERSIONS.md) (the version and card year are shown at the bottom of Settings)

## Features

These match the **What's new** card in the app.

### Entering tiles

- **Tap tiles** to add them to your rack; tap a rack tile to take it back. **Undo** and **Clear** are under the rack.
- **Dead tiles** switch: mark tiles other players discard or expose.
- **Their jokers** switch: mark the tile each exposed joker stands for.
- **New game** clears everything in one tap; Undo brings the game back.
- **Deal a practice hand**: 14 random tiles for practice.
- **Share hand**: send a link to your rack by Messages or email.

### Game

- **Game** tab at the top: everything for a turn on one phone screen, with no scrolling.
- **They threw**: tap what others discard, and it says whether to call.
- **I drew**: tap the tile you drew, and it suggests what to throw. Your throw counts as a dead tile.
- **Exposed groups**: a called group is locked on your rack, so you only see hands you can still make and the suggested throw never comes from it. **Expose** locks or unlocks a group by hand.
- Same tiles as Play, so you can switch back and forth.

### Practice

- **Practice** tab at the top. Practice is blue, deals 13 random tiles and shows no tips.
- **Full Charleston**: right, across, left, then the optional second Charleston (left, across, right) and the courtesy pass. The other players pass too, so new tiles come in each time. Then choose your hand and compare every pass.
- **One pass**: the short round. **Drag** tiles to arrange them, choose the hand you'd go for, and **tap 3** to pass.
- **Compare with MJ Finder** shows your hand and passes beside the app's, the chance of making each hand, with a reason for each difference, a score and a streak.
- Your real rack is kept, and comes back when you tap **Play**.

### Best hands

- Every hand on the card, **ranked by how close you are**: *N away* or *Mahjong!*
- Hands that need tiles that are **nearly gone** rank lower.
- **Hand probability**: a percent by each hand, with a green, amber or red dot, estimating how often you'd finish it.
- **Dead**: a hand that can no longer be made moves to the bottom.
- **Still need** lists the exact tiles each hand is missing.
- **Pin** keeps your target hand at the top.
- **Hide C** button: hides concealed (C) hands, for after you've exposed tiles.
- **Card page labels**: each hand says where it is on the printed card, such as *Page 2, Consecutive Run*.
- **Hide pairs** button: hides all hands that have pairs, for when you want hands jokers can help with.
- **Match #1** button: your rack is laid out in your best hand's groups, with faded tiles for the ones you still need.
- **View** shows the whole card with your top 3 hands highlighted, opened at your #1 pick.
- **Card** menu to switch cards when there is more than one (for example 2026 and 2027).

### Helpers

- **Best 3 to pass** for the Charleston. Tap the tiles, then **Confirm** to take them off your rack.
- **Safe to pass or discard**: tiles none of your top hands use.
- **Call helper**: says whether to call the last discard, and why.
- **Joker swap**: tells you when you can trade a tile for a joker on another rack.
- **Game log**: tap *I won with this hand* to track wins, points and the hands you make most.

### Settings and more

- **Settings** (the gear): *Simple*, *Everything*, or features one by one. **Bigger tiles** are there too.
- Scrolled down? **Pull the bar under the rack** to see the title and gear.
- **Works without internet** once opened, and **updates itself** when a new version or card is published.
- Works with **VoiceOver**: tiles are read by name.
- **Help and sharing** at the bottom of Settings: the how-to videos, the printable flyer, and **Share the app**.
- **Mahjong Guru**: double-tap the Guru on the lock screen.

### For the admin

Open **Settings**, tap **Admin** at the bottom and type the admin password. The gold **Admin** button jumps to the admin tabs:

- **Builder**: add or change hands by picking groups; move or rename sections.
- **Hands**: the card as text, Save card, Copy as JSON, Lock with password.
- **Publish**: publish the card to GitHub after a review of what changed, locked with the card password, or with **Publish without a password** so players see no password screen.
- **Cards**: start a new card year and choose the players' default card.
- **Backups**: restore any of the last 20 copies saved before each publish.
- **Help**: how to write a hand by hand.
- **Ask for the password** (in Settings): off at first, so phones stay signed in after the first unlock; turn it on to ask every time.
- **Starting settings for players** (in Settings): choose what new players see, such as *Simple*.

## Install on iPhone / iPad

Open the app link in Safari, tap **Share → Add to Home Screen**. It appears as **MJ Finder**. After the first visit it opens without internet.

## Files

| File | What it is |
|---|---|
| `mahjong.html` | The app |
| `index.html` | Short link; opens `mahjong.html` |
| `mahjong_hands.json` | The card (locked with the card password) |
| `mahjong_hands_YEAR.json` | Another year's card, if one is started |
| `mahjong_cards.json` | List of cards and the default (only once there is more than one card) |
| `backups/` | Copies of the card made before each publish or restore (newest 20 per card) |
| `sw.js` | Lets the app open without internet |
| `installapp.html`, `howtouseapp.html` and their `.mp4` videos | The two help videos |
| `flyer.pdf`, `qr.png` | Printable flyer and its QR code (both open apexfoundryworks.com/mahjong); linked from the home page |
| `flyer-source/` | Source for the flyer and QR code, and how to rebuild them |
| `mahjong_icon.png`, `mahjong_guru_*`, `mahjong_guru_voice.mp3` | Icon, Mahjong Guru pictures and sound |
| `manifest.webmanifest`, `icons/` | Makes the app installable, with 192 px and maskable 512 px icons. The 📲 Add to Home Screen button comes from `/assets/install.js` |
| `tests/` | Automatic checks (see below) |
| `mahjong.md`, `mahjong_updating_hands.md`, `mahjong_iphone_checklist.md` | Guides |
| `ARCHITECTURE.md` | Technical architecture: data formats, reading and writing the card, ranking engine, offline, tests |

## Tests

`tests/smoke.mjs` runs the real app with a made-up practice card (`tests/fixture_card.json`, not the NMJL card) and checks tile entry, ranking, Mahjong, the Charleston pick, dead tiles, calling, joker swaps, pinning, Settings, sharing, the game log, VoiceOver labels, admin tabs and offline use. GitHub runs it in Chrome and Safari engines on every change to this folder (**Actions → Mahjong smoke tests**).

```
cd mahjong/tests
npm install
npx playwright install chromium
npm test
```
