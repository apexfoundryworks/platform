# Mahjong Hand Finder – Updating the Hands

How hand changes are saved, and how to publish them so everyone gets the new card.

---

## Admin tabs

Open **Settings** (the gear, top right), tap **Admin** at the bottom and type the admin password to sign in to admin mode. A gold **Admin** button appears at the top right, next to the gear; tap it to jump to the admin tabs:

| Tab | What's there |
|---|---|
| **Builder** | The Hand builder: pick a section, add or change hands, move or rename sections |
| **Hands** | The card as text, Save card, Open JSON file, Copy as JSON, Lock with password |
| **Publish** | GitHub token, Publish without a password, card password, Publish to GitHub, Forget token |
| **Cards** | The list of cards, start a new card year, make a card the players' default |
| **Backups** | Show backups and restore one |
| **Help** | How to write a hand by hand |

The **Admin mode** bar above the tabs has **Change admin password** and **Sign out**. The app remembers the last tab you used until you close it.

---

## 1. Where your edits are saved

Changes made in the **Builder** or **Hands** tab are saved only in the browser on the device where you made them. They are **not** saved to a file you can see in the Files app or Finder.

| Where you edited | Where it's kept |
|---|---|
| iPhone / iPad – Safari | Safari's website data for `apexfoundryworks.com` |
| iPhone / iPad – Home Screen icon | That web app's own storage (separate from Safari) |
| Mac | The website data of the browser you used (Safari, Chrome…) |

- Each device and each browser has its **own copy**. Nothing syncs between them.
- **Locked card:** while a locked card is open, edits last only until you close the app or the browser tab.

### When saved edits can disappear

- Clearing website data (e.g. **Settings → Safari → Clear History and Website Data**).
- Safari may delete a website's saved data if you haven't used the site in Safari for a few days. Apps opened from the Home Screen aren't affected the same way.

> **Treat your local edits as a draft.** Publish them (below) so they're safe and everyone gets them.

---

## 2. Everyone else reads `mahjong_hands.json` on GitHub

Players' apps load the card from:

```
https://apexfoundryworks.com/mahjong/mahjong_hands.json
```

They only see your changes after that file is replaced with your new version.

If there is more than one card, `mahjong_cards.json` lists them and says which is the default. Players get the default card unless they pick another from the **Card** menu.

Every time the app opens, it checks this file. If it has changed, the app switches to the new card (players type the card password once to open a new locked card). If there's no internet, the app uses the copy saved on the phone.

If you have **unpublished edits** on a device, that device keeps them when a newer file appears, and shows a note. Publish your edits, or tap **Reload mahjong_hands.json** (Hands tab) to throw them away and use the GitHub version.

---

## 3. Get the contents of your card

Both buttons are in admin mode on the **Hands** tab.

| Button | What you get |
|---|---|
| **Copy as JSON** | Plain, unlocked JSON. Anyone who opens the file can read it. |
| **Lock with password** | A scrambled copy that needs the password. **Use this one** – the live file is locked. |

### Lock with password, step by step

1. Tap **Lock with password**.
2. Type a password (at least 6 characters) in **Password** and **Type it again**. **Lock** turns on when they match.
3. Tap **Lock**. The box now shows the locked contents in a text area, with two buttons:
   - **Copy locked JSON** – copies all of it.
   - **Download file** – saves it as `mahjong_hands.json`:
     - **iPhone / iPad:** goes to **Files → Downloads**
     - **Mac:** goes to your **Downloads** folder

> **Download only works on the GitHub site** (`apexfoundryworks.com/mahjong/`). In the Claude preview, downloads are blocked – use **Copy locked JSON** there.
>
> If copying is blocked, the text in the box is selected for you – press and hold (or **Cmd+C**) to copy it.

> **No password recovery.** If you forget the lock password, the locked file can't be opened. Keep an unlocked copy safe.

---

## 4. Publish it to GitHub

Pick one. **A** is the easiest.

**A. Publish to GitHub button (in the app)**
One-time setup, on each device you publish from:
1. On github.com: your picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name it **MJ Finder**, pick an expiration, choose **Only select repositories** → **apexfoundryworks/platform**.
3. Permissions → Repository permissions → **Contents: Read and write**. Tap **Generate token** and copy it.
4. In the app: admin mode → **Publish** tab → paste the token → **Save token**. It's saved only on that device.

Each time:
1. Make your changes and tap **Save card**.
2. Type the **card password** and tap **Publish to GitHub**.
3. The app lists what changed compared with the GitHub version (hands added or changed, sections moved or renamed). Check it, then tap **Confirm publish**.
4. The app saves the old file to `mahjong/backups/`, then uploads the new locked `mahjong_hands.json`. Only the newest 20 backups are kept.

If the password doesn't match the file on GitHub, the app stops and asks you to type it again. Do that only if you mean to **change** the card password.

**Publish without a password:** turn on **Publish without a password** above the password box, then tap **Publish to GitHub** and **Confirm publish**. The card is uploaded unlocked: players open it with no password screen, and anyone with the link can read the hands. To lock it again, turn the switch off, type a card password, type it again in the box that appears, and publish.

**More than one card (for example 2026 and 2027):** on the **Cards** tab, type the card password, type the new year and tap **Start new card**. It starts as a copy of the hands open now, and the app switches to it so you can edit and publish it. Players keep the current card and can pick either one from the **Card** menu above their results. When the new card should be what everyone sees first, open it and tap **Make this the players' default card**. The list of cards is kept in `mahjong_cards.json`. Each card has its own backups.

**Starting settings for players:** tap the **gear**, set up the features you want new players to start with (for example **Simple**, or switches on each tab), and tap **Use my settings for players** (admin mode only). Then publish the card. The publish review lists "players' starting settings changed". Players who already changed their own settings keep theirs. With more than one card, each card has its own starting settings.

**Rename a section:** in the **Hand builder**, pick the section, tap **Rename section**, type the new name and tap **Save name**. Then publish.

**Restore a backup:** **Backups** tab → **Show backups** → pick a date → tap **Restore** twice. The current file is backed up first, so a restore can be undone the same way. With more than one card, each backup is labeled with its card (for example "2027 card"), and it's restored to that card.

**Reload mahjong_hands.json** (Hands tab) reads the file straight from GitHub, so you see a publish right away. Players get it within about a minute.

If the device is lost, or the token expires, delete it on the same GitHub token page and make a new one. **Forget token on this device** removes it from the app.

**B. Send it to Claude**
Paste the copied text in the chat. Claude saves it as `mahjong_hands.json` and pushes it to the `mahjong/` folder of `apexfoundryworks/platform`.

**C. Edit on github.com**
1. Open `mahjong/mahjong_hands.json` in `apexfoundryworks/platform` on github.com.
2. Tap the **pencil** (Edit).
3. Select all, paste the new contents.
4. Tap **Commit changes**.

**D. Upload the downloaded file**
Upload the `mahjong_hands.json` you downloaded to the `mahjong/` folder of `apexfoundryworks/platform` on GitHub, replacing the old one.

After a minute or two, everyone gets the new card the next time they open the app. A phone that already saved an older card may need a reload.


---

## 5. Changing the passwords

There are two passwords:

| Password | Used for |
|---|---|
| **App (card) password** | What players type on the **This App is Locked** screen |
| **Admin password** | Admin mode (the **Admin** button at the bottom of Settings) |

### Change the app (card) password

**Easiest – with Publish to GitHub:**

1. Open the app and unlock it with the **current** password, so your hands are loaded.
2. Open **Settings** and tap **Admin** at the bottom to sign in to admin mode.
3. Open the **Publish** tab and type the **new** password in **Card password**. Tap **Publish to GitHub**.
4. The app says it isn't the password of the file on GitHub. Type the new password again in the box that appears and tap **Publish to GitHub**, then **Confirm publish**.

**Without the Publish button:**

1. Unlock the app and sign in to admin mode as above.
2. Open the **Hands** tab and tap **Lock with password**.
3. Type the **new** password twice (**Lock** turns on when they match), then tap **Lock**.
4. Tap **Copy locked JSON** or **Download file**, and publish it as the new `mahjong_hands.json` (section 4, options B–D).

With more than one card, each card file has its own password. Change it on each card you want to update.

After a minute or two, the app asks for the new password. Anyone who already unlocked it keeps going until they close the app; next time they'll need the new one. **Tell your players the new password.**

### Change the admin password

1. Sign in to admin mode with your current admin password.
2. Tap **Change admin password** in the Admin mode bar and type the new one twice.
3. Publish the card (**Publish** tab, section 4). With more than one card, publish each card that should use the new admin password.

The admin password is stored inside the card file, so it changes everywhere once the file is updated.

> **Changing both?** Change the admin password first. Then one publish with the new card password updates both together.

---

## Quick checklist

- [ ] Sign in to admin mode (Settings → Admin)
- [ ] Tap **Admin** (top right) to jump to the admin tabs
- [ ] Make changes on the **Builder** tab
- [ ] **Hands** tab → **Save card**
- [ ] **Publish** tab → card password → **Publish to GitHub** → check the changes → **Confirm publish** (backup made automatically)
- [ ] On the **Hands** tab, tap **Reload mahjong_hands.json** and check the new hands appear
- [ ] Changing what new players see? **Gear → choose → Use my settings for players**, then publish
- [ ] Something wrong? **Backups** tab → **Show backups** → **Restore**

---

## Automatic checks

Every time something in the `mahjong` folder is pushed to GitHub, GitHub runs `mahjong/tests/smoke.mjs` in Chrome and Safari engines with a made-up practice card. It checks that the card file is valid and that tile entry, ranking, Mahjong, the Charleston pick, dead tiles, calling, joker swaps, pinning, New game, the Simple and Everything settings, starting settings from the card, sharing a hand, the game log, VoiceOver labels, the pull-down bar and offline use still work. See the results on github.com under **ai → Actions → Mahjong smoke tests**. A red ✗ means a change broke something.

**If a website publish stalls:** GitHub's own publish step sometimes gets stuck copying files and gives up after 10 minutes. A small workflow (`.github/workflows/pages-retry.yml`, **Retry failed website publish** under Actions) re-runs it automatically, up to two more times. If it still fails, open **ai → Actions → pages build and deployment**, pick the failed run and tap **Re-run jobs**.

After a big update, run `mahjong_iphone_checklist.md` on a real iPhone.

**What's new card:** the list of new features lives in `mahjong.html` (`NEWS`, near the game log code). Changing its `id` (a date) shows the card once more to every returning player, so update the list and the `id` together when adding features, and keep the **Features** list in `README.md` the same.
