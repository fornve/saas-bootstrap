#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive
disk=/dev/disk/by-id/google-saas-postgres
mount_dir=/mnt/saas-data
for i in {1..60}; do
  [[ -b "$disk" ]] && break
  sleep 2
done
[[ -b "$disk" ]] || { echo 'PostgreSQL disk was not attached' >&2; exit 1; }
fs=$(blkid -s TYPE -o value "$disk" || true)
if [[ -z "$fs" ]]; then
  # Only initialize a disk without any existing filesystem or partition signatures.
  [[ -z $(wipefs --noheadings "$disk") ]] || { echo 'Unexpected disk signatures' >&2; exit 1; }
  mkfs.ext4 "$disk"
elif [[ "$fs" != ext4 ]]; then
  echo "Unexpected PostgreSQL disk filesystem: $fs" >&2
  exit 1
fi
uuid=$(blkid -s UUID -o value "$disk")
install -d -m 0755 "$mount_dir"
if ! grep -Eq "[[:space:]]${mount_dir}[[:space:]]" /etc/fstab; then
  printf 'UUID=%s %s ext4 defaults,nofail 0 2\n' "$uuid" "$mount_dir" >> /etc/fstab
fi
systemctl daemon-reload
mountpoint -q "$mount_dir" || mount "$mount_dir"
[[ $(findmnt -n -o UUID --mountpoint "$mount_dir") == "$uuid" ]]
install -d "$mount_dir/postgres"

# Docker must not start its restart-policy containers before the durable disk is mounted.
install -d /etc/systemd/system/docker.service.d
printf '[Unit]\nRequiresMountsFor=%s\n' "$mount_dir" > /etc/systemd/system/docker.service.d/postgres-disk.conf
systemctl daemon-reload

if ! docker compose version >/dev/null 2>&1; then
  apt-get update
  apt-get install -y ca-certificates curl
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian %s stable\n' "$(dpkg --print-architecture)" "$VERSION_CODENAME" > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
systemctl enable --now docker
install -d -m 0700 /opt/saas-bootstrap/releases
