Forge Listen

Forge Listen is a lightweight Bible listening web app built for The Forge HQ reading plan. It is designed to reduce friction for busy men by making each day's assigned passages available through a simple, mobile-friendly audio player.

This repository is currently an unofficial private prototype.

Current Features

Daily readings from the 2026 Forge Listening Guide

One-tap ESV audio playback

Automatic passage-to-passage advancement

Playback speed controls from 0.75× to 2×

Saved playback-speed preference

Device-local playback resume

Audio scrubber with 15-second skip controls

Passage completion tracking

Daily completion tracking

Most recently completed day saved on the device

Previous-day and next-day navigation

Responsive mobile layout

Docker deployment support

Server-side ESV audio proxy

Reading-schedule allowlisting for audio requests

Per-IP audio request rate limiting

HTTP Range support for seeking and scrubbing

Completion, playback position, and playback preferences are currently stored in the browser with localStorage. They are specific to each browser and device.

Technology

Next.js 16

React 19

TypeScript

Tailwind CSS 4

ESV API

Docker

Docker Compose

Architecture

Forge Listen uses a small server-side Next.js API route to proxy ESV audio requests.

Typical request flow:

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

The browser never needs direct access to the ESV API key.

In the current production deployment, Forge Listen does not publish its application port directly to the host. The application and reverse proxy communicate through a private Docker network.

Requirements

Local Development

Node.js 24, or another version compatible with the project dependencies

npm

An ESV API key from Crossway

Docker Deployment

Docker

Docker Compose

An ESV API key

A reverse proxy or another method of exposing the application if public access is required

Environment Variables

For local development, create a file named .env.local in the project root:

ESV_API_KEY=your_esv_api_key

For Docker Compose, create a file named .env in the project root:

ESV_API_KEY=your_esv_api_key

Environment files are excluded by .gitignore.

Never commit API keys, access tokens, passwords, authentication exports, HAR files, or other private credentials.

Local Development

Install dependencies:

npm ci

Start the development server:

npm run dev

Open:

http://localhost:3000

The main interface is located at:

app/page.tsx

The ESV audio proxy is located at:

app/api/audio/route.ts

The active reading schedule is located at:

data/forge-listening-guide-2026.json

Production Build

Validate the project before deployment:

npm run build

Run the production build locally:

npm start

Open:

http://localhost:3000

If deleted routes or files produce stale Next.js type errors, remove the generated .next directory and rebuild.

Windows Command Prompt

rmdir /s /q .next
npm run build

Linux or macOS

rm -rf .next
npm run build

Docker Deployment

Build and start the container:

docker compose up -d --build

Check container status:

docker compose ps

Review recent logs:

docker compose logs --tail=100

The included Compose configuration does not publish Forge Listen directly to a host port.

Instead, the application attaches to the external Docker network:

forge-proxy

A compatible reverse proxy must also be attached to that network and forward requests to:

forge-listen:3000

The current Compose configuration also applies several container-hardening controls:

application runs as a non-root user

Linux capabilities are dropped

privilege escalation is disabled

root filesystem is read-only

no host filesystem mounts are required

application port is not directly published

Unraid Deployment

The current Unraid deployment is stored at:

/mnt/user/appdata/forge-listen

To update the live deployment after pushing changes to GitHub:

cd /mnt/user/appdata/forge-listen
git pull origin main
docker compose up -d --build
docker compose ps
docker compose logs --tail=100

The container is configured with:

restart: unless-stopped

so it will normally restart after Docker or Unraid restarts unless it was intentionally stopped.

The current production architecture uses:

Nginx Proxy Manager for reverse proxying

HTTPS termination at the reverse proxy

a private Docker network between the proxy and Forge Listen

no directly published Forge Listen application port

Domain names, TLS certificates, HSTS, access controls, and other reverse-proxy settings are managed outside this repository.

Updating Base Images

The Dockerfile currently uses the maintained Node 24 Alpine image.

Normal rebuilds may reuse cached image layers. Periodically, and especially after relevant security updates, rebuild using fresh base images:

docker compose build --pull --no-cache
docker compose up -d

This helps ensure current Node and Alpine security fixes are incorporated into the running container.

Updating the Reading Schedule

The active schedule is loaded from:

data/forge-listening-guide-2026.json

Each schedule entry follows this general structure:

{
  "date": "2026-01-01",
  "week": "1",
  "day_of_week": "Thursday",
  "reading_1": "Example Passage",
  "reading_2": "",
  "reading_3": "",
  "display_reading": "Example Passage",
  "source": "2026 Forge Listening Guide"
}

To prepare a future year:

Create a new schedule JSON file with one entry per reading day.

Confirm that each date uses YYYY-MM-DD.

Preserve the existing field names.

Update the schedule import in app/page.tsx.

Update the schedule import in app/api/audio/route.ts.

Update visible year references and attribution text as needed.

Run npm run build.

Test the first day, a multi-passage day, and the final day before deployment.

The audio API route uses the same schedule data as an allowlist, so updating only the page import is not sufficient.

How Completion Works

A passage is marked complete when its audio reaches the end.

When every passage for the selected day is complete:

the day displays as complete

the last completed day is updated

the main control changes to Play Again

Replaying completed audio does not remove completion status.

Because completion is currently stored locally, clearing browser storage will reset completion history on that browser and device.

Device-Local Player State

Forge Listen currently stores player state in browser localStorage.

Current keys include:

forge-player-progress
forge-completion-map
forge-last-completed-day
forge-playback-rate

This information is device-local and is not currently synchronized to a server or user account.

Future authentication and server-side completion storage may replace or supplement this behavior.

ESV Audio Integration

The browser requests audio from:

/api/audio?q=<passage>

The server route then contacts the Crossway ESV passage-audio API using the server-side ESV_API_KEY.

The API key is not intentionally exposed to the browser.

The audio route currently:

requires a passage query

only accepts passages present in the active Forge reading schedule

applies an in-memory per-IP request limit

uses reverse-proxy client IP headers for request identification

sends the ESV API key only from the server

forwards HTTP Range requests for audio seeking

preserves partial-content responses

streams audio instead of buffering the entire file in application memory

verifies that Crossway returned audio content

prevents public caching of proxied audio

returns controlled JSON errors when requests fail

logs useful server-side error information

The current rate limiter is intentionally simple and is appropriate for the present single-container deployment. A larger or multi-instance deployment may require a shared rate-limit store or reverse-proxy-level rate limiting.

Each deployment must use its own authorized ESV API key and comply with Crossway's current API terms and usage requirements.

This repository does not contain ESV audio files.

Security

Forge Listen is intentionally designed with a small public attack surface.

Current protections include:

server-side API credential handling

reading-schedule allowlisting for audio requests

per-IP request limiting

streamed audio responses

HTTP Range support

browser security headers

HTTPS in production

HSTS at the reverse proxy

no direct application-port exposure

private Docker proxy network

non-root container execution

dropped Linux capabilities

disabled privilege escalation

read-only container filesystem

no host filesystem mounts

bounded Docker logging

Current browser-facing security headers include:

X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()

A stricter Content Security Policy may be added later when the final production integrations and authentication model are established.

Planned Work

The following features are under consideration or planned but are not currently implemented:

GroupMe OAuth sign-in

secure user sessions

manual completion for people who read or listen outside the app

named daily completion rosters

persistent server-side completion storage

controlled GroupMe reminder or summary posts

administration tools

alternate reading paths

additional Forge-approved devotional resources

contributor documentation

automated build checks through GitHub Actions

Content Security Policy review before broader production rollout

Temporary GroupMe testing routes and bot credentials were removed after the initial technical experiments.

Public Release Checklist

Before making this repository public:

audit the current tracked files for secrets

audit full Git history for secrets

confirm that no .env file was ever committed

confirm that no API keys or GroupMe credentials appear in Git history

review test-only IDs or development artifacts

review AGENTS.md and CLAUDE.md for public-release suitability

confirm permission to publish any Forge branding included in the repository

choose an appropriate open-source license

review current ESV API and attribution requirements

review package dependencies and security advisories

test a clean clone using only the README

consider branch protection or a GitHub ruleset for main

A public repository allows others to view, clone, and fork the code. It does not grant write access to the original repository. Proposed outside changes normally arrive through pull requests.

Branding and Affiliation

Forge Listen is currently an unofficial private prototype.

The Forge name, logo, and related branding may be subject to separate ownership, permission, or trademark considerations.

Do not publicly redistribute Forge branding or present this project as an official Forge product without appropriate approval.

License

No open-source license has been selected yet.

Until a license is added, making the repository public allows the source to be viewed through GitHub but does not grant a general license to copy, modify, or redistribute the software beyond rights provided by applicable law and GitHub's terms.

Attribution

Reading schedule sourced from the 2026 Forge Listening Guide.

ESV® Bible audio © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.

Visit ESV.org for additional information.