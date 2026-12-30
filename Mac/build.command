#!/bin/bash
# Build a new standalone local rehearsal bundle. Never install or replace an app.
set -eu
umask 077
cd -P -- "$(dirname -- "$0")"
if [ "$(uname -s)" != Darwin ]; then
    echo "This optional launcher must be compiled on macOS." >&2
    exit 1
fi
src="../180-Live.html"
if [ ! -s "$src" ]; then
    echo "Keep the Mac folder next to 180-Live.html in the extracted project." >&2
    exit 1
fi
if ! grep -Fq "connect-src 'none'" "$src" || ! grep -Fq "default-src 'none'" "$src"; then
    echo "The rehearsal page is missing its offline content restrictions." >&2
    exit 1
fi
if ! xcode-select -p >/dev/null 2>&1 || ! xcrun --find swiftc >/dev/null 2>&1; then
    echo "Install Apple Command Line Tools or Xcode, or open 180-Live.html directly." >&2
    exit 1
fi
plutil -lint Info.plist
output=$(mktemp -d "$PWD/RehearsalBuild.XXXXXX")
bundle="$output/180 Live Rehearsal.app"
contents="$bundle/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
cp Info.plist "$contents/Info.plist"
cp "$src" "$contents/Resources/180-Live.html"
export MACOSX_DEPLOYMENT_TARGET=13.0
xcrun --sdk macosx swiftc -swift-version 5 -parse-as-library -O Launcher.swift PreviewCamera.swift \
    -framework AVFoundation -framework CoreImage -framework CoreMedia -framework AppKit -framework WebKit -framework UniformTypeIdentifiers \
    -o "$contents/MacOS/Rehearsal"
codesign --sign - --force --timestamp=none "$bundle"
codesign --verify --strict "$bundle"
printf '\nBuilt for local rehearsal only. Open in Finder:\n%s\n' "$bundle"
