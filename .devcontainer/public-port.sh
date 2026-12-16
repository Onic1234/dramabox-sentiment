#!/usr/bin/env bash
set -euo pipefail

# Versi Debian 2.23 memakai Live Share dan bisa macet saat membaca port.
version=2.107.0
gh="$HOME/.local/bin/gh"
if [[ ! -x "$gh" ]] || ! "$gh" --version | grep -Fq "gh version $version "; then
  gh="$HOME/.cache/dramabox/gh-$version"
fi
if [[ ! -x "$gh" ]]; then
  [[ "$(uname -m)" == x86_64 ]] || { echo "Perlu GitHub CLI untuk arsitektur ini."; exit 1; }
  tmp=$(mktemp -d)
  trap 'rm -f "$tmp/gh.tar.gz" "$tmp/gh"; rmdir "$tmp"' EXIT
  archive="gh_${version}_linux_amd64"
  url="https://github.com/cli/cli/releases/download/v$version/$archive.tar.gz"
  curl -fsSL --max-time 45 "$url" -o "$tmp/gh.tar.gz"
  # SHA-256 dari gh_2.107.0_checksums.txt pada rilis resmi GitHub CLI.
  echo "3ff57ee1d323cf8ccb836f8fa4e59b9490aec0ebf596478e90f2ddd796bbb270  $tmp/gh.tar.gz" | sha256sum -c -
  tar -xOzf "$tmp/gh.tar.gz" "$archive/bin/gh" > "$tmp/gh"
  install -D -m 755 "$tmp/gh" "$gh"
fi

export GH_PROMPT_DISABLED=1 GH_NO_UPDATE_NOTIFIER=1
for delay in 0 5 10; do
  sleep "$delay"
  if timeout 30s "$gh" codespace ports visibility 8000:public -c "$CODESPACE_NAME"; then
    echo "GitHub CLI berhasil mengatur port 8000 menjadi Public."
    exit 0
  fi
done
exit 1
