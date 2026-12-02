# Rewind

Your year in music as stories, like Spotify Wrapped, made from your own [Navidrome](https://www.navidrome.org/) server or your [ListenBrainz](https://listenbrainz.org) history.

**Use it at [rewind.noiseops.net](https://rewind.noiseops.net)**, or click *Try the demo* there to see it with made-up data.

![Four Rewind slides: the cover, the top artist, the top 5 albums and the top 5 songs](docs/slides.jpg)

## What you get

Ten slides that play on their own like Instagram stories:

1. Cover with your username and the year
2. Minutes listened, plays, number of artists and songs
3. Plays month by month, with your loudest month
4. Your top artist, with their picture, plays, hours and share of your year
5. Top 5 artists
6. Top 5 albums
7. Top 5 songs
8. Habits: peak hour, favourite day, longest streak of days, biggest day and the song you put on repeat
9. A listening "personality" (The Devotee, The Explorer, The Night Owl and others)
10. A share image to download, in **Story 1080x1920** or **Square 1080x1080**

![Share images in story and square format](docs/cards.jpg)

Tap the right side to skip, the left side to go back, hold to pause. On a computer, the arrow keys and the space bar work too.

## How to use it

Open [rewind.noiseops.net](https://rewind.noiseops.net) and pick where your plays are.

### With Navidrome

1. Choose **Navidrome**.
2. Enter your server address (the same one you open in the browser, e.g. `https://music.example.com`), your username and password.
3. Pick the year and click **Rewind my year**.

You need **Navidrome 0.64 or newer**. See [Where the data comes from](#where-the-data-comes-from) for why.

Optional: open **Older plays from Last.fm** and enter a ListenBrainz username to fill in the part of the year before your Navidrome started keeping history (more on that below).

### With ListenBrainz

1. Choose **ListenBrainz**.
2. Enter your ListenBrainz username.
3. Pick the year and click **Rewind my year**.

No password or token is needed, because listening histories on ListenBrainz are public.

## Where the data comes from

### Navidrome

The Subsonic API that music apps use only keeps a total play count per song and the date of the last play, so it can't tell what you listened to in a given month. Rewind uses Navidrome's own play history instead:

- Since **Navidrome 0.59** (December 2025), every play is saved with its date and time. This is on by default (`ND_ENABLESCROBBLEHISTORY=true`).
- Since **Navidrome 0.64** (September 2026), that history is available through Navidrome's API.

Rewind does what Navidrome's web interface does:

| Step | Request |
| --- | --- |
| Log in | `POST /auth/login` |
| Get the year's plays | `GET /api/scrobble?from=…&to=…` |
| Get titles, artists, albums and lengths | `GET /api/song?id=…` |
| Get covers and artist pictures | `GET /rest/getCoverArt?id=…` |

Navidrome only returns the plays of the user who logged in, so nobody can see anyone else's history.

Plays only exist from the moment your server ran 0.59 or newer, and only when your player app reports them to Navidrome (the web interface and most Subsonic apps do).

### ListenBrainz

[ListenBrainz](https://listenbrainz.org) is a free and open service, run by the MetaBrainz Foundation, that keeps your listening history. Rewind reads it with just your username.

- **Navidrome can scrobble to it:** in Navidrome, go to **Personal**, switch on **Scrobble to ListenBrainz** and paste your ListenBrainz user token.
- **It can import your Last.fm history:** in ListenBrainz, go to **Settings → Import** and enter your Last.fm username.

### Navidrome and ListenBrainz together

When you use both, Navidrome's history wins wherever it exists. ListenBrainz is only used for dates **before Navidrome's first recorded play** in that year. If your Navidrome also scrobbles to Last.fm or ListenBrainz, the same plays are in both places, and this rule keeps them from being counted twice. The minutes slide says where the plays came from.

### Why not Last.fm directly?

Last.fm's API needs an API key, and Last.fm now only gives keys to Pro subscribers. Its website also blocks scripts with a bot check, so a Last.fm history can't be read with only a username. Importing it into ListenBrainz is free and solves that.

## Privacy and security

Rewind is a static page. There is no Rewind server, database, account or analytics.

- **Your browser talks directly** to your Navidrome and/or ListenBrainz. Nothing is sent anywhere else.
- **Your Navidrome password** only goes to your Navidrome's login, the same as signing in to its web interface. It is never stored, and the field is cleared right after use. Covers are loaded with the token Navidrome hands back after login, not with the password.
- **What is remembered:** only the source, Navidrome address, usernames and year, in your browser's `localStorage`, so the form is pre-filled next time.
- **Strict Content Security Policy:** the page only runs its own scripts and styles. Fonts are bundled, so nothing is loaded from third-party servers. On Cloudflare the same policy is also sent as a header (see `_headers`).
- **Names are treated as text:** track, album and artist names are inserted as text, never as HTML.
- **Open source:** everything Rewind does is in `js/`, with no build step and no minified bundle, so you can read exactly what runs.

## Reaching your Navidrome

Because your browser is what talks to Navidrome, the device you use must be able to reach it:

- **https:** [rewind.noiseops.net](https://rewind.noiseops.net) is served over `https`, and browsers block `https` pages from calling plain `http` addresses. Your Navidrome must be on `https` too. If it only answers on `http` in your local network (e.g. `http://192.168.1.10:4533`), run Rewind yourself (see below) and open it over `http`.
- **VPN or Tailscale:** if your Navidrome is only reachable through a VPN or Tailscale, the device must be connected to it.
- **Reverse proxy:** Navidrome sends the CORS headers Rewind needs. If you use a reverse proxy, make sure it doesn't remove them.

## Run it yourself

Rewind is plain HTML, CSS and JavaScript modules, with no framework and no build step. Any static file server works.

### Locally

```bash
git clone https://github.com/giomustcode/rewind.git
cd rewind
python3 -m http.server 8080
```

Open <http://localhost:8080>. Opening `index.html` straight from disk won't work, because browsers block JavaScript modules on `file://`.

### Docker, next to Navidrome

```bash
git clone https://github.com/giomustcode/rewind.git
cd rewind
docker compose up -d --build
```

Open `http://your-server:4535`. `config.js` is mounted into the container, so you can edit it without rebuilding.

### Cloudflare (Workers static assets)

The repository already has a `wrangler.jsonc` that serves the folder as static assets. `.assetsignore` keeps the repo files (README, tests, Docker files) out of the site, and `_headers` adds the security headers.

1. Fork or clone this repository to your GitHub account.
2. In the Cloudflare dashboard, go to **Workers & Pages → Create** and import the repository from GitHub.
3. Use these settings:

   | Setting | Value |
   | --- | --- |
   | Project name | `rewind` (or change `name` in `wrangler.jsonc` to match) |
   | Build command | *(leave empty)* |
   | Deploy command | `npx wrangler deploy` |
   | Non-production branch deploy command | `npx wrangler versions upload` |

4. Deploy. Every push to `main` deploys again.
5. Optional: under **Settings → Domains & Routes**, add a custom domain on a domain you have on Cloudflare (e.g. `rewind.example.com`).

From your own machine, `npx wrangler deploy` does the same.

### Any other static host

GitHub Pages, Netlify, nginx, Caddy and others all work. Serve the repository folder as it is.

## Configuration

Edit `config.js`:

| Setting | What it does |
| --- | --- |
| `navidromeUrl` | Pre-fills the Navidrome address. Useful when you host Rewind for the users of one server. |
| `sourceUrl` | Link to the source code, shown in the privacy note. |

## URL shortcuts

| URL | Result |
| --- | --- |
| `?demo` | Starts the demo with made-up data |
| `?source=listenbrainz&user=NAME&year=2026&go` | Starts a ListenBrainz recap right away (handy to share) |
| `&slide=N` | Opens on slide N and stops auto-advance (handy for screenshots) |

Passwords can never be passed in the URL.

## Troubleshooting

| Message or problem | What to do |
| --- | --- |
| *Could not reach your server* | Check the address, that this device can reach it (VPN/Tailscale), and that it uses `https` if Rewind does. |
| *Wrong Navidrome username or password* | Use the same login as Navidrome's web interface. |
| *This Navidrome has no play history API yet* | Update Navidrome to 0.64 or newer (`docker compose pull && docker compose up -d`). |
| *Only a few plays found* | Navidrome records plays since 0.59, and only when your player reports them. Check that `ND_ENABLESCROBBLEHISTORY` isn't `false`, or add a ListenBrainz username to fill in older plays. |
| *ListenBrainz user not found* | Check the username at `https://listenbrainz.org/user/NAME`. |
| ListenBrainz shows fewer plays than Last.fm | The Last.fm import may still be running. Check its status in ListenBrainz settings. |
| Generated art instead of a cover | The album has no cover in your library or on the Cover Art Archive. |

## Project structure

| Path | What it does |
| --- | --- |
| `index.html` | The page and the form |
| `config.js` | Settings for your deployment |
| `js/main.js` | The flow: form, loading, starting the story |
| `js/navidrome.js` | Navidrome client: login, play history, songs, cover URLs |
| `js/listenbrainz.js` | ListenBrainz client and the merge with Navidrome's history |
| `js/stats.js` | Turns plays into the recap: top 5s, minutes, months, habits, personality |
| `js/covers.js` | Loads covers, picks each slide's colours, draws art when a cover is missing |
| `js/slides.js` | The slides and the story player |
| `js/share.js` | Draws the share images on a canvas |
| `js/demo.js` | Made-up data for the demo |
| `css/style.css` | All styles |
| `fonts/` | Unbounded, Inter and VT323, with their licenses |
| `_headers` | Security headers, applied by Cloudflare |
| `wrangler.jsonc`, `.assetsignore` | Cloudflare deploy settings and the files left out of the site |
| `docs/` | Images used in this README |
| `tests/` | Browser tests |

Every play from any source is turned into the same shape before the stats are calculated:

```js
{ ts, artist, credit, track, album, durationMs, cover, artistImage }
```

## Tests

The tests run in the browser, including a simulated Navidrome. Serve the folder and open:

- `/tests/` for the unit tests (add `?live` to also test against the real ListenBrainz API)
- `/tests/cards.html` to render both share images from the demo data

## License

MIT, see [LICENSE](LICENSE).

Fonts: [Unbounded](https://github.com/googlefonts/unbounded), [Inter](https://github.com/rsms/inter) and [VT323](https://github.com/google/fonts/tree/main/ofl/vt323), all under the SIL Open Font License (see `fonts/`).
