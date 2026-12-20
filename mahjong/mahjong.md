# Mahjong URLs
## Mahjong App
- https://apexfoundryworks.com/mahjong/

## Mahjong Install App
- https://apexfoundryworks.com/mahjong/installapp.html

## Mahjong How to Use App
- https://apexfoundryworks.com/mahjong/howtouseapp.html

## Flyer and QR code

- **QR code:** `qr.png` in this folder opens https://apexfoundryworks.com/mahjong/
- **Flyer:** `flyer.pdf` in this folder (https://apexfoundryworks.com/mahjong/flyer.pdf), a two-sided Letter flyer for the Mahjong group.
  - **Front:** "Find your best hand. Fast.", an app screenshot, How it works (tap in your tiles, see your best hands, pick one and play), the QR code and "Ask the Mahjong Guru for the password."
  - **Back:** 12 reasons players love it (decide faster, great for learning, easy to use anywhere, built for your group), plus a practice-tool note and an official-card note.
- **Edit the flyer:** change `flyer-source/flyer.html`, then rebuild the PDF and QR code with the steps in [flyer-source/README.md](flyer-source/README.md). The older copies in the MahjongHandFinder folder on the Mac still have the Center Line Sports QR code, and the old Claude design canvas (claude.ai/artifact/T6cCXkQEerWWPVScQV3wgR) probably does too, so don't print from them.
- **Printing:** two-sided, flip on long edge. Use color on heavier paper or cardstock so the QR code scans easily.
- The flyer leaves out the card year so it stays current. If the app's link ever changes, make a new QR code and update the flyer.

# Mahjong Hand Finder – Features

## Entering tiles

- **Tap tiles to add them.** The switch above the tiles decides where a tap goes:
  - **My rack** – your own tiles (up to 14). Tap a rack tile to take it back.
  - **Dead tiles** – tiles other players have discarded or exposed. The last one you tap is treated as the current discard.
  - **Their jokers** – when another player exposes a group with a joker, tap the tile that joker stands for.
- **Pull-down bar:** after you scroll down, a small bar appears under the rack. Pull it down (or tap it) to show the title, gear and Admin button above the rack without losing your place. Push it up, tap it again or keep scrolling to hide them.
- **Undo** steps back one change (tiles, dead tiles or jokers). **Clear** empties your rack.
- **New game** clears your rack, dead tiles, their jokers and your pinned hand in one tap. Undo brings the game back.
- **Share hand** sends a link to your rack (and your dead tiles) by Messages, email or anything on the share sheet. Opening the link loads that rack; **Undo** brings back the tiles you had.
- **Deal a practice hand** deals 14 random tiles, for practicing hand choice and Charleston passes.

## Game

The **Game** tab is for use at the table. It fits your rack, a tile pad, one line of advice and your top 3 hands on one phone screen. It shares tiles, dead tiles and Undo with Play.

- **Start**: tap your 13 tiles after the Charleston (or enter them in Play, which has the Charleston tips).
- **They threw** is on whenever you're waiting. Tap each tile others throw or expose. The advice says whether to call the last one; if you do, tap **I called it**.
- **I drew**: tap it on your turn, then the tile you drew. The advice names a tile to throw, outlined on your rack. Tap **I threw it**, or tap a different tile on the rack. The pad then goes back to **They threw** by itself.
- If you're East, tap your 13 tiles, then **I drew** and your 14th.
- The tile you throw is counted as dead. In Play, the same happens when you **Confirm** one tile from a full rack of 14.
- A gold outline on the pad marks tiles your #1 hand still needs. Tap a hand to see it on the card.
- **Hide C**, **Hide pairs** and **Pin** set in Play also apply here. Dead tiles are always counted in Game, even when that setting is off.
- To mark jokers on other racks, use **Their jokers** in Play. Game then tells you when you can swap.
- **Exposed groups** are locked on your rack, with a blue edge and a lock on the first tile. **I called it** locks the group you called for. To lock a group yourself, such as one you exposed before switching to Game, tap **Expose a group**, tap its tiles, then **Lock**. Tap a locked group there to unlock it. Locked tiles are never suggested as a throw, and a tap on one doesn't throw it.
- Each hand shows where it is on the printed card, such as *Page 2, Consecutive Run*.
- If the page reloads during a game, it opens in Game again.

## Practice

The **Play**, **Game** and **Practice** tabs are at the top of the main screen. The app opens in Play unless you were in the middle of a game.

- Practice deals 13 random tiles and hides the tips. The screen turns blue so it isn't mistaken for a real game. Your real rack, dead tiles and Undo are left alone and come back when you tap **Play**.
- **Full Charleston** or **One pass**: the switch at the top of Practice, remembered on the phone. Changing it deals new tiles.
- **Full Charleston**: pass 3 to the right, 3 across and 3 to the left. Then tap **Keep passing** for the second Charleston (left, across, right) or **Stop here**. Last is the courtesy pass: the player across says how many tiles they'll trade, 0 to 3, and you can pass up to that many or none. Three other racks are dealt from the same set, and each passes the 3 tiles MJ Finder would pick for it, so you receive what a sensible player would let go. The tiles you receive are outlined on the rack. After the last pass, choose your hand and tap **Compare with MJ Finder**. Each pass is judged against the rack you had at that moment; tap **Why** under a pass for the reasons. The other players always agree to the second Charleston, and blind passes are not included.
- **Drag** a tile to move it. **Tap** a tile to mark it to pass (3 at most, never a joker). With a keyboard: arrow keys move a tile, Enter marks it.
- Choose the hand you'd go for. The **Page** tabs above the list match the pages of the printed card (the page set for each section in the admin Builder). Then tap **Compare with MJ Finder**. Your hand and the app's are shown one above the other, each with its rank (like **#7**) beside the name.
- **Chance**: after Compare, each hand also shows its hand probability (see Results), worked out from the 13 tiles you were dealt, before passing (in a full Charleston, from your 13 tiles after it). A line below says which hand has the better chance. Sometimes that's yours even when MJ Finder ranks another hand #1, because ranking goes mostly by tiles away. The percents are hidden while you choose and don't change your score or streak.
- **Good passes**: each tile that matches one of the app's best 3, or that sets the top 5 hands back no more than the app's tile would.
- **Streak**: goes up when your hand is in the top 3 and at least 2 of 3 passes are good (two thirds of the tiles you passed in a full Charleston, such as 6 of 9 or 12 of 18). Both kinds of round share one streak. Otherwise it starts over. **New tiles** skips a round without changing the streak.
- The hand and passes come from the same ranking as Play. Hide C, Hide pairs and Pin are ignored.

## Settings

Tap the **gear** in the header to choose which features you want. Settings are saved on each phone.

- **Simple** – just your rack, the ranked hands and **Still need**. Hides the other helpers and the Dead tiles / Their jokers switch.
- **Everything** – all helpers on.
- Or turn features on and off one at a time. The switches are on four tabs (**Display**, **Charleston**, **During play**, **Extras**); the number under each tab shows how many of its features are on, like 6/6:

| Group | Setting |
|---|---|
| Display | Bigger tiles and text (5 tiles per row in the picker), Hide C button, Hide pairs button, Match #1 button |
| Charleston | Best 3 to pass, Safe to pass or discard |
| During play | Still need, Rank by real chances, Hand probability, Pin a target hand, Dead tiles, Call helper, Their jokers and joker swap |
| Extras | Share hand, Game log, Deal a practice hand, Mahjong Guru sound |

**Help and sharing** (bottom of Settings, always shown): **How to use (video)**, **How to install (video)**, **Printable flyer (PDF)** and **Share the app**, which opens the share sheet with apexfoundryworks.com/mahjong (or copies the link). The videos and flyer open in a separate view with Done, so your rack stays as it was; they need internet. The version, the card year (for example *2026 card*) and the build stamp are shown under them.

The **Call helper** needs **Dead tiles**: turning the call helper on also turns Dead tiles on, and turning Dead tiles off also turns the call helper off.

**Simple and Everything stay in step with new features:** if a setup was chosen with Simple or Everything, features added in later updates follow that choice (off for Simple, on for Everything).

**Personal settings:** **Bigger tiles** and **Ask for the password** (admin only) stay as you set them when you tap Simple or Everything, and they aren't part of the card's starting settings.

- **Ask for the password** (off at first, shown after the admin signs in): while it's off, a phone asks for the card password once and then stays signed in, and asks again only if the card password changes. Turn it on to ask every time the browser is closed. The card file itself stays locked, and the admin password is separate.

**Starting settings:** the card can include starting settings chosen by the admin. A player who hasn't changed anything follows them, and changing a personal setting alone doesn't count as a change. Once a player changes a setting, their own choices stay; **Use the card's starting settings** goes back. Without starting settings in the card, everything is on.

## Results

- **Best hands to go for** – every hand on the card, ranked. Hands that need tiles that are nearly gone, or more jokers than are left, rank lower than hands the same number of tiles away.
- **N away / Mahjong! / Dead** – how many tiles a hand still needs. **Dead** means a pair or single it needs can no longer be made (all copies are gone, and jokers can't fill pairs or singles). Dead hands move to the bottom.
- **Hand probability** – the percent beside *N away* estimates your chance of finishing that hand if you go for it. It shows once you have 13 tiles and updates with every change. Green is 25% or more (better than an even share of a 4-player game), amber is 8% to 24%, red is under 8%. Your phone plays out about 1,200 random games from your rack, counting the tiles still unseen, jokers, which discards you could call, and the chance another player wins first. It's an estimate: it can't see other racks and doesn't count Charleston passes, so expect percents to rise as you pass. Marking dead tiles sharpens it. It doesn't change the order of the hands.
- Under each hand: faded tiles are ones you still need; a purple **J** means one of your jokers fills that spot.
- **Still need** – the exact tiles missing, like "3 Crak ×3". A red ring means none are left for a pair or single; an amber ring means only one is left.
- **Pin** – keeps your target hand at the top. **Unpin** lets the list re-rank. The pass suggestions favor the pinned hand.
- **Hide C**, **Hide pairs** and **Match #1** are buttons in one row above the hands. Tap one to turn it on (green with a check) and again to turn it off.
- **Hide C** – hides concealed (C) hands, for after you've exposed tiles.
- **Card page labels** – each hand's title says where it is on the printed card, such as *Page 2, Consecutive Run*.
- **Exposed groups** – **Expose** under the rack locks a group you've put face up: tap its 3 to 6 tiles (one kind of tile, jokers allowed), then **Lock**. **I called it** locks the called group by itself. While a group is locked, concealed hands and hands without a matching group are hidden (a note above the hands says how many), and the pass and discard suggestions never include its tiles. To unlock, tap **Expose**, then the group. Undo, Clear and New game work as usual.
- **Hide pairs** – hides every hand with exactly two of a tile together as printed, such as FF, 11 or DD. 2026 doesn't count as a pair.
- **Match #1** – lays out your rack in the top hand's groups as printed, like 222 · 5555 · DDDD. Faded tiles are the ones you still need (tapping them does nothing), jokers sit in the spots they fill, and tiles the hand doesn't use go below under **Not in this hand**. It follows along when the top hand changes, or stays on your pinned hand. Off, the rack goes Bams, Craks, Dots, Winds, Other.
- **Card** menu – shown when there is more than one card (for example 2026 and 2027). Pick the one you're playing.
- **View** – shows the whole card with your top 3 hands highlighted (gold 1, silver 2, bronze 3). Swipe or tap Next for other pages; tap a hand for its description; **Show all rows** removes the blur.

## Helpers

- **Best 3 to pass** – for the Charleston. The app tries taking out each tile and suggests the 3 that hurt your top hands least. It never suggests a joker and prefers to keep tiles in pairs and singles.
- **Safe to pass or discard** – tiles none of your top 3 hands use.
- The tiles in both lists are the same size as your rack tiles. **Tap the ones you're passing or discarding** (tap again to unmark), then tap **Confirm** to take them all off your rack at once. The suggestions don't change until you confirm. Undo puts them all back.
- **Last discard** (call helper) – after you tap a discard in Dead tiles mode, a box says:
  - **Call it** – it completes a group of 3 or more for one of your top exposed (X) hands. **I called it** moves the tile to your rack and locks the group as exposed.
  - **Call it for Mahjong!** – it finishes a hand.
  - **Don't call it** – with the reason: it's only needed for a pair or single, or the hand is concealed (C), so it can only be called for Mahjong.
  - With 14 tiles on your rack, it reminds you to take your own discard off first.
- **Joker swap** – if a joker on another rack stands for a tile you hold, a box tells you to swap it on your turn. It warns you if your top hand needs that tile in a pair or single. **I swapped it** puts the joker on your rack and marks your tile dead.

## Game log

- When a hand shows **Mahjong!** with 14 tiles on your rack, tap **I won with this hand** to save it.
- **Game log** (below the hands) shows your wins, total points, points per win, wins this week, the hands you make most, and your last 20 wins.
- **Remove the last win** undoes a mistaken save; **Clear the log** (tap twice) starts over. The log is saved on each phone.

## Other

- **Works without internet** once the app has been opened once.
- **VoiceOver:** tiles are read by name ("Remove 2 Bam from your rack"), the tile count and the best hand are announced as they change, and the Settings panel keeps keyboard focus inside it while open.
- **Fast on older phones:** tested with a 70-hand card; each tap takes under about 60 ms even on a phone several times slower than a new one.
- **What's new:** after an update with new features, a card at the top lists everything the app can do, grouped (Entering tiles, Best hands, Helpers, Settings and more), once. **Got it** closes it; **See what's new** in Settings shows it again. New players don't see it. Features that are switched off are marked "turn on in Settings".
- **Updates itself** – when a new version of the app or the card is published, the app picks it up the next time it opens. If it's already open, a bar says **A new version is ready** with an **Update** button.
- **Mahjong Guru** – double-tap the Guru on the lock screen to hear "Let's play… Maaahhh-jooong!".
- **Admin mode** – open Settings, tap **Admin** at the bottom and type the admin password. A gold **Admin** button at the top jumps to the admin tabs (Builder, Hands, Publish, Cards, Backups, Help). In admin mode, Settings also has **Open the admin tools**, **Ask for the password** and **Use my settings for players**. See `mahjong_updating_hands.md` for editing and publishing the card.

## Files

| File | What it is |
|---|---|
| `mahjong.html` | The app |
| `index.html` | Short link; opens `mahjong.html` |
| `mahjong_hands.json` | The card (locked with the card password) |
| `mahjong_hands_YEAR.json` | Another year's card, if you start one |
| `mahjong_cards.json` | The list of cards and which one is the default (only once there is more than one card) |
| `backups/` | Copies of the card made before each publish or restore (newest 20 per card) |
| `sw.js` | Lets the app open without internet |
| `installapp.html`, `howtouseapp.html` and their `.mp4` videos | The two help videos |
| `mahjong_icon.png`, `mahjong_guru_*`, `mahjong_guru_voice.mp3` | Icon, Mahjong Guru pictures and sound |
| `tests/` | Automatic checks GitHub runs on every change |
| `mahjong_iphone_checklist.md` | A 2-minute check to run on a real iPhone after big updates |
| `README.md` | Overview: links, the full feature list, files and tests |
| `mahjong_updating_hands.md` | How to edit, publish, back up and restore the card |

# Mahjong Hand Finder – Pattern Format

How to write card hands for the app. The easiest way is the **Hand builder** in admin mode, which writes the pattern for you. This section is for typing patterns by hand on the **Hands** tab. A pattern without exactly 14 tiles shows a clear error.

## Card rules

| Card rule | How to write it |
|---|---|
| "-or-" alternatives / "Any 1 or 2 Suits" | `222/1 444/1 6666/1 8888/1 -or- 222/1 444/1 6666/2 8888/2` |
| Kongs match pair / "Pair 3, 6 or 9" | `FF 369p/1 pppp/2 pppp/3 p=3,6,9` |
| Any 2 numbers in one suit | `ppppp/1 qqqqq/1 DDDD/2` (`p` and `q` are always different numbers) |
| Opposite dragon | Give the dragon its own suit tag, e.g. `99/1 DDDD/2` |
| Any wind, any dragon | `FFF wwww FFF yyyy` |
| 7 consecutive numbers | Letters now run `a` to `i`, e.g. `aa/1 bb/1 … gg/1` |
| Quints | `11111/1` works; the fifth tile is filled by a joker |
| Number with matching dragon | `aD/1 aD/2 aD/3` |

## How they display

On the card view, these show the way the card prints them. For example, `369p` with `p=3,6,9` shows as **3369**, "any dragon" shows as **D**, and "-or-" appears between the two versions. When a hand matches one way of making it, the tiles shown under it are for that way.

## More information

The full list is also on the **Help** tab in admin mode.

## How to write a hand

The card loads from `mahjong_hands.json`. Each hand there looks like this, grouped into sections:

```json
{"name": "Year mix", "pattern": "FF 2026/1 2222/2 6666/3", "concealed": false, "points": 25}
```

Use **Open JSON file** to load your own file from your phone, or edit the text on the **Hands** tab (admin mode).

In the text box: one hand per line, `Name | pattern | X or C | points`. A line starting with `#` starts a new section (like a card heading).

### Patterns

The pattern is groups separated by spaces, 14 tiles in all. A suit tag after a slash says which suit a group uses: groups tagged `/1` share one suit, and `/1`, `/2`, `/3` are always different suits. The app tries every suit.

- `1`–`9`: fixed numbers, e.g. `222/1`
- `a b c d e f g h i`: consecutive numbers. If `a` is 4, `b` is 5… e.g. `aaa/1 bbbb/1`. Limit the start with `n=1,3,5`. Shown on the card as 1 2 3…
- `p` and `q`: "any number", the same everywhere it appears, e.g. kongs that match a pair: `FF 369p/1 pppp/2 pppp/3 p=3,6,9`. `p` and `q` are always different numbers: `ppppp/1 qqqqq/1 DDDD/2`
- `D`: the dragon that matches the group's suit (Crak → Red, Bam → Green, Dot → Soap). For an opposite dragon, give it a different suit tag than the numbers: `99/1 DDDD/2`
- `y`: any one dragon; `w`: any one wind, e.g. `FFF wwww FFF yyyy`
- `R` red, `G` green, `0` soap (also the zero in a year, e.g. `2026/1`)
- `N E W S`: winds; `F`: flower. Quints like `11111/1` work; the fifth tile has to be a joker.
- `-or-` between two patterns makes one hand with two ways to make it, e.g. `222/1 444/1 6666/1 8888/1 -or- 222/1 444/1 6666/2 8888/2`. Use this for "Any 1 or 2 Suits".

### Jokers

Jokers only count in groups of 3 or more of the same tile, so singles, pairs and mixed groups like `NEWS` or `2026` need real tiles.

### Description

Each hand can have a `"description"`, like `"Any 2 Suits"`. It shows in blue after the pattern. In the text box it is the 5th field:

```
Year mix | FF 2026/1 2222/2 6666/3 | X | 25 | Any 3 Suits
```

### Row

Each hand has a `"row"`, its line number within its section on the card (1 = first hand under the heading). Hands are shown in row order, and the text box keeps them in that order.

### Total rows

Each section has a `"totalrows"`, the number of hands under that heading. **Copy as JSON** fills it in for you.

### Page and section order

Each section has a `"page"` (which panel of the card it is on) and a `"sectionorder"` (its place in the list of sections, 1 = first). In the text box the page goes on the heading line, like `# 2026 | page 1`, and the section order is the order of the headings.

### Locking with a password

**Lock with password** makes a scrambled copy of your hands that can only be read with the password. Save it as `mahjong_hands.json` and share it. Whoever opens it is asked for the password once per browser session. Edits made while a locked card is open last only for that session.

# American Mahjong Tile Set

A standard American mahjong set has **152 tiles**.

| Category | Tiles | Copies of each | Total |
|---|---|---|---|
| **Bams** (bamboo) | 1–9 | 4 | 36 |
| **Craks** (characters) | 1–9 | 4 | 36 |
| **Dots** (circles) | 1–9 | 4 | 36 |
| **Winds** | North, East, West, South | 4 | 16 |
| **Dragons** | Red, Green, White (Soap) | 4 | 12 |
| **Flowers** | 8 different designs, all count as "Flower" | — | 8 |
| **Jokers** | Joker | 8 | 8 |
| **Total** | | | **152** |

## Notes

- **Suits:** 108 tiles — 27 different suit tiles with 4 of each.
- **Dragons:** each dragon goes with a suit — Red with Craks, Green with Bams, White (Soap) with Dots. Soap also counts as **0** in year hands like 2026.
- **Flowers:** the designs differ, but any flower can be used as any other.
- **Jokers:** unique to American mahjong. Some sets also include blank tiles or spares, which aren't used in play.
