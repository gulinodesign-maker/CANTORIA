#!/usr/bin/env bash
set -euo pipefail
out="$(realpath -m "${1:?Indica il percorso dello ZIP}")"
cd "$(dirname "$0")"
zip -q -r "$out" .gitignore README.md package.json package-lock.json capacitor.config.json archive-source.sh web tests scripts android \
  -x 'android/.gradle/*' '*/build/*' 'android/local.properties' 'android/.idea/*' \
     'android/capacitor-cordova-android-plugins/*' 'android/app/src/main/assets/public/*' \
     'android/app/src/main/assets/capacitor.*.json' 'android/app/src/main/res/xml/config.xml' \
     '*.p12' '*.jks' '*.keystore'
