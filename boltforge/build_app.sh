#!/bin/bash
# Builds BoltForge in release mode and wraps it into a real macOS app bundle: BoltForge.app
#
#   ./build_app.sh                 build BoltForge.app next to this script
#   UNIVERSAL=1 ./build_app.sh     Apple Silicon + Intel in one app
#   INSTALL=1 ./build_app.sh       also copy it into /Applications
set -euo pipefail
cd "$(dirname "$0")"

NAME="BoltForge"
APP="$NAME.app"

if ! command -v swift >/dev/null 2>&1; then
    echo "Swift was not found. Install Xcode from the App Store, or run:  xcode-select --install" >&2
    exit 1
fi

ARCHFLAGS=()
if [ "${UNIVERSAL:-0}" = "1" ]; then ARCHFLAGS=(--arch arm64 --arch x86_64); fi

echo "==> Compiling (release)..."
swift build -c release ${ARCHFLAGS[@]+"${ARCHFLAGS[@]}"}
BIN="$(swift build -c release ${ARCHFLAGS[@]+"${ARCHFLAGS[@]}"} --show-bin-path)/$NAME"
[ -f "$BIN" ] || { echo "Build finished but $BIN was not found" >&2; exit 1; }

echo "==> Assembling $APP ..."
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/$NAME"
chmod +x "$APP/Contents/MacOS/$NAME"
printf 'APPL????' > "$APP/Contents/PkgInfo"
[ -f Resources/AppIcon.icns ] && cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
# The app runs the web version, so it always has the same features.
[ -f index.html ] || { echo "index.html (the web app) is missing" >&2; exit 1; }
cp index.html "$APP/Contents/Resources/BoltForge.html"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key><string>en</string>
    <key>CFBundleName</key><string>BoltForge</string>
    <key>CFBundleDisplayName</key><string>BoltForge</string>
    <key>CFBundleIdentifier</key><string>com.example.boltforge</string>
    <key>CFBundleExecutable</key><string>BoltForge</string>
    <key>CFBundleIconFile</key><string>AppIcon</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
    <key>CFBundleShortVersionString</key><string>4.11</string>
    <key>CFBundleVersion</key><string>51</string>
    <key>LSMinimumSystemVersion</key><string>13.0</string>
    <key>LSApplicationCategoryType</key><string>public.app-category.graphics-design</string>
    <key>NSPrincipalClass</key><string>NSApplication</string>
    <key>NSHighResolutionCapable</key><true/>
    <key>NSSupportsAutomaticGraphicsSwitching</key><true/>
</dict>
</plist>
PLIST

# Ad-hoc sign so macOS (especially Apple Silicon) will launch the bundle, and clear download quarantine flags.
if command -v codesign >/dev/null 2>&1; then
    codesign --force --deep --sign - "$APP" >/dev/null 2>&1 && echo "==> Signed (ad-hoc)" || echo "==> codesign skipped"
fi
xattr -cr "$APP" 2>/dev/null || true

if [ "${INSTALL:-0}" = "1" ]; then
    rm -rf "/Applications/$APP"
    cp -R "$APP" "/Applications/$APP"
    echo "==> Installed to /Applications/$APP"
fi

echo
echo "Done:  $(pwd)/$APP"
echo "Open it with:  open \"$APP\"   (or double-click it in Finder)"
