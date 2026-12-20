# BoltForge versions

Current version: **4.13** (web and Mac) (shown next to the name in the web app, and as the version of BoltForge.app in Finder > Get Info).
"Mac" = the Swift app. "Web" = BoltForge.html / index.html. A dash means not in that app.

**Since Dec 16, 2026 the Mac app runs the web version**, so every row below, including the web-only ones, is in the Mac app too. The Mac column shows what the original native app had.

| Version | Date | What it added | Mac | Web |
|---|---|---|---|---|
| 1.0 | Dec 2026 | Hex, socket cap and threaded rod bolts, hex and thin nuts, washers. Metric M2-M24, imperial #6 to 1/2", coarse or fine, custom size. Left-hand, partial thread, center hole. Live 3D preview, binary STL export | yes | yes |
| 1.1 | Dec 2026 | Color picker, flat print mode (bolt lies on its side), Reset all, app icon, build script for the .app | yes | yes |
| 2.0 | Dec 2026 | Heads: button, countersunk, pan, knurled thumb, wing, set screw. Drives: hex key, Torx, Phillips, slot, square. Nuts: square, flange, cap, wing, knurled, star knob. Round or square washers. Plate of up to 10 parts, 3MF export, JSON presets | yes | yes |
| 2.1 | Dec 2026 | Split bolt: two lengthwise halves plus two dowel pins | yes | yes |
| 3.0 | Dec 2026 | Web version: one self-contained HTML file, runs in any browser with no install | - | yes |
| 3.1 | Dec 2026 | iPhone layout (responsive), "3D view" on/off button, bottom export bar | - | yes |
| 4.0 | Dec 2026 | Fit and printability: nut clearance default 0.3 mm, material picker (PLA+, PLA, PETG, ABS/ASA, Resin), fit test strip, fit warnings, remembered clearance, smoother hex chamfers, wider nut thread lead-in | yes | yes |
| 4.0 | Dec 2026 | Carriage bolt head, lock nut, smooth thread runout, tip taper, matching-nut preview on the bolt, favorites, home-screen icon | - | yes |
| 4.1 | Dec 2026 | Trapezoidal (Acme-like) and square thread profiles, weight estimate, plate bill of materials, bolt + nut + washer quick set, favorites export and import, strength warnings, offline service worker for hosted use | - | yes |
| 4.2 | Dec 2026 | Fit test strip widened to 7 nuts: 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45 mm | yes | yes |
| 4.3 | Dec 2026 | Richer status bar: thread summary, material and clearance in use, filament length, rough print time, plate fit marker (green check or red cross); web also shows the loaded favorite and an unsaved-changes dot | yes | yes (unsaved dot web only) |
| 4.4 | Dec 2026 | Status bar layouts: labeled rows (Part, Size, Print, Plate, File) in the web app on wide screens; a one-line summary with a Details toggle on phones and in the Mac app | yes (summary + Details) | yes (both) |
| 4.5 | Dec 2026 | New heads: square head, T-bolt, eye bolt (prints flat). Washer-faced hex head and a high-detail corners option. Standoffs (thread hole + stud) and couplings, hex or round. Undo and redo, copy link, find-a-size box, keyboard shortcuts (press ?), inches display, make-matching nut or bolt. Slicer hints per part type, strength estimate in newtons and kg, 3MF with title and description | - | yes |
| 4.6 | Dec 2026 | Fit tested on the P1S with Sunlu PLA+ 2.0 and 0.4 mm nozzle: the 0.45 mm nut on the strip fit best, so PLA+ and the default clearance are now 0.45 mm | yes | yes |
| 4.7 | Dec 2026 | PLA+ and the default nut clearance are now 0.55 mm (was 0.45 mm). The "nut will be loose" warning now starts above 0.6 mm instead of 0.5 mm | yes | yes |
| 4.8 | Dec 2026 | Clearance test print: the 7 test nuts are now one strip with the clearance printed next to each nut, and a second range covers 0.35 to 0.65 mm | - | yes |
| 4.9 | Dec 2026 | Each material remembers its own nut and pin clearance, and its thread profile if you want, with a button to go back to the suggested values. Before, switching material lost your tuned value | - | yes |
| 4.10 | Dec 2026 | Copy link next to each favorite, so a saved setup can be shared. Favorites also keep the material and color, and opening a shared link shows its name | - | yes |
| 4.11 | Dec 2026 | Print tips after each download: layer height, orientation, supports and walls for that part or plate. They can be turned off, and are also in the Print tips panel (was Slicer hints) and the 3MF description | - | yes |
| 4.12 | Dec 2026 | PLA+ and the default nut clearance are now 0.60 mm, the best fit on the printed clearance test. The "nut will be loose" warning now starts above 0.65 mm | yes | yes |
| 4.13 | Dec 2026 | 📲 Add to Home Screen button in the More menu: one tap to install on Android, Chrome and Edge, and a short guide with an arrow to the right Safari button on iPhone, iPad and Mac. Hidden once installed. Real app manifest and icons (192 px and maskable 512 px) | - | yes |

When the version changes, also change the BoltForge icon's `data-version` in the homepage app view (`index.html`, search for `data-id="boltforge"`), so Home Screen users see the blue "new version" dot.

## Not built
Click-to-measure, print-in-place, web worker, precise print-time estimate, other languages.

## Known status
- The Mac app (web version in a native window) builds and runs on macOS with `./build_app.sh`.
- Version 4.5 shapes (eye bolt, T-bolt, standoffs) are checked for closed, valid meshes by tests but not yet printed.
- PLA+ nut clearance 0.60 mm was the best fit on a printed clearance test. Other materials still use estimated values; print the clearance test to tune them.
