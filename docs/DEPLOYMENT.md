# Deployment

The App and Hub are static builds. Production runs on GitHub Pages and the planned destination is a native Cloudflare Worker. See [Operations](OPERATIONS.md) to publish or revert and [Cloudflare](CLOUDFLARE_DEPLOYMENT.md) for the Worker package.

Run `npm ci` and `npm run build:games` first. The games are build outputs and are not in Git.

- App build: `npm run build -w @aprincar/app` -> `apps/app/dist`
- Hub build: `npm run build -w @aprincar/hub` -> `apps/hub/dist`

The App only opens the games built with it. During development, the Hub can also list other HTTPS registries set in `VITE_APRINCAR_REGISTRY_URLS`, a comma-separated list; the security policy of the built site blocks them. `APRINCAR_GAMES_BASE_URL` sets the address used when the registries are generated.

Every game ships with the App build, so publishing a new game means publishing the App again.
