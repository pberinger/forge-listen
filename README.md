Forge Listen

Forge Listen is a lightweight Bible listening web app built for The Forge HQ reading plan. It is designed to reduce friction for busy men by making each day’s assigned passages available through a simple, mobile-friendly audio player.

This repository is currently an unofficial private prototype.

Current Features

Daily readings from the 2026 Forge Listening Guide

One-tap ESV audio playback

Automatic passage-to-passage advancement

Playback speed controls from 0.75× to 2×

Saved playback-speed preference

Passage completion tracking

Daily completion progress

Most recently completed day saved on the device

Previous-day and next-day navigation

Responsive mobile layout

Docker deployment support

Completion and playback preferences are currently stored in the browser with localStorage. They are specific to each browser and device.

Technology

Next.js 16

React 19

TypeScript

Tailwind CSS 4

ESV API

Docker and Docker Compose

Requirements

For local development:

Node.js 24 or another version compatible with the project dependencies

npm

An ESV API key from Crossway

For Docker deployment:

Docker

Docker Compose

An ESV API key

Environment Variables

Create a file named .env.local in the project root for local development:

ESV_API_KEY=your_esv_api_key

For Docker Compose, create a file named .env in the project root:

ESV_API_KEY=your_esv_api_key

Environment files are excluded by .gitignore. Never commit API keys, access tokens, passwords, HAR exports, or other private credentials.

Local Development

Install dependencies:

npm ci

Start the development server:

npm run dev

Open:

http://localhost:3000

The main interface is located in:

app/page.tsx

The ESV audio proxy route is located in:

app/api/audio/route.ts

Production Build

Validate the project before deployment:

npm run build

Run the production build locally:

npm start

Open:

http://localhost:3000

If deleted routes or files produce stale Next.js type errors, remove the generated .next directory and rebuild:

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

The included Compose configuration publishes the app on port 3000.

Unraid Deployment

The current Unraid deployment is stored at:

/mnt/user/appdata/forge-listen

To update the live deployment after pushing changes to GitHub:

cd /mnt/user/appdata/forge-listen
git pull
docker compose up -d --build
docker compose ps
docker compose logs --tail=100

The container is configured to restart unless stopped manually.

A reverse proxy, HTTPS certificate, domain name, and any access controls are managed outside this repository.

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

Update the import in app/page.tsx.

Update visible year references and attribution text as needed.

Run npm run build.

Test the first day, a multi-passage day, and the final day before deployment.

The duplicate schedule file in the repository root is not used by the current page. The application imports the file inside the data directory.

How Completion Works

A passage is marked complete when its audio reaches the end. When all passages for a day are complete:

daily progress reaches 100 percent

the day displays Day complete

the last completed day is updated

the main control changes to Play Again

Replaying completed audio does not remove completion status.

Because completion is currently stored locally, clearing browser storage will reset completion history on that device.

ESV Audio Integration

The browser requests audio from:

/api/audio?q=<passage>

The server route then contacts the ESV API using the server-side ESV_API_KEY. The key is not intentionally exposed to the browser.

The route:

validates the passage query

forwards the request to the ESV passage-audio endpoint

verifies that the response is audio

returns the audio without public caching

logs useful error details on the server

Each deployment must use its own authorized ESV API key and comply with Crossway’s API terms and usage requirements.

This repository does not contain ESV audio files.

Planned Work

The following features are under consideration or planned but are not currently implemented:

GroupMe OAuth sign-in

secure user sessions

manual completion for people who read or listen outside the app

named daily completion rosters

persistent server-side completion storage

controlled GroupMe reminder or summary posts

improved project documentation and contributor guidance

automated build checks through GitHub Actions

Temporary GroupMe testing routes and bot credentials were removed after the initial technical experiments.

Security Notes

Before making this repository public:

audit the full Git history for secrets

confirm that no .env file was ever committed

confirm that no API keys or GroupMe tokens appear in source files

remove test-only IDs that should remain private

confirm permission to publish The Forge name and logo

choose an appropriate software license

review ESV API and attribution requirements

enable branch protection or a GitHub ruleset for main

A public repository allows others to view, clone, and fork the code. It does not allow strangers to edit the original repository unless they are explicitly granted write access. Proposed outside changes normally arrive through pull requests.

Branding and Affiliation

Forge Listen is currently an unofficial private prototype. The Forge name and logo may be subject to separate ownership, permission, or trademark considerations.

Do not publicly redistribute the branding or present the project as an official Forge product without appropriate approval.

License

No open-source license has been selected yet.

Until a license is added, the source code remains publicly viewable only if the repository is made public, but no general permission is granted to copy, modify, or redistribute it beyond rights provided by applicable law and GitHub’s terms.

Attribution

Reading schedule sourced from the 2026 Forge Listening Guide.

ESV® Bible audio © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.

Visit ESV.org for additional information.