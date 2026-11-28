#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

version=${1:-}
[[ -n "$version" ]] || { echo 'Usage: make deploy VERSION=<git-tag-or-commit>' >&2; exit 2; }
commit=$(git rev-parse --verify --end-of-options "$version^{commit}")
config=${DEPLOY_ENV_FILE:-.env.prod}
[[ -f "$config" ]] || { echo "Missing $config; see .env.prod.example" >&2; exit 2; }
# Local operator-owned configuration, kept out of Git.
set -a
source "$config"
set +a
export APP_VERSION="$commit" DOCKER_DEFAULT_PLATFORM=linux/amd64
: "${GCP_PROJECT_ID:?}" "${GCP_ZONE:?}" "${GCP_VM_NAME:?}" "${DOMAIN:?}"
: "${FIREBASE_PROJECT_ID:?}" "${FIREBASE_AUTH_DOMAIN:?}" "${FIREBASE_WEB_API_KEY:?}"
[[ "$DOMAIN" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] || { echo 'DOMAIN must be a public hostname (no scheme or port)' >&2; exit 2; }
[[ "${POSTGRES_PASSWORD:-}" =~ ^[a-fA-F0-9]{64}$ ]] || { echo 'Generate POSTGRES_PASSWORD with openssl rand -hex 32' >&2; exit 2; }
[[ "${POSTGRES_DATA_DIR:-/mnt/saas-data/postgres}" == /mnt/saas-data/postgres ]] || { echo 'VM deployment requires the Terraform data mount' >&2; exit 2; }

umask 077
bundle=$(mktemp -d)
trap 'rm -rf -- "$bundle"' EXIT
mkdir "$bundle/src" "$bundle/upload"
git archive "$commit" | tar -x -C "$bundle/src"
cp "$config" "$bundle/upload/deploy.env"
cp "$bundle/src/compose.prod.yaml" "$bundle/src/scripts/deploy-vm.sh" "$bundle/upload/"

docker compose --env-file "$config" -f "$bundle/src/compose.prod.yaml" build api caddy
images=("saas-bootstrap-api:$commit" "saas-bootstrap-web:$commit")
for image in "${images[@]}"; do
  [[ $(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image") == linux/amd64 ]] || { echo "Wrong platform: $image" >&2; exit 1; }
done
docker save --platform linux/amd64 "${images[@]}" | gzip > "$bundle/upload/images.tar.gz"

remote=".saas-incoming-${commit:0:12}-$(date +%s)-$$"
ssh_flags=(--project "$GCP_PROJECT_ID" --zone "$GCP_ZONE" --tunnel-through-iap)
gcloud compute ssh "$GCP_VM_NAME" "${ssh_flags[@]}" --command "umask 077; mkdir -- '$remote'"
gcloud compute scp "$bundle/upload/"* "$GCP_VM_NAME:~/$remote/" "${ssh_flags[@]}"
gcloud compute ssh "$GCP_VM_NAME" "${ssh_flags[@]}" --command \
  "trap 'rm -rf -- $remote' EXIT; sudo bash \"\$HOME/$remote/deploy-vm.sh\" '$commit'"

ready=$(curl -fsS --retry 24 --retry-delay 5 --retry-all-errors --retry-max-time 180 --max-time 8 "https://$DOMAIN/api/ready")
[[ "$ready" == '{"ready":true}' ]] || { echo 'Unexpected API readiness response' >&2; exit 1; }
printf 'Deployed %s at https://%s (API ready)\n' "$commit" "$DOMAIN"
