# Baseline

A personal health and training dashboard that brings Coros, Garmin and Strava together.

Live at **https://naamgh.github.io/baseline/**

## How it works

- Every morning around 6am Sydney time, a GitHub Action signs in to Strava, Garmin and Coros, downloads anything new, merges it and rebuilds the site.
- Rides come from Garmin first. Runs, swims, strength, sleep, HRV and daily health come from Coros first. Strava fills gaps and adds route maps, gear and the names you gave your activities.
- When the same session shows up in more than one app (within 15 minutes), it's merged into one.
- Raw data per source lives in `data/sources/`. The merged files the site reads are in `public/data/`.

## Secrets to add

Go to the repo on GitHub, then **Settings → Secrets and variables → Actions → New repository secret**. Add each of these:

| Name | What it is |
| --- | --- |
| `GARMIN_API_KEY` | Your Garmin Connect Personal API key |
| `STRAVA_CLIENT_ID` | From your Strava API app |
| `STRAVA_CLIENT_SECRET` | From your Strava API app |
| `STRAVA_REFRESH_TOKEN` | See the Strava steps below |
| `COROS_EMAIL` | The email you sign in to Coros with |
| `COROS_PASSWORD` | Your Coros password |
| `COROS_REGION` | Optional. Only set it to `eu` if your Coros account is European |
| `CARTO_API_KEY` | Free key from carto.com/basemaps/apikey for the dark map tiles |

### Strava steps

1. Go to https://www.strava.com/settings/api and create an app. Use `localhost` as the Authorization Callback Domain. Copy the **Client ID** and **Client Secret** into the two secrets above.
2. Open this link in your browser, replacing `YOUR_ID` with your Client ID:
   `https://www.strava.com/oauth/authorize?client_id=YOUR_ID&response_type=code&redirect_uri=http://localhost&approval_prompt=force&scope=read,activity:read_all,profile:read_all`
3. Click **Authorize**. The next page won't load, and that's expected. Copy the `code=` value from the address bar.
4. In Terminal, run this with your three values filled in:
   ```
   curl -s -X POST https://www.strava.com/oauth/token -d client_id=YOUR_ID -d client_secret=YOUR_SECRET -d code=THE_CODE -d grant_type=authorization_code
   ```
5. Copy the `refresh_token` value from the reply into the `STRAVA_REFRESH_TOKEN` secret.

### About Coros

Coros has no public API, so the refresh signs in the same way the Coros Training Hub website does. It can break if Coros changes their site. If it does, the dashboard keeps showing your last good data and puts a notice at the top.

### Garmin key expiry

Garmin Personal API keys expire (30 days to 1 year). Put the expiry date in `public/data/config.json` as `"garminKeyExpires": "2027-12-21"` and the dashboard warns you 3 weeks before. If the key is rejected, you get a notice straight away.

## Turn on the site

**Settings → Pages → Build and deployment → Source: GitHub Actions.**

Then **Actions → Refresh data and deploy → Run workflow**. Tick *full* the first time to pull all your history.

## Edit your goals

Everything in `public/data/config.json` can be edited on GitHub (pencil icon): weekly run and ride targets, sleep target, weight targets, FTP, threshold HR and race dates. Saving the file redeploys the site.

## Run it locally

```
npm install
npm run dev
```

## Map key

The map tiles come from CARTO and need a free key. Because the site is public, the key ends up in the page like any map key. In the CARTO dashboard, restrict it to `naamgh.github.io` so nobody else can use it.
