# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-19

### Added

- One device per SolarEdge optimizer (power, panel and optimizer voltage, current, lifetime energy), read from the SolarEdge monitoring portal (cloud) with the site ID and portal login.
- `optimizer_offline` scene trigger, `refresh_optimizers` scene action and `site_overview` dashboard widget.
- "Test the connection" action, descriptions and texts in English, French, German and Spanish, documentation and cover image.

### Changed

- Kept `@gladysassistant/integration-sdk` at its latest version (0.16.1).

### Removed

- The template's demo devices, weather provider, scene examples and demo widget.

### Added

- First version of the SolarEdge Optimizers integration, created from the Gladys JavaScript template.

[Unreleased]: https://github.com/gboulvin/gladys-solaredge-optimizers/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-solaredge-optimizers/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-solaredge-optimizers/releases/tag/v1.1.0
