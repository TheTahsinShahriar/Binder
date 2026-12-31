#!/usr/bin/env bash
# Lists Binder in Android's share sheet for text, which is how links are shared.
set -euo pipefail
manifest=$(find src-tauri/gen/android/app/src/main -name AndroidManifest.xml | head -n1)
filter='<intent-filter><action android:name="android.intent.action.SEND" /><category android:name="android.intent.category.DEFAULT" /><data android:mimeType="text/plain" /></intent-filter>'
sed -i "0,/<\/activity>/s##${filter//\//\\/}</activity>#" "$manifest"
# A second share must reach the running app instead of opening another copy.
grep -q 'android:launchMode=' "$manifest" || sed -i '0,/<activity/s##<activity android:launchMode="singleTask"#' "$manifest"
grep -q 'android.intent.action.SEND' "$manifest"
