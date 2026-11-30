#!/usr/bin/env bash
# Remove only verified, historical product branches. No changes in plan mode.
set -euo pipefail
repo=aprincar/platform
mode="${1:---plan}"
[[ "$mode" == --plan || "$mode" == --apply ]] || { echo "Usage: bash scripts/prune-reconciled-branches.sh [--plan|--apply]" >&2; exit 2; }
command -v gh >/dev/null || { echo "Requires GitHub CLI (gh)." >&2; exit 1; }
command -v git >/dev/null || { echo "Requires git." >&2; exit 1; }
gh auth status
remote="$(git remote get-url origin)"
case "$remote" in
  https://github.com/aprincar/platform|https://github.com/aprincar/platform.git|git@github.com:aprincar/platform.git|ssh://git@github.com/aprincar/platform.git) ;;
  *) echo "Unexpected origin: $remote" >&2; exit 1 ;;
esac
# These were compared with develop. Never add a ref without reviewing its history.
refs=(
  'chore/first-production-roadmap|d5caa2cc6f74ebd29a0e040a5156a9f58c8443d3'
  'chore/legacy-repository-cutover|1c0f6680a49ebdbc81b9ddce4c8a98ec91e44f27'
  'chore/monorepo-redesign-compat|d0a01aa2da310aa929389aa94f5a9d91a7d8ffbd'
  'chore/preserve-legacy-refs|704ec18b82a0b5a4d95e3a6fa0d62a198437d199'
  'ci/pages-approved-ui-preview|2e1df903c872ca5daf48dbd99916c5f42a4e95d7'
  'feat/approved-ui-1to1|98fab1890a9a256dccbcd8431ca8a1150473c850'
  'feat/migrate-official-games-redesign|2cbc19959cc25cde14803d219b29deffe4b5a92d'
  'feat/production-v5-integration|47df9c4154f289f7182889d3f5c554d57db96c7a'
  'feat/v1-1-metadata-and-learning-engine|3d1cf32ce85e8d7fd62a3419590cfe5204d23528'
)
git fetch origin develop
target="$(git rev-parse FETCH_HEAD)"
leases=()
deletions=()
for entry in "${refs[@]}"; do
  IFS='|' read -r name pin <<< "$entry"
  ref="refs/heads/$name"
  current="$(git ls-remote --heads origin "$ref" | cut -f1)"
  if [[ -z "$current" ]]; then
    echo "Already removed: $name"
    continue
  fi
  [[ "$current" == "$pin" ]] || { echo "Ref changed: $name; aborting." >&2; exit 1; }
  git merge-base --is-ancestor "$pin" "$target" || { echo "Unmerged history: $name" >&2; exit 1; }
  [[ "$(gh pr list -R "$repo" --state open --head "$name" --limit 1 --json number --jq length)" == 0 ]] || { echo "Open PR: $name" >&2; exit 1; }
  [[ "$(gh pr list -R "$repo" --state open --base "$name" --limit 1 --json number --jq length)" == 0 ]] || { echo "Open PR targets: $name" >&2; exit 1; }
  echo "Eligible: $name ($pin)"
  leases+=("--force-with-lease=$ref:$pin")
  deletions+=(":$ref")
done
if [[ "$mode" == --plan || "${#deletions[@]}" == 0 ]]; then
  echo "No remote references modified. Eligible: ${#deletions[@]}."
  exit 0
fi
[[ "$(git ls-remote --heads origin refs/heads/develop | cut -f1)" == "$target" ]] || { echo "Develop moved; run again." >&2; exit 1; }
git push --atomic "${leases[@]}" origin "${deletions[@]}"
echo "Deleted ${#deletions[@]} historical branch references; commits remain reachable from develop."
