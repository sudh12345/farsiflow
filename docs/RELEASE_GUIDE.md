# Release Guide

## Release Checklist

1. Ensure work is on a clean feature branch and pull request checks pass.
2. Run locally:
   ```bash
   npm ci
   npm audit --omit=dev
   npm run build
   npm test
   npm run test:browser
   ```
3. Verify content preservation against the baseline inventory:
   ```bash
   node scripts/inventory-content.mjs --compare /path/to/baseline.json
   ```
4. Bump `version` in `package.json`, `www/about.html`, and `APP_VERSION` in `www/js/views/settings.js` together when cutting a new version.
5. Merge to `main` via PR (or fast-forward after checks pass).
6. **Website deployment (`deploy-pages.yml`):** Triggers automatically on push to `main`. The `deploy` job waits until both `validate` and `build` (including Piper audio synthesis, `validate-content.mjs --check-audio`, SW stamping, and Playwright tests) succeed before publishing to GitHub Pages.
7. **Android release (`build-apk.yml`):** Triggers on push to `main`, `v*` tags, or manual `workflow_dispatch`. Produces signed release AAB + APK when signing secrets are configured, or unsigned AAB + debug APK otherwise.

## Rollback

- **Web:** Re-run the previous commit's Pages workflow or revert the commit on `main`. Because Service Worker installs are atomic, clients never receive a mixed build.
- **Audio:** Versioned filenames (`<voiceSlug>-<sha1_12>.mp3`) prevent voice collisions.
- **Learner data:** Schema migrations are additive and keep legacy aliases intact; corrupted storage is preserved in `farsiflow_v2_corrupt_backup`.
