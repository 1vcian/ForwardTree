#!/bin/sh
# Wraps the Safari build in an Xcode project with a macOS app and an iOS app.
# Needs a Mac with Xcode. The project is written to build/safari/ and is not
# kept in git: it is generated again from src/ and safari/ every time.
#
#   sh scripts/safari.sh           generate the project
#   sh scripts/safari.sh --build   also compile both apps, unsigned, to check they build
#   sh scripts/safari.sh --store   the edition for the App Store, in build/safari-store/:
#                                  the extension without the sponsor and coffee links
set -e
cd "$(dirname "$0")/.."

edition=safari
compile=no
for option in "$@"; do
  case "$option" in
    --store) edition=safari-store ;;
    --build) compile=yes ;;
    *) echo "Unknown option: $option" >&2; exit 1 ;;
  esac
done

if [ "$edition" = safari-store ]; then
  node scripts/build.mjs safari --store
else
  node scripts/build.mjs safari
fi

rm -rf "build/$edition"
xcrun safari-web-extension-converter "dist/$edition" \
  --project-location "build/$edition" \
  --app-name "Forward Tree" \
  --bundle-identifier me.1vcian.ForwardTree \
  --swift --copy-resources --no-open --no-prompt --force

project="build/$edition/Forward Tree"

# The app the converter writes is a placeholder: one sentence and a button.
# Ours (safari/) says whether the extension is on, how to turn it on, and has
# a working model of it to try. Its files take the place of the converter's.
cp -R safari/Resources/ "$project/Shared (App)/Resources/"
cp safari/ViewController.swift "$project/Shared (App)/ViewController.swift"

# The converter also enlarges the extension's small icon for the app, and
# leaves its own version number and the oldest systems it knows. Put ours
# instead: sharp icons, the manifest's version, and the first systems whose
# Safari can run the extension (26.2: the Navigation API).
node scripts/make-icons.mjs --app-icons "$project/Shared (App)/Assets.xcassets"
version=$(node -p "require('./src/manifest.json').version")
sed -i '' \
  -e "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = $version;/" \
  -e "s/IPHONEOS_DEPLOYMENT_TARGET = [^;]*;/IPHONEOS_DEPLOYMENT_TARGET = 26.2;/" \
  -e "s/MACOSX_DEPLOYMENT_TARGET = [^;]*;/MACOSX_DEPLOYMENT_TARGET = 14.0;/" \
  "$project/Forward Tree.xcodeproj/project.pbxproj"

# What the App Store asks of the apps themselves: the Mac one names its
# category, and both say they bring no encryption of their own, which answers
# the export question otherwise asked at every upload.
/usr/libexec/PlistBuddy \
  -c "Add :LSApplicationCategoryType string public.app-category.utilities" \
  "$project/macOS (App)/Info.plist"
for app in "macOS (App)" "iOS (App)"; do
  /usr/libexec/PlistBuddy \
    -c "Add :ITSAppUsesNonExemptEncryption bool false" "$project/$app/Info.plist"
done

if [ "$compile" = yes ]; then
  xcodebuild -project "$project/Forward Tree.xcodeproj" \
    -scheme "Forward Tree (macOS)" -configuration Release \
    -derivedDataPath "build/$edition/derived" \
    CODE_SIGNING_ALLOWED=NO build
  xcodebuild -project "$project/Forward Tree.xcodeproj" \
    -scheme "Forward Tree (iOS)" -configuration Release \
    -sdk iphonesimulator -destination "generic/platform=iOS Simulator" \
    -derivedDataPath "build/$edition/derived" \
    CODE_SIGNING_ALLOWED=NO build
fi

echo "Xcode project: $project/Forward Tree.xcodeproj"
