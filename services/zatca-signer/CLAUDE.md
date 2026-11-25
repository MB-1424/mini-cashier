# ZATCA signer (PHP, stateless)

Three calls: `onboard`, `sign`, `report` (plan E1, E5). This service is the only place that holds the ZATCA private key and certificate.
These rules are advisory unless marked [fixed]; the better-way rule in the root `CLAUDE.md` applies.
Tool and rule names marked † were not verified in research: confirm them against the pinned versions.

## Commands (run from `services/zatca-signer/`)

- Install: `composer install`
- All checks in one command (validate, platform requirements, style, static analysis, tests, dependency audit): `composer check`
- One test: `vendor/bin/phpunit --filter <test method name>`
- Fix style: `vendor/bin/php-cs-fixer fix`
- Run locally: `php -S 127.0.0.1:8099 -t public` (health at `/health`)
- Golden documents through ZATCA's validator: confirm in Step 1 (spike 1)
- Build and run the container locally: confirm in Step 3 (the container is built when the signer is deployed)

## Decide and record in Step 1 (spike 1)

- ZATCA library: default `sevaske/php-zatca-xml`, runner-up `khaledhajsalem/zatca-php`; the choice is closed by a decision entry.
- PHP branch: one with security support that the chosen library supports. Research (23 Nov 2026): 8.5 is the conservative pick, 8.4 acceptable, 8.2 loses security support on 31 Dec 2026, 8.6 was days old.
- Micro-router (Slim 4) or a single front controller. No full-stack framework.

## Rules

1. Pin the PHP branch in `composer.json` and the exact image tag in the Dockerfile. Check: `composer check-platform-reqs` in CI and in the image build.
2. `declare(strict_types=1)` in every file; PER Coding Style. Check: PHP-CS-Fixer with the PER rule set†.
3. PHPStan at its highest level with strict rules and no baseline. Check: `phpstan analyse` in CI.
4. Handlers are framework-free classes with typed request and response objects, so the routing choice is reversible. Check: review of `composer.json` at end of step.
5. Every input is decoded with errors thrown, then validated into a typed object: allow-listed fields, size and format limits, unknown fields rejected. XML is built only through the library or DOM APIs; any XML parse disables external entities and network access. Check: PHPUnit negative tests; contract test against `packages/contracts`.
6. Errors: warnings become exceptions; one handler returns `application/problem+json` with a stable code and a `retryable` flag; no stack trace or path reaches the client. Check: tests on error bodies.
7. [fixed O15] Stateless and deterministic: the caller supplies the counter, previous hash and timestamp; the same input gives the same document. `report` resends the same signed XML and never signs again. Check: golden XML and QR tests under `tests/golden/`.
8. [fixed O14] Every golden document passes ZATCA's validator with zero errors and zero warnings. Check: validator job in CI.
9. Dependencies: lockfile committed; production image installs without dev packages; `composer validate --strict` and `composer audit` gate CI; the ZATCA library is pinned to an exact version and upgraded only with the golden suite green.
10. [fixed O13, C6] Key and certificate arrive at runtime from the secret store. They are never in the image, the repository, a committed env file, a log or an error message. Mark key parameters with `#[\SensitiveParameter]`; compare the service token with `hash_equals`. Check: secret scan; test that a signing exception contains no key bytes.
11. Only the backend can reach this service (private network, or allow-list plus token).
12. Container: pinned base image, multi-stage build, non-root user, read-only filesystem, only required extensions, a health endpoint that does not touch the key, image scan in CI†.
13. No sessions, no database, no local files except temporary ones.
14. PHPUnit: attributes instead of doc-comment annotations†; fail on warnings, risky tests and deprecations; random order; no network in unit tests (ZATCA calls sit behind an interface with a fake).

## Stop and ask the owner

- Anything that needs the Fatoora one-time code, the production environment, or a paid service.
- Any change of the ZATCA library or provider after the Step 1 decision.
