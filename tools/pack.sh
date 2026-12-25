#!/bin/sh
# Puts the built game and Electron together in FOLDER, for this computer's system. Run `npm run build` first.
#
#   tools/pack.sh FOLDER
set -eu
folder=$1
cd "$(dirname "$0")/.."
mkdir -p "$folder"
cp -R node_modules/electron/dist/. "$folder/"
rm -f "$folder/resources/default_app.asar" "$folder/chrome-sandbox"
mv "$folder/electron" "$folder/landfall"
app="$folder/resources/app"
mkdir -p "$app/electron"
cp -R dist "$app/dist"
cp electron/main.cjs "$app/electron/"
cp package.json LICENSE "$app/"
mkdir -p "$app/licenses/mote"
cp vendor/mote/LICENSE* "$app/licenses/mote/"
