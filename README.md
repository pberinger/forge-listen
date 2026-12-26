# Forge Listen

Forge Listen is a mobile-friendly Bible listening app. The schedule includes the official 2026 and 2027 Forge Listening Guides.


## Current Features

- Daily readings for 2026 and 2027
- One-tap ESV audio playback
- Automatic passage-to-passage advancement
- Playback speed controls from 0.75× to 2×
- Saved playback-speed preference
- Device-local playback resume
- Audio scrubber with 15-second skip controls
- Passage completion tracking
- Daily completion tracking
- Most recently completed day saved on the device
- Previous-day and next-day navigation
- Responsive mobile layout
- Docker deployment support
- Server-side ESV audio proxy
- Reading-schedule allowlisting for audio requests
- Per-IP audio request rate limiting
- HTTP Range support for seeking and scrubbing

Completion, playback position, and playback preferences are currently stored in the browser with `localStorage`. They are specific to each browser and device.

## Technology

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- ESV API
- Docker
- Docker Compose

## Architecture

Forge Listen uses a small server-side Next.js API route to proxy ESV audio requests.

Typical request flow:

```text
Browser
  |
  v
Reverse proxy / HTTPS
  |
  v
Forge Listen
  |
  +--> Next.js interface
  |
  +--> /api/audio
          |
          v
        ESV API
```

The browser never needs direct access to the ESV API key.

In the current production deployment, Forge Listen does not publish its application port directly to the host. The application and reverse proxy communicate through a private Docker network.

## Requirements

### Local Development

- Node.js 24, or another version compatible with the project dependencies
- npm
- An ESV API key from Crossway

### Docker Deployment

- Docker
- Docker Compose
- An ESV API key
- A reverse proxy or another method of exposing the application if public access is required

## Environment Variables

For local development, create a file named `.env.local` in the project root:

```text
ESV_API_KEY=your_esv_api_key
```

For Docker Compose, create a file named `.env` in the project root:

```text
ESV_API_KEY=your_esv_api_key
```

Environment files are excluded by `.gitignore`.

Never commit API keys, access tokens, passwords, authentication exports, HAR files, or other private credentials.

## Local Development

Install dependencies:

```bash
npm ci
```

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

The main interface is located at:

```text
app/page.tsx
```

The ESV audio proxy is located at:

```text
app/api/audio/route.ts
```

The active reading schedule is located at:

```text
app/schedule.ts
```

## Production Build

Validate the project before deployment:

```bash
npm run build
```

Run the production build locally:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

If deleted routes or files produce stale Next.js type errors, remove the generated `.next` directory and rebuild.

### Windows Command Prompt

```cmd
rmdir /s /q .next
npm run build
```

### Linux or macOS

```bash
rm -rf .next
npm run build
```

## Docker Deployment

Build and start the container:

```bash
docker compose up -d --build
```

Check container status:

```bash
docker compose ps
```

Review recent logs:

```bash
docker compose logs --tail=100
```

The included Compose configuration does not publish Forge Listen directly to a host port.

Instead, the application attaches to the external Docker network:

```text
forge-proxy
```

A compatible reverse proxy must also be attached to that network and forward requests to:

```text
forge-listen:3000
```

The current Compose configuration also applies several container-hardening controls:

- application runs as a non-root user
- Linux capabilities are dropped
- privilege escalation is disabled
- root filesystem is read-only
- no host filesystem mounts are required
- application port is not directly published

## Unraid Deployment

The current Unraid deployment is stored at:

```text
/mnt/user/appdata/forge-listen
```

To update the live deployment after pushing changes to GitHub:

```bash
cd /mnt/user/appdata/forge-listen
git pull origin main
docker compose up -d --build
docker compose ps
docker compose logs --tail=100
```

The container is configured with:

```yaml
restart: unless-stopped
```

so it will normally restart after Docker or Unraid restarts unless it was intentionally stopped.

The current production architecture uses:

- Nginx Proxy Manager for reverse proxying
- HTTPS termination at the reverse proxy
- a private Docker network between the proxy and Forge Listen
- no directly published Forge Listen application port

Domain names, TLS certificates, HSTS, access controls, and other reverse-proxy settings are managed outside this repository.

## Updating Base Images

The Dockerfile currently uses the maintained Node 24 Alpine image.

Normal rebuilds may reuse cached image layers. Periodically, and especially after relevant security updates, rebuild using fresh base images:

```bash
docker compose build --pull --no-cache
docker compose up -d
```

This helps ensure current Node and Alpine security fixes are incorporated into the running container.

## Updating the Reading Schedule

[The shared schedule](app/schedule.ts) combines the [2026 Forge Listening Guide](data/forge-listening-guide-2026.json) and the [2027 Forge Listening Guide](data/forge-listening-guide-2027.json) for 730 consecutive dates. The separate, superseded draft is retained for comparison. See the [2027 schedule notes](docs/2027-draft.md) for verification and migration.

Each schedule entry follows this general structure:

```json
{
  "date": "2026-01-01",
  "week": "1",
  "day_of_week": "Thursday",
  "reading_1": "Example Passage",
  "reading_2": "",
  "reading_3": "",
  "display_reading": "Example Passage",
  "source": "https://www.theforgehq.org/listening-guide/listening-guide-2026"
}
```

To prepare a future year:

1. Create a new schedule JSON file with one entry per reading day.
2. Confirm that each date uses `YYYY-MM-DD`.
3. Preserve the existing field names.
4. Import the selected JSON in `app/schedule.ts` and append it to `combineGuides`. Keep earlier dates and passage positions intact. Update `isForgeGuideDay` and, for themed years, `getGuideTheme`. Verify the source label for the new year in the header and footer.
5. Verify dates and passage order against the original and run `node --test tests/guide-2027.mjs tests/rollover.mjs`.
6. Confirm the player, audio and analytics all recognize the new dates.
7. Run `npm run build`.
8. Test the first day, a multi-passage day, and the final day before deployment.

The audio route accepts passages from either year. Analytics requires the passage to match the submitted reading date.

## How Completion Works

A passage is marked complete when its audio reaches the end.

When every passage for the selected day is complete:

- the day displays as complete
- the last completed day is updated
- the main control changes to `Play Again`

Replaying completed audio does not remove completion status.

Because completion is currently stored locally, clearing browser storage will reset completion history on that browser and device.

## Device-Local Player State

Forge Listen currently stores player state in browser `localStorage`.

Current keys include:

```text
forge-player-progress
forge-completion-map
forge-last-completed-day
forge-playback-rate
forge-guide-2027-version
```

This information is device-local and is not currently synchronized to a server or user account.

Future authentication and server-side completion storage may replace or supplement this behavior.

## ESV Audio Integration

The browser requests audio from:

```text
/api/audio?q=<passage>
```

The server route then contacts the Crossway ESV passage-audio API using the server-side `ESV_API_KEY`.

The API key is not intentionally exposed to the browser.

The audio route currently:

- requires a passage query
- only accepts passages present in the active reading schedule
- applies an in-memory per-IP request limit
- uses reverse-proxy client IP headers for request identification
- sends the ESV API key only from the server
- forwards HTTP `Range` requests for audio seeking
- preserves partial-content responses
- streams audio instead of buffering the entire file in application memory
- verifies that Crossway returned audio content
- prevents public caching of proxied audio
- returns controlled JSON errors when requests fail
- logs useful server-side error information

The current rate limiter is intentionally simple and is appropriate for the present single-container deployment. A larger or multi-instance deployment may require a shared rate-limit store or reverse-proxy-level rate limiting.

Each deployment must use its own authorized ESV API key and comply with Crossway's current API terms and usage requirements.

This repository does not contain ESV audio files.

## Security

Forge Listen is intentionally designed with a small public attack surface.

Current protections include:

- server-side API credential handling
- reading-schedule allowlisting for audio requests
- per-IP request limiting
- streamed audio responses
- HTTP Range support
- browser security headers
- HTTPS in production
- HSTS at the reverse proxy
- no direct application-port exposure
- private Docker proxy network
- non-root container execution
- dropped Linux capabilities
- disabled privilege escalation
- read-only container filesystem
- no host filesystem mounts
- bounded Docker logging

Current browser-facing security headers include:

```text
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

A stricter Content Security Policy may be added later when the final production integrations and authentication model are established.

## Planned Work

The following features are under consideration or planned but are not currently implemented:

- GroupMe OAuth sign-in
- secure user sessions
- manual completion for people who read or listen outside the app
- named daily completion rosters
- persistent server-side completion storage
- controlled GroupMe reminder or summary posts
- administration tools
- alternate reading paths
- additional Forge-approved devotional resources
- contributor documentation
- automated build checks through GitHub Actions
- Content Security Policy review before broader production rollout

Temporary GroupMe testing routes and bot credentials were removed after the initial technical experiments.

## Software License

The software source code in this repository is licensed under the MIT License, except where otherwise noted.

The software license applies to the source code only. It does not grant permission to use The Forge name, Forge Listen name, logos, artwork, trademarks, service marks, or other Forge branding.

See `LICENSE` for the software license and `BRANDING.md` for the branding and identity restrictions that apply to this project.

## Branding and Affiliation

The Forge name, Forge Listen name, logos, artwork, marks, and related brand assets are reserved for authorized Forge use.

Forks, modified versions, and third-party deployments must remove Forge branding unless they have separate written authorization from the applicable rights holder. They must not represent themselves as official, approved, sponsored, or endorsed by The Forge.

See `BRANDING.md` for details.

## Public Release Checklist

Before making this repository public:

- audit the current tracked files for secrets
- audit full Git history for secrets
- confirm that no `.env` file was ever committed
- confirm that no API keys or GroupMe credentials appear in Git history
- review test-only IDs or development artifacts
- confirm permission to publish any Forge branding included in the repository
- review current ESV API and attribution requirements
- review package dependencies and security advisories
- test a clean clone using only the README
- consider branch protection or a GitHub ruleset for `main`

A public repository allows others to view, clone, and fork the code. It does not grant write access to the original repository. Proposed outside changes normally arrive through pull requests.

## Attribution

The 2026 readings come from the 2026 Forge Listening Guide. The 2027 readings come from the official 2027 Forge Listening Guide.

ESV® Bible audio © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.

Visit ESV.org for additional information.
