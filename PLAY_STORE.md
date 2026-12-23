# Publishing HyperFocus: Brain Games on Google Play

Everything the Play Console asks for is prepared in this repo. This is the
order to do it in.

| Item | Where |
|---|---|
| Package name | `com.thinkbloom.braingames` (permanent once published; changed from `com.tilebloom.mahjong` in 4.0.0, before the first release) |
| Target SDK | 37 (Play requires 36+ from 31 Aug 2026) · min SDK 26 (Android 8) |
| Signed bundle (AAB) | built by the **Release** workflow, or signed by hand (below) |
| Store text | `fastlane/metadata/android/en-US/*.txt` |
| Icon, feature graphic, phone and tablet screenshots | `fastlane/metadata/android/en-US/images/` (regenerate: `node tools/store-assets.mjs`) |
| Privacy policy | `www/privacy.html` (also in the app: Settings → Privacy policy) |

## 1. Keys: keep the upload key safe

Releases are signed with an **upload key** (`tilebloom-upload.jks`, alias `upload`).
Keep the keystore file and its password in a password manager. **Never commit them.**
Google Play App Signing holds the real app-signing key. If the upload key is
ever lost, you can ask Google to reset it from Play Console → *Setup → App signing*.

To let GitHub Actions sign releases, add four repository secrets
(GitHub → repo → *Settings → Secrets and variables → Actions → New repository secret*):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | output of `base64 -w0 tilebloom-upload.jks` (macOS: `base64 -i tilebloom-upload.jks`) |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | the same password |

Then run **Actions → Release (signed AAB for Google Play) → Run workflow** and
enter a version such as `1.0.0`. Download `play-store-release` from the run. It
contains the signed `.aab`, a signed `.apk` for sideload testing, and `mapping.txt`.
Every run gets a higher `versionCode` automatically, which Play requires.

**Signing an AAB by hand** (for example the unsigned one from the *Test & build* workflow):

```bash
jarsigner -keystore tilebloom-upload.jks -signedjar tilebloom-signed.aab \
  hyperfocus-release-UNSIGNED.aab upload
jarsigner -verify tilebloom-signed.aab
```

Local builds can also sign: create `android/keystore.properties` (git‑ignored):

```
storeFile=/absolute/path/tilebloom-upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

and run `npx cap sync android && cd android && ./gradlew bundleRelease`.

## 2. Play Console

1. **Developer account.** Create it at play.google.com/console (one-time fee, identity verification).
   *Personal* accounts created after Nov 13, 2023 must run a **closed test with at least 12
   testers for 14 days in a row** before they can publish to production. *Organization*
   accounts (with a D-U-N-S number) currently skip this.
2. **Create app:** name *HyperFocus: Brain Games*, default language English (US), **Game**, **Free**.
3. **App signing:** accept *Play App Signing*. Upload the first AAB and Play registers your upload key from it.
4. **Testing → Internal testing:** create a release, upload the `.aab`, add yourself as a tester,
   install from the opt-in link, and play a few levels on a real phone.
5. **Testing → Closed testing** (personal accounts): add 12 or more testers (a Google Group or an
   email list), roll out the same AAB, and keep it running for 14 days. Fix anything testers report.
6. **Production:** apply for production access, then roll out.

## 3. Policy forms: suggested answers

All of these reflect what the app actually does. Check them before you submit.

**Privacy policy URL.** Play needs a public web address. Options:
make this repo public and enable GitHub Pages (then use `https://<user>.github.io/tilebloom/privacy.html`),
or paste `www/privacy.html` into any free page host (Google Sites works). Fill in a contact
email on the store listing, because the policy refers to it.

**App access:** all functionality is available without special access (no login).

**Ads:** No, the app contains no ads.

**Content rating (IARC questionnaire):** Category *Game* (puzzle). Violence, fear, sexuality,
gambling, language, controlled substances, user interaction / chat, sharing location,
digital purchases: **No** to all. Expected rating: *Everyone / PEGI 3*.

**Target audience:** 13+ is simplest. If you include under‑13 age groups, the app must also
follow the Families policy. HyperFocus has no ads and collects no data, so it should qualify,
but you'll answer extra questions.

**Data safety:**
- Does your app collect or share any required user data types? **No.**
- (Progress is stored only on the device and never transmitted. On‑device storage isn't
  "collection" under Play's definition.)
- Is all data encrypted in transit? Not applicable (nothing is transmitted).
- Account deletion: not applicable (no accounts).

**Government / financial / health / news apps:** No.

**Store listing:**
- App name: `title.txt` ("HyperFocus: Brain Games"; the label under the icon is "HyperFocus") · Short description: `short_description.txt` · Full description: `full_description.txt`
- App icon: `images/icon.png` (512×512) · Feature graphic: `images/featureGraphic.png` (1024×500)
- Phone screenshots: `images/phoneScreenshots/1–8.png` · Tablet: `images/tenInchScreenshots/1–8.png` (regenerate with `node tools/store-assets.mjs`; captions as DESIGN-v5 §6.10, look as DESIGN-v6; run it again after any screen changes) · Icons, launcher sets, light and dark splash screens: `node tools/make-icons.mjs` (the mark and the wordmark are in `tools/brand.mjs`)
- App Store keywords, if the iOS app ships: `fastlane/metadata/en-US/keywords.txt` (at most 100 characters)
- Before the 6.0 icon and the name HyperFocus go on the listing: run a similarity and trademark search on both (DESIGN-v6 §15)
- Category: **Games → Puzzle** · Tags: Puzzle, Brain games or Logic if offered, Word, Number / Math, Offline
- Headline numbers: **3,000 levels, in groups of ten,** across fifteen brain games, then endless play. Short description (78 of 80): "Daily brain games: memory, focus, logic, word and math puzzles to play offline" Allowed words: brain games, for all ages, easy to read, no time pressure; nothing about health, ageing or getting cleverer (see Copy rules). Never use the name of another publisher's word game in the listing, keywords or screenshots.
- Credits: the word games use SCOWL (Kevin Atkinson, permissive notice in `www/licenses.html`) and `cuss` (MIT) as a build-time filter; nothing is sent anywhere, so Data safety is unchanged. Present play time as information, never as a deadline.
- Copy rules: describe it as focus *training* and *practice*, with no claims about effects outside the game and no health claims (Play policy on misleading claims). The word list is in `docs/DESIGN-v2.md` §1 and `tests/copy.test.js` checks the store text and the app. The app says "HyperFocus is for practice and fun. It is not a medical product." Never present it as a test of ability.
- Contact email: yours (required)

## 4. Before every release

- CI must be green: unit tests, end-to-end tests in Chromium and WebKit, Android emulator
  tests (debug + signed release build), and the iOS simulator launch.
- Install the signed APK from the release run on a real phone and play a level.
- Release notes go in `fastlane/metadata/android/en-US/changelogs/default.txt` (at most 500
  characters). `versionCode` comes from the workflow run number, so add a
  `changelogs/<versionCode>.txt` only when a specific build needs its own notes.
- Store limits: title ≤ 30 characters, short description ≤ 80, full description ≤ 4,000
  (`tests/copy.test.js` checks them).
- In-app review (v3): the native sheet only, at three moments (3-star free-play results, stage
  complete, a solved daily word), after 8 sessions on 3 days, at most 3 times a year. Check on an
  internal-test build that it appears once the conditions are met.

## 5. Automatic uploads to Google Play (Internal testing)

The *Release* workflow can sign the AAB and upload it, with its mapping file and release
notes, straight to a Play track. One-time setup:

1. **The first upload must be manual.** Google's API can't create an app or accept its very
   first AAB. Upload one signed AAB in Play Console under *Test and release → Testing →
   Internal testing* first.
2. **Create a service account.** Go to [Google Cloud Console](https://console.cloud.google.com/).
   Pick or create a project, then enable the **Google Play Android Developer API**
   (*APIs & Services → Library*). Under *IAM & Admin → Service accounts → Create service
   account*, create an account and skip the optional roles. Open the account and use
   *Keys → Add key → JSON* to download the key file.
3. **Give it access in Play Console.** Go to *Users and permissions → Invite new users* and enter
   the service account's email, which ends in `iam.gserviceaccount.com`. Under *App
   permissions*, add HyperFocus and tick **Release to testing tracks**. Tick **Release to
   production** only if you want that. Then click *Invite user*. The permission can take a
   few minutes to apply.
4. **Add the GitHub secrets.** Add the four signing secrets from section 1, plus one more:

   | Secret | Value |
   |---|---|
   | `PLAY_SERVICE_ACCOUNT_JSON` | the whole contents of the JSON key file |

5. **Publish.** Go to *Actions → Release (signed AAB for Google Play) → Run workflow*. Leave
   the version blank to use `package.json`'s, and keep the track on **internal**. Status
   **completed** sends the build to your internal testers right away. Use **draft** while the
   app has never been through review, because Play rejects completed releases for draft apps.

Release notes come from `fastlane/metadata/android/en-US/changelogs/default.txt`, cut to
500 characters. The version code is 1000 + the run number, so it always goes up. Delete the
downloaded JSON key file once it's stored as a secret.
