# Spike 4 — "hello receipt" on the Sunmi V2 Pro

**Question.** Can the handheld print Arabic text and a scannable QR code, drawn as one bitmap
(plan E1), through the Sunmi printer library?

**Method.** A tiny Android app (plain `Activity`, no Compose) that draws a 384-px-wide receipt
with Android's own text layout, shows it on screen and prints it through `ReceiptPrinter`
(`SunmiReceiptPrinter` is the only file that knows the vendor SDK). Sample data only; the app
does no arithmetic. Device: Sunmi V2 Pro, serial V222205B03254, Android 7.1.2 (API 25).

Run (on the owner's Mac the JDK is not on the PATH, so it is named for this command only):

```
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n sa.minicashier.spike.receipt/.MainActivity --ez print true
```

`local.properties` (not committed) holds `sdk.dir=<Android SDK root>`.

**Result.**

- The app builds with AGP 9.5.2, Gradle 9.9.2 (wrapper checksum pinned), built-in Kotlin, JDK 17,
  `compileSdk` 36 and `minSdk` 25. Unit tests (4) and Android Lint (warnings are errors) pass.
- The receipt bitmap is correct on the device screen: Arabic is shaped and right-to-left, item
  rows put the name at the reading start and the amount at the end.
- The printer service accepted the bitmap and reported success (`print result: Printed`,
  2026-11-25 18:55 device time).
- **Owner check, done on 2026-11-25:** the owner scanned the printed QR with his phone and it
  returned the encoded text; the Arabic on paper is clear, joined and right-to-left, and the
  totals are correct.

**Findings that shape Step 5**

1. Drawing the receipt as a bitmap works; the printer's text mode is not needed for Arabic.
   The device ROM ships Noto Naskh Arabic. The real app bundles its own font anyway
   (apps/android/CLAUDE.md rule 17), so a ROM update cannot change the receipt.
2. A left-to-right value inside Arabic text is reordered by the bidirectional algorithm: the
   date `2026-11-25T16:00:00Z` was drawn as `25T16:00:00Z-11-2026`. Dates, numbers with
   separators and ids must be wrapped (`leftToRight()`), and the receipt golden image in
   Step 5 must contain such values.
3. `com.sunmi:printerlibrary` 1.0.24 binds the built-in printer service
   (`woyou.aidlservice.jiuiv5`) on this device; `printBitmap` then `lineWrap` prints and feeds.
4. `java.util.Base64` does not exist on API 25. The device never needs it: the server sends
   the QR text ready-made.
5. Android Lint's `GradleDependency`, `AndroidGradlePluginVersion` and `OldTargetApi` checks are
   switched off: they fail the build when a new version appears upstream. This happened during
   the spike: AGP 9.5.3 was released and turned CI red on an unchanged build (run 45651136676).
6. Not measured yet: confirm-to-print time (target under 3 seconds, plan Step 5).
7. Owner note for Step 5: the real receipt shows the issue time as Riyadh local time in a
   readable format, not as ISO UTC. The time itself still comes from the server.

Closed by `docs/DECISIONS.md` D-10.
