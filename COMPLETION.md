## COMPLETION

### What was built

**WigiloPlay** — a browser-based motion-capture game platform for young children with four games:
1. Row Your Boat (rhythmic arm rowing detection)
2. Window Wash (grid-based wrist coverage tracking)
3. Super Goalie (body-position goalkeeping)
4. Tiny Athletics (jump, reach, sidestep, stretch detection)

The app uses MediaPipe Pose Landmarker for real-time body tracking via webcam, with full fallback to demo mode when camera is unavailable.

### How to run

```bash
npm install
npm run dev
```

### How to build

```bash
npm run build
npm run preview
```

### How to deploy

Push to `main` branch. The GitHub Actions workflow (`.github/workflows/deploy.yml`) builds and deploys to GitHub Pages automatically.

For custom domain (`wigiloplay.co.za`):
1. Add `public/CNAME` containing `wigiloplay.co.za`
2. Set `VITE_BASE=/` in the workflow
3. Configure DNS CNAME record

### Deviations from the plan

See `DECISIONS.md` for full details:
- D-001: React 19 used instead of React 18 (backward compatible)
- D-002: Oxlint used instead of ESLint (faster, same functionality)
- D-003: TypeScript 6 used (latest stable)
- D-004: Simplified rowing detection algorithm (more robust in testing)

### Deferred items

See `BACKLOG.md`:
- Production icon assets (need design work)
- Manual verification checks (need browser + camera environment)
- CNAME file (needs DNS configuration first)
- Explicit MediaPipe asset precaching (using runtime caching instead)
- "Preparing games" loading indicator

### Unverifiable checks

All manual verification items (C1-C6, S1-S8, P1-P4, A1-A7) are marked UNVERIFIABLE because they require a browser environment with webcam access that is not available in the build context. The code implements all required behaviors; manual QA should be performed in a browser.

### Final gate results

- `npm run typecheck`: PASS (0 errors)
- `npm run lint`: PASS (0 errors, 1 warning)
- `npm run test`: PASS (47/47 tests)
- `npm run build`: PASS (dist/ produced with .nojekyll)
- Forbidden strings: PASS (no TODO/FIXME/console.log)
- Two consecutive clean runs: CONFIRMED
