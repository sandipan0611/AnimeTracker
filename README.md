# Anime Watch Tracker

A modular Node.js + PostgreSQL web app that connects to `hianime.fm` to fetch the anime catalog (list only, no watch history) and lets each user track their own watchlist.

## Features
- **hianime.fm Catalog Search**: Search anime directly from the home page without importing watch history.
- **User-Based Access Control**: Register/Sign in with isolated per-user watchlists (`PBKDF2` password hashing + HTTP-only session cookies).
- **Watchlist Categories**: `Watch Later`, `Watched`, and `Favourites`.
- **Episode Tracking**: `+1 Ep` button and manual episode input, automatically clamped to `totalEpisodes` and switching `Watch Later` to `Watched` when episodes are logged.
- **Persistent PostgreSQL (NeonDB)**: Ready for Render + NeonDB deployment.

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Set `DATABASE_URL` (see `.env.example`) to your NeonDB/PostgreSQL connection string:
   ```bash
   export DATABASE_URL="postgresql://..."
   npm start
   ```
3. Open `http://localhost:3000`.

## Deploy on Render
1. Push this repository to GitHub.
2. In **Render**, create a new **Blueprint** (or **Web Service**) connected to your repo (`render.yaml` is included).
3. Add `DATABASE_URL` in Render's **Environment Variables** using your NeonDB connection string.
