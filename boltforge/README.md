# BoltForge

Generates printable STL and 3MF fasteners from your own parameters. Runs in any browser (`index.html`, hosted at
apexfoundryworks.com/boltforge/) and as a Mac app (macOS 13+).

**The Mac app runs the web version.** `BoltForge.app` is a native window (`Sources/BoltForge`) that shows the bundled
`index.html`, so the Mac and web apps always have the same features. To update the Mac app after a web change, just rebuild it.
Exports, presets and favorites open the normal Mac save and open panels, and "Copy link" copies the public web link.
`FastenerKit` (pure-Swift geometry from the original native app) and its tests are still in the package but the app no longer uses them.
The sections below describe the original native app; the web app has everything they list and more (see VERSIONS.md).

## Build the app (BoltForge.app)
Xcode and `swift build` on their own only produce a bare Unix executable. The script below wraps it into a real
`.app` bundle (Info.plist, ad-hoc code signature) that you can double-click and drag to /Applications.

- **Easiest:** double-click `Build BoltForge.command` (it builds, then opens the app).
- **Terminal:** `./build_app.sh` then `open BoltForge.app`.
  - `UNIVERSAL=1 ./build_app.sh` for an Apple Silicon + Intel build.
  - `INSTALL=1 ./build_app.sh` also copies it to /Applications.
- Needs Xcode or the Command Line Tools (`xcode-select --install`), macOS 13+.
- If macOS says the app or the .command file cannot be opened, right-click it, choose Open, then confirm once.
- Running from Xcode (`open Package.swift`) or `swift run` still works for development; it loads `index.html` from this folder.
- Tests: `swift test`.

## Phase 1 contents
- Bolts: hex head, socket cap head (hex-key drive), threaded rod. Partial thread, left-hand, center hole.
- Nuts: hex and thin (jam). Chamfer on/off, flat-bottom option, thread lead-ins.
- Washers: small / normal / large (ISO 7092/7089/7093, interpolated for any diameter) or custom size, edge chamfer.
- Sizes: metric M2-M24 and imperial #6-1/2" (UNC / UNF), or custom diameter and pitch.
- Live 3D preview (drag to orbit, scroll to zoom), binary STL export in millimetres.

## Reset
**Reset all** (top of the left panel, or Shift-Command-R) puts every value, the size selection, the color and the view back to how they were when the app started.

## Color
Click the swatch for the gradient palette (drag in the square and on the hue bar, or pick a quick swatch), or type a hex value
such as `#E53935`. The color tints the picture cards and the 3D preview and is remembered between launches.
It is display only: STL files carry no color.

## Flat print mode (bolts)
Choose **Flat (lies on its side)** under Print mode. A flat is cut along the whole bolt, head included, so it lies on the plate
with the axis along X. Material is only removed, so the nut still threads on. "Flat cut depth" is measured from the major
thread radius (default 0.6 mm). The flat never cuts into the hex-key socket or the center hole (0.6 mm of wall is kept),
so for socket-cap heads the flat can be shallower than you asked for. The app warns when that happens.
The preview shows the exact print pose in this mode.

## Print orientation in the STL
Z = 0 is the bed. Bolts print head-down, so the drive socket faces the bed (a short bridge).
Nuts print flat. The preview defaults to "head up" so you can see the drive; tick "Print orientation" to see the exact STL pose.

## Clearance and fit (read this first if parts bind)
"Nut clearance (radial)" enlarges the nut thread. The default is **0.55 mm** (the PLA+ value). An earlier fit test strip on a Bambu P1S with Sunlu PLA+ 2.0 and a 0.4 mm nozzle picked 0.45 mm, the largest nut on the strip.
- **Material** picker: PLA+ 0.55, PLA 0.25, PETG 0.35, ABS/ASA 0.30, Resin 0.15 mm. Picking one sets the clearance (and the split-bolt pin clearance). Each material remembers its own values between launches, and its thread profile if you tick the box. *Back to the suggested values* undoes that.
- **Add clearance test print to plate** adds a short bolt and a strip of 7 hex nuts. The clearance is printed next to each nut ("55" means 0.55 mm). Pick the range: 0.15 to 0.45 mm or 0.35 to 0.65 mm (chosen for you when your clearance is 0.40 mm or more). Print it, find the nut that spins on smoothly without wobble, and type that value into Nut clearance. Large sizes split into shorter strips so they fit the plate.
- Too tight: raise it. Too loose: lower it. The app warns when the value is under 0.25 mm (may bind on FDM), under 0.15 mm (will likely fuse) or over 0.6 mm (loose).
- Slicer tips for a snug fit: enable elephant-foot compensation, use 0.12-0.16 mm layers, 3 or more walls, and calibrate flow.
- The nut thread also has a larger lead-in, and hex chamfers are smoother, so nuts start more easily.

## App icon
`Resources/AppIcon.icns` is copied into the app bundle by `build_app.sh`. To redraw it: `python3 tools/make_icon.py Resources` (needs Pillow + numpy).

## Phase 2, step 1: heads and drives
- **Heads:** hex, socket cap, button, countersunk, pan, knurled thumb, wing, set screw (grub) and threaded rod. Proportions follow ISO 7380 / 10642 / 7045 for the standard sizes and can be edited freely.
- **Drives** (socket cap, button, countersunk, pan, set screw): hex key, Torx, Phillips, slot, square (Robertson) or none. The recess faces the print bed, so it prints with no supports. Defaults scale from the ISO hex key size; type any size.
- **Slots are blind**: they stop 0.6 mm short of the rim. A slot through the rim would split the head in two, which this mesh method cannot represent.
- **Knurled thumb:** number of teeth and tooth depth. **Wing:** wing span (head diameter), wing thickness and height.
- Heads with fine detail use 96 angular steps instead of 48, so those bolts make larger STL files.
- Flat print mode works with every head; the flat never cuts into the drive.

## Phase 2, step 2: nuts and knobs
- **Nuts:** hex, thin (jam), square, flange, cap (acorn), wing, knurled thumb and star knob. Hex, thin and square follow the ISO / DIN tables. The flange, cap and knob styles are proportional to the bolt diameter and every dimension is editable.
- **Flange nut:** the round flange sits on the bed side. Set its diameter and thickness.
- **Cap nut:** the thread is a blind bore under a domed top. The open end sits on the bed.
- **Wing nut:** the wide edges of the wings are on the bed, so no supports are needed. Set span, wing thickness and height.
- **Knurled thumb nut:** tooth count and depth. **Star knob:** number of points and notch depth.
- The wing, knurled and star styles use 96 angular steps (bigger STL files). Every style keeps the same thread bore and clearance as the hex nut, so any nut fits any bolt of the same size.

## Phase 2, step 3: plate, 3MF, presets, square washer
- **Plate mode** (switch at the top of the controls): press **Add to plate** in Part mode to put the current part on the plate (up to 10 parts in total, with a count per entry). Parts are packed automatically on the build plate (default 256 × 256 mm, gap 4 mm), each in its print pose, and long parts are turned to run along the plate. **Edit** loads an entry back into the editor. The plate view shows the footprint of every part and warns when something does not fit.
- **Export:** STL (all parts merged into one file) or **3MF** (one object per part, in millimetres, with the display color). 3MF is also available for a single part in Part mode.
- **Presets:** *Presets > Save preset…* writes a JSON file with the part, size selection, color and the plate. *Load preset…* restores it. Files from older versions still load; missing values use their defaults.
- **Square washer:** choose *Square* in the washer controls; the outer size is then the side length.

## Phase 2, step 4: split bolt
- Tick **Split bolt (2 halves + 2 pins)** in the bolt controls. The bolt is cut lengthwise through its axis into two halves. Each half prints with its flat cut face on the bed, and each cut face has two blind pin holes. Two loose dowel pins print upright and join the halves.
- **Pins:** the diameter is automatic (about a third of the bolt diameter) or you can type it. *Pin clearance* is the gap per side between a pin and its hole (0.15 mm default). The pins are slightly shorter than the two holes together, so they never bottom out.
- **Thread:** switching split on selects the rounded profile ("fully round" thread); you can change it back to ISO.
- **Limits:** no drive recess and no center hole (the cut passes through the axis, and the pins take that place), and flat print mode is not used. A bolt thinner than about M5, or too short, gets halves without pin holes, and the app tells you. Short bolts get one pin hole instead of two.
- On the plate, each half and pin counts as its own part and is placed separately.

## Web version (BoltForge.html)
A single self-contained file that runs in any modern browser (no install, no server, works offline once saved). Open it in Safari, Chrome or Firefox; the Files app preview on iPhone cannot run it. The layout adapts to phones (use the **3D view** button to hide the preview and reach the options).
It uses the same geometry, presets and 3MF/STL export as the Mac app, plus a few extras that are web only:
- **Carriage bolt** head (dome with square neck; the length does not include the neck) and **lock nut** (prevailing-torque: tighter at the top of the bore).
- **Smooth thread runout** (partial thread blends into the shank) and **tip taper**.
- **Show a matching nut on the bolt** preview.
- **Favorites**: named part settings saved in the browser, with the material and color. *Copy link* next to a favorite makes a link that opens that exact part, with its name, on any device.
- Add it to the iPhone/iPad home screen from the browser's Share menu.
Not included in either version: eye bolts and a click-to-measure tool (dimensions show in the status line).

## Version 4.5 additions (web only)
- **Heads:** Square head, T-bolt (set head length and width), Eye ring (eye bolt, prints flat). Hex heads have a "Washer face" option and "High-detail corners" for smoother edges.
- **Standoff:** a new part type. Style "Standoff" has a threaded hole in one end and a stud on the other; "Coupling" has the thread through the whole body. Body hex or round.
- **Using it:** Undo and redo (Ctrl or Cmd+Z, add Shift to redo), Copy link (opens the exact part), Find size box, Units mm or inches (shown in inches, stored in mm), "Make the matching nut" and "Make the matching bolt".
- **Keys (press ? in the app):** P part or plate, T top view, R reset view, S export STL, M export 3MF, I inches.
- **Printing:** a Print tips panel for the part type (layer height, orientation, supports, walls), also shown after each download and written into the 3MF description, a strength estimate for bolts (rough guide, not a rating), and 3MF files that carry a title and description.
