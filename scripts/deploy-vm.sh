#!/usr/bin/env bash
set -euo pipefail
umask 077

commit=${1:?Missing release commit}
[[ "$commit" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]
incoming=$(dirname "$(realpath "$0")")
root=/opt/saas-bootstrap
release="$root/releases/$commit"
exec 9>/var/lock/saas-bootstrap-deploy.lock
flock -n 9 || { echo 'Another deployment is running' >&2; exit 1; }
mountpoint -q /mnt/saas-data && [[ -d /mnt/saas-data/postgres ]] || { echo 'Persistent PostgreSQL disk is not mounted' >&2; exit 1; }

install -d -m 0700 "$release"
install -m 0600 "$incoming/compose.prod.yaml" "$release/compose.prod.yaml"
install -m 0600 "$incoming/deploy.env" "$release/deploy.env"
docker load -i "$incoming/images.tar.gz"
export APP_VERSION="$commit"
compose=(docker compose --env-file "$release/deploy.env" -f "$release/compose.prod.yaml")
"${compose[@]}" config --quiet
"${compose[@]}" up -d --no-build --wait --wait-timeout 120 db
"${compose[@]}" run --rm --no-deps api node dist-api/server/migrate.js
"${compose[@]}" up -d --no-build --wait --wait-timeout 120
ln -sfn "$release" "$root/current"
