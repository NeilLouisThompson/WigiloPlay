# WigiloPlay

A browser-based motion-capture game platform for young children. Players stand in front of a webcam and their body movements control cheerful, playful games.

## Games

- **Row Your Boat** — rhythmic arm rowing moves a boat across the water
- **Window Wash** — sweeping hand movements clean a foggy window
- **Super Goalie** — left/right body movement saves incoming goals
- **Tiny Athletics** — jumping, reaching, stepping, and stretching challenges

## Setup

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Build and preview

```bash
npm run build
npm run preview
```

The build outputs static files to `dist/`.

## Deploy to GitHub Pages

The repository includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that builds and deploys on push to `main`.

1. Enable GitHub Pages in your repository settings, selecting "GitHub Actions" as the source.
2. Push to `main`. The workflow will build and deploy automatically.

The app is served at `https://<username>.github.io/wigiloplay/`.

## Custom domain (wigiloplay.co.za)

1. Add a `CNAME` file to `public/` containing `wigiloplay.co.za`.
2. Set the `VITE_BASE` environment variable to `/` in the workflow.
3. Configure a CNAME DNS record pointing to your GitHub Pages host.

## Adding a new game

1. Create a folder under `src/games/<gamename>/` with session, config, and render files.
2. Implement the `GameSession` interface from `src/engine/GameDefinition.ts`.
3. Create a `GameDefinition` object with an id, title, tagline, accent color, and `createSession` factory.
4. Register the game in `src/games/index.ts` by calling `registerGame(yourGame)`.
5. Add tests under `tests/`.

## Privacy

- Camera frames are processed locally and never leave the device.
- No analytics, accounts, or third-party tracking.
- The only network requests are for MediaPipe model assets (cached locally after first load).

## Known limitations

- MediaPipe pose tracking requires WebGL/GPU support in the browser.
- The initial model download (~4 MB) requires a network connection.
- Pose tracking accuracy varies by device, lighting, and distance from camera.
- Icon files are placeholders and should be replaced with proper assets for production.
