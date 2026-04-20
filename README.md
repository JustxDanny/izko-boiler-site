# test.izko18.ru

Live mirror of the IZKO industrial equipment site (`http://test.izko18.ru`). Static HTML + images, deployed to an nginx VPS.

## Contents

- `index.html` — main landing page
- `products/*.html` — 6 category pages (heat, water supply, drainage, metalwork, landscaping, energy, auxiliary)
- `img/**` — hero, product, technology, project photos (~14 MB)

## Workflow

```
feature branch  →  push  →  PR on GitHub  →  review diff  →  merge to main
                                                                  ↓
                                                 VPS ~/deploy.sh (manual trigger)
                                                                  ↓
                                      git pull --ff-only + rsync → /var/www/ → live
```

- **`main`** = production. Never commit direct for non-trivial changes.
- **Feature branches** off `main`: `redesign-hero`, `fix-products-mobile`, etc.
- Merge via PR (squash preferred).
- Delete feature branches after merge.

## Deploy

Manual trigger. On VPS `[deploy-host]`:

```bash
~/deploy.sh
```

The script does `git pull --ff-only` then `rsync -a --delete ./ /var/www/test.izko18.ru/` with excludes for `izko-admin.php`, `*.bak*`, `*.archived`, and a few backup dirs that live only on the server.

## What's NOT in this repo

- `izko-admin.php` — server-side PHP admin panel (lives only on the VPS)
- `index.html.bak*`, `index.backup_*` — server-side backup snapshots
- `teplosnabzhenie.html.archived` — archived product page
- VPS deploy scripts — kept in the local parent folder only (they contain credentials)

## Local working parent

The working parent folder on the maintainer's machine (`projects/test.izko18.ru/`) contains this repo plus a `legacy/` archive of pre-git tooling. See the `CLAUDE.md` there for the full handoff.
