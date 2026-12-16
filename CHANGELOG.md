# Changelog

## 0.4.1

- **Instant install activation**: Auto-injects the content script into already-open Gemini and AI Studio tabs on install/update (`chrome.runtime.onInstalled` + `scripting`), plus live tab status indicator in the popup.
- **Zero-reload toggle**: Turning cleanup on/off now cleans or restores images in place without reloading the Gemini tab or wiping unsaved prompts.
- **Fix dark-corner false rejections**: Compare restored near-black ratio against the surrounding outer ring so night scenes, dark UI mockups, and studio-black corners clean reliably.
- **Fix half-scale preview detection**: Add 2048→N scaled V2 fallback (e.g. `1024×1024` preview of a `2048×2048` image) and still intercept `=s0` downloads even when a thumbnail preview wasn't pre-cleaned.
- **Fix click interception gaps**: Support fullscreen lightbox overlays (`cdk-overlay-container`), multi-image turns, 20+ UI languages, and Material icon matching (`download` / `content_copy`).
- **Better feedback & large-image reliability**: Base64 background IPC transfer (handles 40MB+ 4K PNGs without hitting Chrome's 64 MiB message limit), subtle on-page status toasts, duplicate-click guard, gesture-safe async `ClipboardItem`, and timestamped filenames (`gemini-clean-YYYYMMDD-HHmmss.png`).
- **9-locale extension i18n**: Added `_locales` support for `en`, `zh_CN`, `zh_TW`, `ja`, `ko`, `es`, `de`, `fr`, and `pt_BR`.

## 0.4.0

- Redesigned Chrome extension popup UI with local cleaned counter, gentle rating prompt, and quick links to batch/video/Pictx tools.
- Added CORS-free `=s0` full-resolution image fetch via background service worker and `business.gemini.google` support.

## 0.3.2

- Use the website’s double-star icon in the Chrome toolbar, store listing, and popup.
- Open Gemini, batch clean saved images, or open the Veo video tool directly from the popup. Show the local cleanup count after the first image.

## 0.3.1

- Align README, npm metadata, userscript, and Chrome extension popup links with Google Flow (2026 diamond) video cleanup and canonical `https://pictx.ai/tools/*` destinations.
- Bump userscript (`src/shared/userscript-header.txt` -> `0.3.1`, `@author Pictx (ACs-del)`, `@homepageURL https://pictx.ai/tools/veo-watermark-remover`) and Manifest V3 extension (`0.3.1`, Google Flow & Pictx Studio links).
- Add Windows `Compress-Archive` fallback to `scripts/package-extension.mjs`.

## 0.3.0

- Handle scaled Gemini V2 image masks and position-anchored matches against the v0.3.2 image reference.
- Share the detector between the SDK, userscript, and Chrome extension.
- Support 720p standard, compact and stamped diamonds, skip occluded frames, and accept an explicit video region.
- Use browser-local MP4, MOV and WebM conversion with audio track checks. Node video uses system FFmpeg and ffprobe.
- Fix standalone Skill invocation and ship the extension as a versioned ZIP.


All notable changes to `@pictx/gemini-veo-watermark-remover` are documented here.

## [0.2.4] - 2026-05-28

### Fixed

- Browser WebCodecs H.264 decoding now passes MP4 `avcC` as `VideoDecoderConfig.description` (fixes `A key frame is required after configure()` / missing description errors on Gemini/Veo MP4 fixtures)
- WebCodecs decoder waits for sample extraction to finish before calling `decoder.flush()`, avoiding premature flush on empty decode queues
- Browser encoder uses source video codec level, mp4-muxer `firstTimestampBehavior: 'offset'`, and explicit color space metadata for stable MP4 output

### Added

- `src/video/codecDescription.js` for avcC → AVCDecoderConfigurationRecord extraction
- Node tests in `tests/codecDescription.test.js`
- Playwright browser regression: `scripts/test-browser-webcodecs.mjs` (uses `tests/fixtures/videos/`)

## [0.2.3] - 2026-05-27

### Added

- README video before/after demos under `docs/demo/` (1080p diamond + 720p legacy)
- `scripts/process-video-native.mjs` for local video fixture generation via system ffmpeg
- Video fixture download and processing guide in `tests/fixtures/README.md`

### Changed

- Removed opening GPT Image 2 promo block from README files
- Gitignore large video regression fixtures under `tests/fixtures/videos/`

## [0.2.2] - 2026-05-26

### Changed

- npm package renamed from `pictx` to `@pictx/gemini-veo-watermark-remover` (CLI binary remains `pictx`)
- SDK imports now use `@pictx/gemini-veo-watermark-remover/browser`, `/node`, `/gemini`
- Skill identifier updated to `@pictx/gemini-veo-watermark-remover`

## [0.2.1] - 2026-05-26

### Added

- Restoration validation for Gemini image removal (`--adaptive auto|off`, `--max-passes`)
- CLI batch output via `--out-dir`
- Channel × media support matrix in README
- Image processor regression tests and GitHub Actions CI
- Extension copy interception aligned with userscript
- `CHANGELOG.md`, `RELEASE.md`, and `npm run package:extension`

### Changed

- npm package rebranded to `pictx` (CLI binary `pictx`)
- Extension/userscript descriptions clarify **images only** (Veo video via CLI/online tool)
- Extension popup adds Enable toggle guidance and video boundary note

## [0.2.0] - 2026-05-26

### Added

- Embedded calibrated alpha maps from GeminiWatermarkTool / VeoWatermarkRemover
- Gemini 3.5+ image profile with legacy fallback
- Veo diamond video profile with `--legacy` text watermark mode
- WebCodecs video audio passthrough
- Agent Skill bundle and CLI JSON output
