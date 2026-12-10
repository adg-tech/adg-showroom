# Showroom QR Analytics

One dashboard for the ten brand QR-code pages in this repo.

## How it works

Each brand page loads t.js, which sends a page view (and any link clicks)
to /api/track. Counters live in Redis. The dashboard at / reads them
through /api/stats, behind a passcode.

Nothing personal is stored: no names, emails, IP addresses or cookies.
Just counters.

## Deployed as

Vercel project: showroom-analytics (team: ADG's projects)
Root Directory: showroom-analytics
Framework Preset: Other

The URL must stay showroom-analytics.vercel.app, because all ten brand
pages reference that host. Renaming the project breaks tracking.

## Environment variables

KV_REST_API_URL    set automatically when a Redis store is connected
KV_REST_API_TOKEN  set automatically when a Redis store is connected
DASH_PASSCODE      the dashboard passcode, set by hand

After changing any of these, redeploy so they take effect.

## The snippet on each brand page

Just before the closing body tag:

    <script src="https://showroom-analytics.vercel.app/t.js" data-brand="envision" defer></script>

The data-brand values in use:

    envision-site             envision
    tori-petite-site          tori-petite
    cornerstone-site          cornerstone
    crlaine-88-site           crlaine-88
    lexington-pds-site        lexington-pds
    precedent-site            precedent
    norwalk-louise-site       norwalk-louise
    rowe-comfort-craft-site   rowe-comfort-craft
    sherrill-9600-9700-site   sherrill-9600-9700
    theoalex-tailor-fit-site  theodore-alexander

## Notes

Every page load counts, so one visitor scanning twice counts twice.
Daily rows expire after about 13 months; all-time totals do not.

To add a brand, drop the snippet on its page with a new data-brand value.
It appears on the dashboard at its first scan. For a friendly display
name, add a line to the LABELS list at the top of api/stats.js.

Storage: Vercel Blob store showroom-analytics-blob, public access.
