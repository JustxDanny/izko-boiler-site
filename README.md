# test.izko18.ru

Live mirror of the IZKO industrial equipment site hosted at `http://test.izko18.ru` (VPS `[deploy-host]`, nginx, `/var/www/test.izko18.ru/`).

## Contents

- `index.html` — main landing page
- `products/*.html` — 6 category pages (heating, water supply, drainage, metalwork, landscaping, energy, auxiliary)
- `img/**` — hero, product, technology, and project photos (~14 MB)

## Purpose

Working copy for design iteration with Claude (claude.ai/design). Not the deployment source of truth — production lives on the VPS. Changes made here need to be pushed back to the server (see deploy scripts in the parent `projects/test.izko18.ru/` working folder, kept out of this repo because they contain credentials).

## Snapshot taken

2026-04-20 — pulled from live `/var/www/test.izko18.ru/`.
