# Product Demo Studio

1. [Open the studio](https://product-demo.testnet.deployontread.com/studio). Try **Pawdex**, a fictional market for pet memecoins, or **Daytrip**, a Tokyo itinerary planner. Both samples work without a GitHub account. For your own project, enter a public GitHub repository as `owner/name` or paste its root URL, such as `https://github.com/vitejs/vite`.
2. Choose a style or select **Start from scratch** and describe the colors, type and movement. The engine handles easing and transitions. The optional brief can name a documented feature, duration in seconds or hex color. Click **Create storyboard**.
3. Review the wording and timing. Add music or a voiceover under **Audio** if you like. Click **Render film**.
4. Click **Download** in the review player.

Every browser style uses five scenes. Each scene lasts 2–7 seconds, and the full film must run 12–26 seconds.

To capture a running app, use the [local package](../README.md#film-your-own-app). Its [styles](../README.md#styles) have their own timing. Launch runs 10–45 seconds and Pro Max about 12–45 seconds. Signal is fixed at 30 seconds and Pixel Ember at about 11.6 seconds.

## Run it locally

Use Node.js 24. Run these commands from this folder.

```sh
npm ci
npm run dev
```

The first run needs an internet connection to download the [example films](https://product-demo.testnet.deployontread.com/examples). The build verifies each file against a pinned GitHub revision and SHA-256 checksum. The web server serves the videos locally.

Open [the local studio](http://localhost:4185/studio). You can also sign in with GitHub to see your own public repositories.

- **Source.** The server reads repository metadata, paths, a README and available screenshots from GitHub. It can read short interface labels from up to two public web entry files. It never builds or runs the repository. If a screenshot is missing, the film shows the source tree. Add your own product screenshot to show the interface instead.
- **Direction.** The planner looks for evidence of features, actions and outcomes. It selects a graphic based on the project. No external model or paid key is required. Use **Agent prompt** to give the plan to your coding agent for a separate local shoot with the package.
- **Audio.** Import your own music and voiceover, up to 24 MB per file. Use the volume sliders to set the balance. Both tracks start at the beginning of the film and fade out at the end. Music gets quieter during speech. The browser saves up to 26 seconds of each track with the local draft.
- **Export.** The browser renders at 30 frames per second and mixes sound effects. It tries 1080p, then 720p. The file is MP4 or WebM according to available encoders. Use recent desktop Chrome on HTTPS or localhost. Press **Play** to hear the mix before rendering. The review player has audio, a timeline, frame stepping, comments and download.
- **Storage.** Drafts, screenshot uploads, rendered video and comments stay in this browser. Guest and signed-in libraries are separate. Clearing site data removes them. Download a copy before switching devices. Each new render replaces the last export. Comments stay with their scenes as timing changes. **Last cut** opens the previous render while you edit.
- **Privacy.** Check the imported text and screenshot before publishing. Public files may contain personal details. Source requests go to GitHub. Anonymous results are cached in memory for two minutes, or one hour for the two suggested repositories. Session cookies hold random identifiers. GitHub tokens stay in server memory for up to eight hours and are discarded on logout or restart. Revoke the app in GitHub settings to end its authorization.

## Deploy

Build and start with `npm run build` and `npm start`. Set `PORT` for external access. The web manifest in this folder targets a single Node.js process behind one trusted proxy. The server serves the production build, handles byte ranges for films, and keeps login state and request limits in memory.

Set `GITHUB_CLIENT_ID` to your own GitHub OAuth app's public identifier when self-hosting. Enable device flow in GitHub for a host without a secret store. Leave the identifier empty to turn off sign-in. For authorization by redirect, also set `GITHUB_CLIENT_SECRET` and `APP_ORIGIN` on the server and register `/api/github/callback` on that origin. The integration requests public data only.

Use `TRUST_PROXY=1` only when one trusted proxy appends the client address and the server cannot be reached directly. Without this setting, the server uses the socket address. Plan for GitHub's anonymous rate limit. The server allows 18 uncached anonymous imports per hour. Sign in to import against your own quota.

## Checks

Run `npm test` and `npm run build` here. For `npm run check:browser`, install the root dependencies too and have Google Chrome available. It starts a temporary production server with GitHub responses supplied by a fixture. It checks the media, editor, export, cancellation, saved projects and a narrow viewport. It also opens multiple tabs to check simultaneous comments, saving, deletion and sign-out.
