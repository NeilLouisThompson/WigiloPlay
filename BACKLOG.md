## Backlog

### Production icon assets
- What: Replace placeholder 1x1 PNG icons with proper 192x192 and 512x512 WigiloPlay branded icons.
- Why deferred: No design assets available; requires graphic design work.
- Unblock: Provide PNG/SVG icon files and update `public/icons/`.

### Manual verification checks (C1-C6, S1-S8, P1-P4, A1-A7)
- What: Full manual testing of camera, screens, PWA, and accessibility.
- Why deferred: Requires a browser environment with camera access that is not available in the current build context.
- Unblock: Run manual QA in a browser on a device with a webcam.

### CNAME file for wigiloplay.co.za
- What: Add CNAME file to public/ for custom domain.
- Why deferred: Domain DNS not yet configured; adding CNAME prematurely would break GitHub Pages deployment.
- Unblock: Configure DNS records first, then add `public/CNAME`.

### MediaPipe asset precaching
- What: Explicitly precache MediaPipe WASM and model files in the service worker.
- Why deferred: These files are fetched from a CDN and will be runtime-cached by the service worker's default strategy. Explicit precaching requires hosting the assets locally.
- Unblock: Host MediaPipe files in `public/models/` and add to SW precache manifest.

### "Preparing games" loading indicator
- What: Show progress while MediaPipe assets cache on first load.
- Why deferred: The service worker handles caching transparently. A loading indicator requires tracking the fetch progress of external CDN resources.
- Unblock: Implement a custom loading screen that monitors `navigator.serviceWorker.ready` and model download progress.
