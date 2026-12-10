#!/bin/sh
# Wraps the Safari build in an Xcode project with a macOS app and an iOS app.
# Needs a Mac with Xcode. The project is written to build/safari/ and is not
# kept in git: it is generated again from src/ every time.
#
#   sh scripts/safari.sh           generate the project
#   sh scripts/safari.sh --build   also compile the macOS app, unsigned, to check it builds
set -e
cd "$(dirname "$0")/.."

node scripts/build.mjs safari
rm -rf build/safari
xcrun safari-web-extension-converter dist/safari \
  --project-location build/safari \
  --app-name "Forward Tree" \
  --bundle-identifier me.1vcian.ForwardTree \
  --swift --copy-resources --no-open --no-prompt --force

project="build/safari/Forward Tree"

# The converter enlarges the extension's small icon for the app, and leaves
# its own version number and the oldest systems it knows. Put ours instead:
# sharp icons, the manifest's version, and the first systems whose Safari can
# run the extension (26.2: the Navigation API).
node scripts/make-icons.mjs --app-icons "$project/Shared (App)/Assets.xcassets/AppIcon.appiconset"
version=$(node -p "require('./src/manifest.json').version")
sed -i '' \
  -e "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = $version;/" \
  -e "s/IPHONEOS_DEPLOYMENT_TARGET = [^;]*;/IPHONEOS_DEPLOYMENT_TARGET = 26.2;/" \
  -e "s/MACOSX_DEPLOYMENT_TARGET = [^;]*;/MACOSX_DEPLOYMENT_TARGET = 14.0;/" \
  "$project/Forward Tree.xcodeproj/project.pbxproj"

if [ "$1" = "--build" ]; then
  xcodebuild -project "$project/Forward Tree.xcodeproj" \
    -scheme "Forward Tree (macOS)" -configuration Release \
    CODE_SIGNING_ALLOWED=NO build
fi

echo "Xcode project: $project/Forward Tree.xcodeproj"
