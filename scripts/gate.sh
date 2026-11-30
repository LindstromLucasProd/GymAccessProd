#!/usr/bin/env bash
# Quality gate de GymAccess. Mismo comando en local y en CI.
#   bash scripts/gate.sh <alcance> [<alcance> ...]
# Alcances: lint · format · types · unit · build · db · e2e · rapido (lint+format+types+unit) · all
#   format  revisa con Prettier solo los archivos cambiados contra origin/main (formato "al tocar").
#   db/e2e  necesitan Supabase local corriendo (supabase start) y Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="${GATE_BASE:-origin/main}"
ok() { printf '\033[32m✓ %s\033[0m\n' "$1"; }
paso() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }

cambiados() {
  git fetch -q origin main 2>/dev/null || true
  { git diff --name-only --diff-filter=ACMR "$BASE"...HEAD 2>/dev/null; git diff --name-only --diff-filter=ACMR HEAD; git ls-files --others --exclude-standard; } |
    sort -u | grep -E '\.(ts|tsx|js|mjs|cjs|json|css|md|yml|yaml)$' || true
}

supabase_arriba() {
  command -v supabase >/dev/null || { echo "✗ Falta la CLI de Supabase (https://supabase.com/docs/guides/local-development)"; exit 1; }
  supabase status >/dev/null 2>&1 || { echo "✗ Supabase local no está corriendo: supabase start"; exit 1; }
}

correr() {
  case "$1" in
    lint) paso 'ESLint'; pnpm exec eslint . && ok lint ;;
    format)
      paso "Prettier (archivos cambiados contra $BASE)"
      mapfile -t F < <(cambiados)
      if [ ${#F[@]} -eq 0 ]; then ok 'format (sin archivos cambiados)'; else pnpm exec prettier --check --ignore-unknown "${F[@]}" && ok format; fi ;;
    types) paso 'TypeScript'; pnpm exec tsc -b && ok types ;;
    unit) paso 'Vitest'; pnpm exec vitest run && ok unit ;;
    build) paso 'Build'; pnpm build && ok build ;;
    db) paso 'pgTAP (supabase test db)'; supabase_arriba; supabase db reset --local >/dev/null && supabase test db && ok db ;;
    e2e) paso 'Playwright'; supabase_arriba; pnpm exec playwright test && ok e2e ;;
    rapido) correr lint; correr format; correr types; correr unit ;;
    all) correr rapido; correr build; correr db; correr e2e ;;
    *) echo "Alcance desconocido: $1 (lint|format|types|unit|build|db|e2e|rapido|all)"; exit 2 ;;
  esac
}

[ $# -eq 0 ] && set -- rapido
for a in "$@"; do correr "$a"; done
printf '\n\033[32mGate OK: %s\033[0m\n' "$*"
