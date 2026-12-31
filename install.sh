#!/bin/sh
# Installs the latest Binder on macOS or Linux:
#   curl -fsSL https://raw.githubusercontent.com/TheTahsinShahriar/Binder/main/install.sh | sh
set -eu
base=https://github.com/TheTahsinShahriar/Binder/releases/latest/download
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

case "$(uname -s)" in
  Darwin)
    curl -fL "$base/Binder-macos-universal.dmg" -o "$tmp/Binder.dmg"
    hdiutil attach -quiet -nobrowse -mountpoint "$tmp/mnt" "$tmp/Binder.dmg"
    rm -rf /Applications/Binder.app
    cp -R "$tmp/mnt/Binder.app" /Applications/
    hdiutil detach -quiet "$tmp/mnt"
    # The app is not notarized; without this macOS refuses to open it.
    xattr -dr com.apple.quarantine /Applications/Binder.app
    echo "Binder is in your Applications folder."
    ;;
  Linux)
    [ "$(uname -m)" = x86_64 ] || { echo "Only x86_64 Linux builds exist." >&2; exit 1; }
    mkdir -p "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons"
    curl -fL "$base/Binder-linux-x86_64.AppImage" -o "$HOME/.local/bin/binder-app"
    chmod +x "$HOME/.local/bin/binder-app"
    curl -fsSL https://raw.githubusercontent.com/TheTahsinShahriar/Binder/main/app-icon.svg -o "$HOME/.local/share/icons/binder.svg"
    printf '[Desktop Entry]\nType=Application\nName=Binder\nExec=%s\nIcon=%s\nCategories=Utility;\n' \
      "$HOME/.local/bin/binder-app" "$HOME/.local/share/icons/binder.svg" > "$HOME/.local/share/applications/binder.desktop"
    echo "Binder is installed. Find it in your app menu."
    ;;
  *)
    echo "Unsupported system. On Windows use install.ps1." >&2
    exit 1
    ;;
esac
