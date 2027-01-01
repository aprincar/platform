# Deployment

The App and Hub are static builds. Production runs on GitHub Pages and the planned destination is a native Cloudflare Worker. See [Operations](OPERATIONS.md) to publish or revert and [Cloudflare](CLOUDFLARE_DEPLOYMENT.md) for the Worker package.

Run `npm ci` and `npm run build:games` first. The games are build outputs and are not in Git.

- App build: `npm run build -w @aprincar/app` -> `apps/app/dist`
- Hub build: `npm run build -w @aprincar/hub` -> `apps/hub/dist`

Game registries may be hosted independently. Configure `VITE_APRINCAR_REGISTRY_URLS` as a comma-separated list of registry URLs. Remote registries must contain absolute `manifestUrl` and `entryUrl` values. The official/community registry build scripts accept `APRINCAR_GAMES_BASE_URL` to generate those URLs.

The App ships an official starter mirror for offline bootstrap; production registries can update independently without rebuilding game source into React.
