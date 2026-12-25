# Custom Self-Hosted Version (Docker) — Metacowboy

Diese Datei dokumentiert **alle Anpassungen** dieser selbstgehosteten, eigenen Variante
von [f/prompts.chat](https://github.com/f/prompts.chat) sowie die Schritte, mit denen
die Änderungen vom Docker-Host in dieses Repository übernommen wurden.

| | |
|---|---|
| Upstream | `f/prompts.chat` (früher `awesome-chatgpt-prompts`) |
| Basis-Commit | `0b5fb18b` – *feat(models): offer MiniMax Flash and M4 in compatibility choices (#1286)* (2026-12-14) |
| Custom-Branch | `custom-selfhost` |
| Fork-Remote | `origin` = `git@github.com:Metacowboy/awesome-chatgpt-prompts.git` |
| Upstream-Remote | `upstream` = `https://github.com/f/prompts.chat.git` |
| Läuft auf | Windows-Host `iris`, Quelle `C:\DEV\prompts.chat`, Container `prompts-app` (`prompts.chat:local-v2`), Port `127.0.0.1:4444 → 3000`, öffentlich über Cloudflare Tunnel (`https://promt.metacowboy.com`) |

> `main` im Fork ist der unveränderte Upstream-Spiegel. **Alle** Anpassungen liegen im
> Branch `custom-selfhost`. Der alte Fork-Stand von 2023 ist im Branch `backup-2023`
> gesichert.

---

## 1. Docker: bauen & starten

Voraussetzungen: Container `prompts-db` (Postgres 17) im Docker-Netzwerk `prompts-net`,
Env-Datei `C:\DEV\prompts-app.env`, Host-Volume für Medien
(`E:/IMMICHmedia/PROMTSCHAT` → `/data/prompts-media`).

```powershell
cd C:\DEV\prompts.chat

# Image bauen (Dauer ca. 10–15 min)
docker build -f docker/Dockerfile -t prompts.chat:local .

# Container austauschen (Backup-Container behalten)
docker rm -f prompts-app-backup
docker stop prompts-app
docker rename prompts-app prompts-app-backup
docker run -d --name prompts-app --network prompts-net --restart unless-stopped `
  -p 127.0.0.1:4444:3000 `
  --env-file C:\DEV\prompts-app.env `
  -v E:/IMMICHmedia/PROMTSCHAT:/data/prompts-media `
  prompts.chat:local
```

Prisma-Migrationen laufen automatisch beim Container-Start (`docker/entrypoint.sh`
ruft `prisma migrate deploy`). Manuell:

```powershell
docker exec prompts-app npx prisma migrate deploy
```

### Env-Variablen (Namen – Werte stehen in `C:\DEV\prompts-app.env`, nicht im Repo)

| Variable | Zweck |
|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Postgres `prompts-db` |
| `AUTH_URL`, `NEXTAUTH_URL`, `AUTH_TRUST_HOST`, `AUTH_SECRET` | NextAuth |
| `PCHAT_AUTH_PROVIDERS`, `PCHAT_ALLOW_REGISTRATION` | Credentials-Login + offene Registrierung |
| `ENABLED_STORAGE=local`, `LOCAL_STORAGE_DIR=/data/prompts-media` | lokale Medienablage (statt URL/Hotlink) |
| `NEXT_PUBLIC_SENTRY_ENABLED`, `NEXT_TELEMETRY_DISABLED` | Telemetrie/Sentry aus |
| `NODE_ENV`, `PORT`, `HOSTNAME` | Laufzeit |

---

## 2. Änderungen gegenüber Upstream

### 2.1 Lokale Medien statt Hotlink (größter Block)

- **`src/lib/plugins/storage/local.ts`** (neu) – Storage-Plugin „Local Filesystem“:
  schreibt Uploads nach `LOCAL_STORAGE_DIR/<folder>/<datei>`, liefert
  `/api/media/<key>` zurück, `delete()` entfernt die Datei (mit Pfad-Prüfung).
- **`src/lib/plugins/storage/index.ts`** – registriert das Plugin, wenn
  `ENABLED_STORAGE=local`.
- **`src/app/api/media/[...path]/route.ts`** (neu) – liefert gespeicherte Medien aus,
  inkl. MIME-Mapping, Path-Traversal-Schutz und `immutable`-Cache-Header.
- **`src/lib/local-media-import.ts`** (neu) – lädt externe URLs (Bilder/Videos/Audio)
  einmalig herunter nach `prompt-media/imported/<sha1>.<ext>` und liefert die lokale
  `/api/media/...`-URL zurück; Typ-Erkennung über Content-Type, Magic Bytes und
  Dateiendung; 300-MB-Limit, 45-s-Timeout.
- **`src/lib/prompt-write.ts`**, **`src/app/api/prompts/[id]/examples/route.ts`**,
  **`src/app/api/admin/prompts/[id]/reference-images/route.ts`** – alle geschriebenen
  Medien-URLs werden vor dem Speichern lokal importiert (kein Hotlinking mehr).
- **`src/app/api/admin/prompts/[id]/route.ts`** – beim Admin-Löschen wird die lokale
  Mediendatei mitgelöscht.

### 2.2 Upload-Limit

- **`src/app/api/upload/route.ts`** – `MAX_VIDEO_SIZE` von 4 MB auf **90 MB** erhöht
  (self-hosted; Cloudflare-Tunnel-Limit ist 100 MB).

### 2.3 Referenzbilder für I2V-Prompts

- **`prisma/schema.prisma`** – `Prompt.referenceImages String[] @default([])` +
  Migration **`prisma/migrations/20261216120000_add_prompt_reference_images`**.
- **`src/app/api/admin/prompts/[id]/reference-images/route.ts`** (neu) – Admin-API
  (`PUT`, max. 30 Bilder, werden lokal importiert).
- **`src/components/prompts/reference-materials-slider.tsx`** (neu) + Einbindung in
  **`src/app/prompts/[id]/page.tsx`** – Slider „Reference materials“ auf der
  Detailseite, für Admins editierbar (hochladen, entfernen, umsortieren).
- i18n-Strings in **`messages/en.json`** und **`messages/de.json`**.

### 2.4 Video-Embeds (YouTube / Vimeo) + Thumbnails

- **`src/components/prompts/video-embed.tsx`** (neu) – `getYouTubeId()` (watch,
  youtu.be, shorts, live, embed, youtube-nocookie), `getVimeoId()`, `getEmbedUrl()`,
  `getEmbedThumbnail()` (i.ytimg.com), `<VideoEmbed>`-iframe.
- Detailseiten/Formular: **`media-preview.tsx`**, **`media-preview-with-examples.tsx`**,
  **`prompt-form.tsx`** – iframe statt `<video>` wenn Embed-URL erkannt.
- Karten/Slider/Galerie: **`prompt-card.tsx`**, **`examples-slider.tsx`**,
  **`user-examples-gallery.tsx`** – YouTube-Videos werden als Thumbnail + Link
  dargestellt (Video spielt erst auf der Detailseite).
- Zusätzlich: Bilder in Karten sind jetzt verlinkt (Klick öffnet den Prompt),
  Karte nutzt den echten `UpvoteButton` statt nur der Zählanzeige.

### 2.5 Datum: echtes Datum + Tagesfilter

- **`src/components/ui/animated-date.tsx`** – zeigt das echte Datum `YYYY-MM-DD`
  (lokale Zeit, nach Hydration) mit Tooltip `YYYY-MM-DD HH:MM UTC` statt relativer
  Angabe; Aufruf in `src/app/prompts/[id]/page.tsx` entsprechend ohne
  `relativeText`.
- **`src/lib/date-range.ts`** (neu) – `localDayRangeUtc(date, "Europe/Vienna")`:
  Tagesgrenzen in UTC.
- **`src/app/api/prompts/route.ts`**, **`src/app/prompts/(list)/page.tsx`**,
  **`src/components/prompts/infinite-prompt-list.tsx`** – neuer Filter
  `?date=YYYY-MM-DD` (Liste + API), sichtbarer Filter-Chip mit „clear filter“.
- **Sortierung** `sort=updated` („recently updated“) in API, Listenseite,
  `prompt-filters.tsx`, `messages`; der Link „Alle Prompts“ in
  `discovery-prompts.tsx` springt auf `/prompts?sort=updated`.

### 2.6 Votes: Mehrfach-Votes für Admins

- **`prisma/schema.prisma`** + Migration **`prisma/migrations/20261215130000_multi_votes`** –
  `PromptVote` erhält `id` (cuid) als Primärschlüssel, Index auf `(userId, promptId)`,
  alter Composite-PK entfällt.
- **`src/app/api/prompts/[id]/vote/route.ts`** – Admins dürfen denselben Prompt bis zu
  **5× pro Tag** upvoten (`daily_vote_limit`), normale Nutzer 1× (`already_voted`).
- **`src/components/prompts/upvote-button.tsx`** – Admin-Klick zählt immer positiv,
  `already_voted` wird als „gevotet“ gespiegelt, Tageslimit als Toast.
- Alle `findUnique({ userId_promptId })`-Stellen auf `findFirst` umgestellt:
  `api/prompts/[id]/route.ts`, `bots/[slug]/page.tsx`, `classifiers/[slug]/page.tsx`,
  `prompts/[id]/page.tsx`.

### 2.7 Homepage / UI aufgeräumt

- **`src/app/page.tsx`** – von ~490 auf ~40 Zeilen reduziert: nur noch Suche
  (`HeroCategories`) + `DiscoveryPrompts`; Sponsoren-, Statistik-, CLI- und
  „Built with“-Blöcke entfernt.
- **`src/components/prompts/hero-categories.tsx`** – Video-iframe entfernt, Suchfeld
  breiter/zentriert.
- **`src/components/prompts/discovery-prompts.tsx`** – `LatestBots` und
  `FeaturedTeams` deaktiviert (`false && …`).
- **`src/lib/plugins/widgets/index.ts`** – alle Sponsor-Widgets (IronBee, CodeRabbit,
  Book, Textream, CommandCode, SpaceFast, Soundboost) aus der Registry entfernt
  (`widgetPlugins = []`).

### 2.8 Auth / Registrierung

- **`prompts.config.ts`** – `auth.providers = ["credentials"]`,
  `allowRegistration = true` (vorher GitHub/Google/Apple, Registrierung aus).
- **`src/components/auth/login-form.tsx`**, **`register-form.tsx`** – `method="post"`,
  feste `id`s und `autoComplete`-Attribute (Passwort-Manager/Browser-Autofill).
- **`.docker-nocreds/config.json`** – leere `{}`-Datei, die den Docker-Build-Kontext
  ohne echte Credentials bedient (keine Geheimnisse enthalten).

### 2.9 KI / API / Sonstiges

- Beschreibungs-Limit **500 → 20000 Zeichen**: `prompt-form.tsx`,
  `src/app/docs/api/page.tsx`, `src/lib/mcp/tools/prompts.ts`,
  `src/lib/ai/prompt-builder-tools.ts` (Text + Schema + substr).
- **`src/lib/run-platforms.ts`** – neue Run-Plattform **`hermes-comfyui`**
  („Hermes → ComfyUI“, `https://iris.metacowboy.com/`) mit vorangestellter
  Systemanweisung (ComfyUI REST `http://localhost:8188`); in
  `run-prompt-button.tsx` wird `hermes-comfyui` immer als erste Plattform gelistet.
- **`docker/Dockerfile`** – `sed -i 's/\r$//' entrypoint.sh` vor `chmod +x`
  (Windows-Checkout mit CRLF → sonst `./entrypoint.sh: bad interpreter`).
- **`AGENTS.md`** – die von `next dev` eingefügten Next.js-Agent-Hinweisblöcke
  mitcommittet, damit der Arbeitsbaum sauber bleibt.
- **`package-lock.json`** – npm-Lockfile-Korrektur (`"dev": true` → `"devOptional": true`).

---

## 3. Datenbank-Migrationen (in dieser Version enthalten)

| Migration | Inhalt |
|---|---|
| `20261215130000_multi_votes` | `prompt_votes`: neue `id`-Spalte als PK, Index `(userId, promptId)` |
| `20261216120000_add_prompt_reference_images` | `prompts.referenceImages TEXT[]` |

Beide laufen beim Container-Start automatisch (siehe Abschnitt 1).

---

## 4. Arbeitsschritte: wie diese Änderungen hierher kamen

1. **Docker-Quelle auf `iris` lokalisiert:** Container `prompts-app`, Image
   `prompts.chat:local`, Quellverzeichnis `C:\DEV\prompts.chat`, Base-Commit
   `0b5fb18b`.
2. **Stand erfassen:** `git status --porcelain` auf `iris` → 40 geänderte Dateien und
   12 neue/untracked Dateien (Migrations, neue Komponenten, Libs, Routen).
3. **Patch-Paket bauen auf `iris`:**
   ```powershell
   cd C:\DEV\prompts.chat
   git add -A
   git write-tree                       # -> 8cfbbeccb1b00b847e9fffb182dfc3d917fce966
   git diff --cached --binary --output=C:\DEV\prompts-custom.patch
   git reset -q
   ```
   Ergebnis: `prompts-custom.patch`, 127 KB, 52 Dateien.
4. **Transfer auf den Mac:** `scp iris:C:/DEV/prompts-custom.patch ~/DEV/`.
5. **Anwenden auf den frischen Clone** (`~/DEV/prompts.chat`, gleiche Basis
   `0b5fb18b`): `git apply --whitespace=nowarn ../prompts-custom.patch` → sauber
   durchgelaufen.
6. **Verifikation auf Byte-Ebene:** `git add -A && git write-tree` auf dem Mac ergab
   denselben Tree-Hash `8cfbbeccb1b00b847e9fffb182dfc3d917fce966` wie auf `iris` —
   die lokale Kopie ist damit **identisch** mit der Docker-Quelle.
7. **Aufräumen:** das nicht versionierte Backup `src/components/ui/animated-date.tsx.bak`
   (alte Fassung der Datums-Komponente) wurde nicht übernommen.
8. **Dokumentation:** diese Datei `CUSTOM.md` ergänzt (Änderungsliste, Docker-Build,
   Env-Variablen, Migrationen, Update-Workflow).
9. **Commit & Push** auf Branch `custom-selfhost` zu `origin` per SSH (der gh-Token
   hat keinen `workflow`-Scope, deshalb schlug HTTPS-Push fehl).

---

## 5. Upstream-Änderungen später einholen

```bash
git fetch upstream
git switch custom-selfhost
git rebase upstream/main        # oder: git merge upstream/main
```

Konflikt-Hotspots (dort liegen eigene Änderungen):

- `prompts.config.ts` (Auth-Providers/Registrierung)
- `src/app/page.tsx`, `src/components/prompts/hero-categories.tsx`,
  `discovery-prompts.tsx`
- `src/components/prompts/prompt-card.tsx`, `media-preview*.tsx`,
  `examples-slider.tsx`, `user-examples-gallery.tsx`
- `prisma/schema.prisma` (`referenceImages`, `PromptVote.id`)
- `src/app/api/prompts/**` (`findUnique` → `findFirst`, `?date=`, Medien-Import)
- `src/components/ui/animated-date.tsx`

Nach dem Rebase neu bauen und testen:

```powershell
docker build -f docker/Dockerfile -t prompts.chat:local .
# Container wie in Abschnitt 1 tauschen, dann:
Invoke-WebRequest http://127.0.0.1:4444 -UseBasicParsing | Select-Object StatusCode
```

---

## 6. Rollback / Sicherungen

- `backup-2023` (Fork-Branch): alter Stand des Forks von 2023 (12 Commits), vor dem
  Aufsetzen dieser Version gesichert.
- `main`: Upstream-Spiegel (`0b5fb18b`), jederzeit als Vergleichsbasis nutzbar.
- Auf `iris`: Container `prompts-app-backup` und Image-Tag `prompts.chat:backup-dates`
  als Rückfallebene.
