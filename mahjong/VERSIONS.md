# Mahjong Hand Finder versions

Current version: **2.23** (shown at the bottom of **Settings**, with the build stamp, for example *Mahjong Hand Finder v2.20 · 2026 card · build 20261220-0400*).

The version number changes for each release. The build stamp changes every time the page is published, and phones use it to offer the update.

| Version | Date | What it added |
|---|---|---|
| 1.0 | Dec 2026 | Tap tiles onto a rack, every hand on the card ranked by how close you are (*N away* or *Mahjong!*), jokers, colored card patterns, password-locked card files, Home Screen icon |
| 1.1 | Dec 12, 2026 | Hand builder for the admin: pick a section, then a hand; section pages; Description before Exposed or concealed |
| 1.2 | Dec 12, 2026 | Mahjong Guru (double-tap to hear "Mahjong"), build stamp and update check so Home Screen apps get new versions |
| 1.3 | Dec 12, 2026 | Publish to GitHub button with automatic backups and restore; the card is checked on every open, and unpublished admin edits are kept |
| 2.0 | Dec 13, 2026 | Works offline; dead tiles; Best 3 to pass and Safe to pass for the Charleston; Still need list; hide concealed hands; publish review; call helper; joker swap; real-chance ranking; pin a hand; new game; practice deal; bigger tiles; more than one card |
| 2.1 | Dec 13, 2026 | Settings with Simple and Everything presets, starting settings from the card, switches on tabs (Display, Charleston, During play, Extras) |
| 2.2 | Dec 13, 2026 | Admin tabs (Builder, Hands, Publish, Cards, Backups, Help) and a gold Admin button; sign in with 5 taps on the title or the gear; more space above the title on iPhone; the Guru now says "Let's play" first |
| 2.3 | Dec 13, 2026 | Pass suggestions as rack-size tiles (tap one to take it off the rack); pull-down bar under the rack shows the title and gear after scrolling |
| 2.4 | Dec 13, 2026 | Faster ranking, Share hand link, game log, VoiceOver labels, What's new card after updates, smaller videos |
| 2.5 | Dec 15, 2026 | New address apexfoundryworks.com/mahjong (offline and updates work there); no empty space under short Settings tabs; on phones each hand's title has its own line; version shown in Settings |
| 2.6 | Dec 15, 2026 | Help and sharing at the bottom of Settings: How to use and How to install videos, the printable flyer (PDF), and Share the app |
| 2.7 | Dec 15, 2026 | The version line at the bottom of Settings also shows which card year is loaded, for example *v2.7 · 2026 card* |
| 2.8 | Dec 16, 2026 | **View** opens the card scrolled to your #1 pick, whichever hand you tapped View on |
| 2.9 | Dec 18, 2026 | **Hide all hands that have pairs**; pass and discard suggestions wait for **Confirm**; **Match my rack to the #1 hand**; **Ask for the password** can be turned off to stay signed in on a phone |
| 2.10 | Dec 18, 2026 | **Match my rack to the #1 hand** lays the rack out in that hand's groups, with faded tiles for the ones still needed and unused tiles below |
| 2.11 | Dec 18, 2026 | **Admin** button at the bottom of Settings replaces the 5 taps on the title or gear; **Ask for the password** moved into the admin section; the gear opens Settings right away |
| 2.12 | Dec 18, 2026 | The three checkboxes above the hands are now one row of buttons: **Hide C**, **Hide pairs**, **Match #1** |
| 2.13 | Dec 18, 2026 | **Play / Practice** switch at the top. Practice deals 13 tiles with no tips: arrange them, choose a hand and 3 to pass, then compare with MJ Finder's answer. Keeps a streak, and leaves the real rack alone |
| 2.14 | Dec 18, 2026 | Practice: **You** and **MJ Finder** are full-width rows, one above the other, with each hand's rank (like *#7*) beside the name, so the comparison fits on a phone without scrolling. **Page tabs** above the list of hands match the pages of the printed card |
| 2.15 | Dec 18, 2026 | **Hand probability**: a percent with a green, amber or red dot by each hand, estimated by playing out random games from your rack. Updates as tiles change; can be turned off in Settings |
| 2.16 | Dec 18, 2026 | Practice: after **Compare**, your hand and MJ Finder's each show their hand probability, with a line saying which has the better chance. Hidden while you choose |
| 2.17 | Dec 19, 2026 | Practice: **Full Charleston**. Pass 3 right, 3 across and 3 left, with tiles coming in from three other racks each time, then choose a hand and see all 9 passes compared with MJ Finder's. **One pass** keeps the short round |
| 2.18 | Dec 19, 2026 | Practice: the optional **second Charleston** (left, across, right) with a choice to stop after the first, and the **courtesy pass** across |
| 2.19 | Dec 19, 2026 | **Game** tab: rack, tile pad, one line of advice and the top 3 hands on one phone screen. **They threw** and **I drew** replace switching between rack and dead tiles, and your own discards now count as dead |
| 2.20 | Dec 20, 2026 | **Card page labels** on each hand, such as *Page 2, Consecutive Run*. **Exposed groups**: **I called it** locks the called group on your rack, and **Expose** locks or unlocks one by hand. Only hands you can still make are shown, and passes and throws never come from a locked group |
| 2.21 | Dec 20, 2026 | **📲 Add to Home Screen** button under the title and on the password screen: a short guide with an arrow to the right Safari button on iPhone (iOS 26 and earlier), iPad and Mac, and one-tap install on Android. Hidden once installed. App manifest with 192 px and maskable 512 px icons |
| 2.22 | Dec 20, 2026 | **Ask for the password** is off by default: after the first unlock, phones stay signed in until the card password changes. The admin can turn it on in Settings |
| 2.23 | Dec 20, 2026 | Admin **Publish** tab: **Publish without a password** uploads the card unlocked, so players see no password screen. Publishing with a password again locks it |

## How to release a new version

1. Change `APP_VERSION` in `mahjong.html` (search for `APP_VERSION=`).
2. Add a row to the table above, and change **Current version**.
   Also change the Mahjong icon's `data-version` in the homepage app view (`index.html`, search for `data-id="mahjong"`), so Home Screen users see the blue "new version" dot.
3. If players should hear about it, add the feature to the **What's new** card (`NEWS` in `mahjong.html`) and to the README feature list.
