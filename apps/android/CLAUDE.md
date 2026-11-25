# Android cashier app (thin client)

Kotlin and Jetpack Compose. Four screens: enrol, sign-in, sell, result/print (plan E7). The server computes all money.
These rules are advisory unless marked [fixed]; the better-way rule in the root `CLAUDE.md` applies.
Rule ids and tool names marked † were not verified in research: confirm them against the pinned versions.

## Commands

The app's Gradle project is created in Step 5. Until then the proven toolchain lives in `spikes/4-hello-receipt/` (Gradle 9.9.2 wrapper, AGP 9.5.2 with built-in Kotlin, JDK 17) and its commands are the model:

- All checks so far (unit tests, Android Lint with warnings as errors, debug build): `./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug` (from the repository root: `npm run android:check`)
- One test class: `./gradlew :app:testDebugUnitTest --tests '<package>.<Class>'`
- Install and start on the connected device: `adb install -r app/build/outputs/apk/debug/app-debug.apk`, then `adb shell am start -n <applicationId>/.MainActivity`
- Format, static analysis, receipt golden test, staging APK: defined in Step 5 with the app project
- On the owner's Mac the JDK is not on the PATH: prefix Gradle commands with `JAVA_HOME=/opt/homebrew/opt/openjdk@17`. `local.properties` (not committed) holds `sdk.dir`.

## Decided in Step 1 (`docs/DECISIONS.md` D-10, D-11)

- `minSdk` 25 (the Sunmi V2 Pro is API 25). The later SoftPOS SDK needs 26 or higher and a newer device.
- Printing: `com.sunmi:printerlibrary` behind `ReceiptPrinter`; the receipt is one 384-px bitmap drawn with Android's text layout.
- Left-to-right values (dates, numbers with separators, ids) inside Arabic text are wrapped so that they are not reordered; the receipt golden image must contain such values.
- The receipt shows the server's issue time as Riyadh local time in a readable format (owner note, 2026-11-25).
- Screenshot and golden tool: Roborazzi on Robolectric native graphics. Prove it with AGP 9.5 and Arabic shaping before any app code; the fallback is a golden test on the device.
- Android Lint: `GradleDependency`, `AndroidGradlePluginVersion` and `OldTargetApi` stay off (an upstream release must not turn CI red).

## Still to decide before writing app code (Step 5)

- Navigation: Navigation 3 or a hand-written `when` over a sealed `Screen` state (four linear screens).
- Static analysis: Compose Rules through ktlint, or detekt. Compose Rules 0.5+ targets detekt 2.0 alpha builds.
- Keystore behaviour on the V2 Pro vendor ROM (needed for rule 14).
- The real `applicationId` (it never changes after the first release build).

## Rules

1. Two layers: `ui` (screens and ViewModels) and `data` (repositories and sources). No domain layer, one Gradle module. Check: architecture test on imports.
2. Every data source sits behind a repository interface. UI code never touches the network, DataStore or the printer SDK directly. Check: architecture test.
3. One screen-level ViewModel exposes one `StateFlow` of an immutable UI state (data class, or sealed interface for exclusive states). Check: ViewModel tests assert on `value`.
4. No one-off events from ViewModel to UI. Printed, failed and unknown are states. Check: no `Channel` or `SharedFlow` in `ui`†.
5. A screen is `XRoute(viewModel)` plus a stateless `XScreen(state, onEvent, modifier)`. Check: Compose Rules `ViewModelForwarding`, `ModifierMissing`.
6. Collect with `collectAsStateWithLifecycle`. No `Context` or `Activity` in a ViewModel; no `AndroidViewModel`. Check: Android Lint, import ban†.
7. [fixed O1, O2] No money arithmetic on the device. An amount is an opaque `Halalas(Long)` value class that is only formatted. Check: architecture test banning `Double`, `Float`, `BigDecimal` and operators on `Halalas`.
8. [fixed O4] The request id is created once at Confirm, written to the journal before the network call, and reused on every retry and after a restart. Check: fake-server tests for a dropped response and a process restart.
9. [fixed O9] A network result is a sealed type: `Success`, `Rejected`, `Unknown`. `Unknown` is resolved by asking the server and is never shown as a failure. Check: exhaustive `when` without `else`; one test per branch.
10. Coroutines: inject dispatchers; suspend functions are main-safe; no `GlobalScope`; no `runBlocking`; always rethrow `CancellationException`. Check: detekt coroutine rules†; `runTest` with an injected test dispatcher.
11. Timeouts are set explicitly. Automatic retry is bounded, uses backoff, and applies only to requests that carry the idempotency key. Check: unit test on the HTTP client factory.
12. Style: Android Kotlin style guide (4 spaces, 100 columns, no wildcard imports, braces always). Compiler warnings are errors. Check: ktlint; `allWarningsAsErrors`.
13. No `!!`. A value is nullable only when absence is a real state. A missing required JSON field is a decode error, never a default. Check: detekt†; decode test.
14. [fixed O13] The device token is stored only in DataStore encrypted with Tink under a Keystore key (`EncryptedSharedPreferences` is deprecated). `allowBackup` is false. A token that cannot be decrypted sends the app to Enrol. The PIN is never stored. Check: corrupt-file test; Android Lint.
15. [fixed O13] Release builds never log tokens, PINs, headers or bodies. One logging wrapper. Check: ban on `Log.*` and `println`†; redacted `toString` test.
16. [fixed O12] Printing goes through `ReceiptPrinter`. The 384-px bitmap is drawn only from the stored server document. A retry prints again and never issues again. A reprint is marked "نسخة". Check: fake-printer tests; receipt golden image.
17. Arabic RTL by construction: strings in resources, `start` and `end` only, a bundled Arabic font, formatters with an explicit locale. Check: Android Lint `HardcodedText` and `RtlHardcoded` as errors†; one RTL Compose test per screen.
18. Tests run on the JVM first and use fakes (`FakeSaleApi`, `FakePrinter`), not a mocking framework. Emulator tests cover one or two full flows. Check: CI job; import ban on mock libraries†.
19. Versions live only in `gradle/libs.versions.toml`. No dynamic versions. The Gradle wrapper checksum is set. Check: CI grep; Gradle verification†.
20. Release: R8 on; signing values come from the environment only; a smoke flow runs on the minified APK. Check: CI release job; secret scan.
21. Generated API types come from `packages/contracts`. No hand-written DTOs. Check: CI regenerates and fails on a diff.
22. The staging flavour prints "TEST" on every receipt (plan E7). Check: receipt golden image for the staging flavour.
23. Issue time shown on the receipt is the server's. The device clock is never used for it. Check: test with a wrong device clock.

## SoftPOS seam (plan E8): do not break

- `applicationId` and the signing key never change after the first release build.
- Card handling stays behind `PaymentProvider`. V1 has `cash` and `card-recorded` only; no card SDK code.
- A pending payment is stored before any provider call.

## Stop and ask the owner

- Anything that needs the physical device, the signing key, or a paid account.
- Any wish to add offline selling, barcode scanning or card processing (out of scope, plan A5).
