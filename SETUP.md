# 3C Content Library - Setup

*Last updated: 28 December 2026*

## 1. What It Is

Repository `Anica-blip/3c-content-library`: the 3C Public Library and Aurion's Vault. Plain HTML, CSS and JavaScript with a Supabase database, files in Cloudflare R2 and two Cloudflare Workers.

#### Data Loading Architecture

The 3C Content Library uses a **two-tier architecture** for optimal performance:

##### 1. Folder Metadata (Supabase Database)
**What loads from Supabase:**
- Folder structure (root folders and sub-folders)
- Folder titles (e.g., `anica_chats`)
- Folder slugs/URLs
- Sub-folder counts
- Item counts per folder (`actual_item_count`)
- Folder hierarchy (parent/child relationships)

**When it loads:**
- On initial page load
- When navigating to folder pages via `?folder=slug`

**Database View Used:**
- `folders_with_stats` - Provides folder metadata with calculated item counts

##### 2. Content Files (Cloudflare R2)
**What loads from Cloudflare R2:**
- PDF files
- Flipbook JSON manifests
- Thumbnails/images
- Video files
- All actual content assets

**When it loads:**
- When content is opened as a standalone page via `?content=id`
- Content loads **directly from Cloudflare R2 URLs** stored in the database
- **No dependency on folder context** - content pages are standalone and fast

**Key Point:**
Once you click to open content from a root or sub-folder, that content opens from **Cloudflare R2 as a standalone landing page**. Supabase is **NOT** attached to loading that content - only the initial folder metadata comes from Supabase.

#### URL Structure

##### Folder Pages
```
?folder=slug
```
- Loads folder metadata from Supabase
- Displays folder contents (subfolders and content thumbnails)
- Example: `?folder=anica_chats`

##### Standalone Content Pages (NEW FORMAT - CURRENT)
```
?folder=table_name&url=custom_url&view=pdf-only
?folder=table_name&url=custom_url&view=flipbook-only
```
- **folder** = `table_name` column from database (e.g., `anica_chats`, `aurion_reports`, `foundation`)
- **url** = `custom_url` column from database (e.g., `anica_chats_issue.08`, `flow_under_friction_level.2`)
- **view** = `pdf-only` or `flipbook-only` (hides sidebar, shows only content)
- Files load from `url` column (Cloudflare R2 URL)
- Works for both `content_public` and `content_private` tables

**Examples:**
- PDF: `?folder=anica_chats&url=anica_chats_issue.08&view=pdf-only`
- Flipbook: `?folder=foundation&url=flow_under_friction_level.2&view=flipbook-only`

##### Legacy Content Pages (BACKWARD COMPATIBILITY)
```
?content=id&view=pdf-only
```
- Still supported for old links
- Example: `?content=abc123&view=pdf-only`

#### Content Types Supported

1. **PDF Documents**
   - Thumbnail stored in R2
   - PDF file stored in R2
   - Opens in modal viewer

2. **Flipbook Documents**
   - JSON manifest stored in R2
   - Opens in `flipbook-viewer.html?manifest=R2_URL`
   - Interactive page-turning experience

3. **Videos**
   - Video files stored in R2
   - Embedded or iframe display

4. **Images**
   - Image files stored in R2
   - Direct display

5. **Audio**
   - Audio files stored in R2
   - Audio player controls

#### Performance Benefits

- **Fast folder browsing**: Lightweight metadata from Supabase
- **Fast content loading**: Direct R2 URLs, no database queries
- **Standalone content**: Share direct links that load instantly
- **Scalable**: R2 handles all heavy content delivery

### Content Page Styles

The site has two sections that share one domain and one Supabase project: the **Main Library** (`library.html`) and **Aurion Vault** (`vault/vault.html`). In both, every folder is shown in one of two page styles. The style is chosen **per folder** when the folder is created in the admin panel (the "Display style" drop-down), and is stored in the `display_style` column of `folders` (Main Library) and `vault_folders` (Aurion Vault).

| `display_style` value | Name | Content comes from |
|---|---|---|
| `default` | Default style | `content_public` (Main Library), `vault_content` (Aurion Vault). Private folders in the Main Library use `content_private`. |
| `collection` | New style, also called series style | `content_public_series` (Main Library), `content_series` (Aurion Vault) |

#### 1. Default style (`display_style = 'default'`)

- A two-column page.
- **Left column:** thumbnails for the folder (a fixed 350px-wide column).
- **Right column:** the item the visitor clicked, shown in the viewer (PDF, flipbook, video, image, audio, or an external page).
- A comment box appears under the viewer on pages that offer one.
- Used for most folders in the Main Library.

#### 2. New style, also called series style (`display_style = 'collection'`)

- A page that lines up **all the thumbnails in rows**, as a grid of thumbnail and title cards. On phones the cards become a single-column list with a small thumbnail beside each title.
- Clicking a card opens that item on the same page, with a **Back to thumbnails** button plus Share and Copy link buttons.
- Content comes from the series table of that section, not from `content_public` or `vault_content`.
- There is **no comment box** on the grid page.
- Mostly used in **Aurion Vault**, because it suits series content. At 16 November 2026, Aurion Vault had 14 `collection` folders and 2 `default` folders. The Main Library had 1 `collection` folder and 25 `default` folders.

#### How the code chooses the style

- Page display: the Main Library (`library.html`) and Aurion Vault (`vault/library-core.js`) read the folder's `displayStyle`. If it equals `collection`, the page shows the thumbnail grid; otherwise it shows the default sidebar and viewer layout.
- Saving content: `admin-core.js` checks the target folder's `display_style`. If it is `collection`, the new item is saved to `content_public_series` or `content_series`, by section; otherwise it is saved to the normal content table for that section.
- Each section reads its own series table, selected by `folder_id`.

### Fonts

All fonts are served from this repository, in `fonts/`. No Google Fonts are used.

| Files | Used by |
|---|---|
| `fonts.css` with the Cinzel, Raleway and Open Sans `.woff2` files | `index.html`, `login.html` and `library.html` (through `library-skin.css`) |
| `fonts/fontawesome.css` and `fonts/fa-solid-900.woff2` (Font Awesome Free 6.4.0, solid icons only) | `flipbook-viewer.html`, `presentation-viewer.html`, `interactive-pdf-viewer.html` |

An icon from another Font Awesome set (regular or brands) needs that set's font file added to `fonts/` first.

### Libraries

Served from this repository, in `js/vendor/`, each with its licence file.

| Library | Version | Used by |
|---|---|---|
| Supabase client | 2 | Library, Vault, admin, login and viewer pages |
| PDF.js | 3.11.174 | Libraries and viewers |
| jsPDF | 2.5.1 | Viewers |
| jQuery | 3.6.0 | Viewers |
| Turn.js | 3rd release | Flipbook, presentation and interactive PDF viewers |
| Hammer.js | 2.0.8 | Mobile viewers |
| Plyr | 3.7.8 | Aurion's Vault |

The Cloudflare Stream player script stays external (`embed.cloudflarestream.com`).

### Editing Content in the Admin

- Editing a Default item or a series item shows its stored thumbnail address in **or paste existing thumbnail URL**. Keep it, or paste another address to reuse an existing file without a new upload.
- The box clears after each save.
- Editing a Vault item from the Vault list fills the box too.
- After a save, a box at the top shows the stored file and thumbnail addresses, each with a copy button.
- If a file or thumbnail upload fails, nothing is saved.

### UI Design Guidelines
- **Landing pages**: Do NOT add containers in sidebars (unless specifically required)
- **Content viewing**: Hide sidebar when `view=pdf-only` or `view=flipbook-only`
- **Clean interface**: Minimal clutter, focus on content

## 2. Addresses

| Address | What |
|---|---|
| `https://3c-public-library.org` | The site (also `www.`) |
| `/library.html`, `/private-library.html`, `/vault/vault.html` | Main Library, private library, Aurion's Vault |
| `/admin.html`, `/login.html` | Admin panel and its sign-in |
| `https://api.3c-public-library.org` | Upload Worker |
| `https://files.3c-public-library.org` | Stored files |

## 3. External Services

| Service | Used for |
|---|---|
| Supabase, project "Aurion 3C Mascot" (`cgxjqsbrditbteqhdyus`, EU) | Database and admin sign-in |
| Cloudflare | Pages, Workers, R2, KV, Zero Trust, video player |
| GitHub | Code, sign-in provider |
| Telegram | Notice of new chats and reviews |

## 4. Supabase

Database only: folders, content details and addresses. No files.

| Table | Public can | Owner (`is_owner()`) can |
|---|---|---|
| `folders`, `vault_folders` | read | read and write |
| `content_public`, `content_public_series`, `content_series`, `vault_content` | read, except content in private folders | read and write |
| `content_private` | nothing | read and write |
| `folder_passwords`, `vault_folder_passwords` | nothing | read and write |
| `comments`, `vault_comments` | add and read (`comments` hides visitors' emails) | manage `comments` |
| `user_interactions` (one row per view) | nothing | read and write |

Functions:

- `is_owner()`: true only for the owner's sign-in.
- `open_private_folder(password, identifier, folder, vault)`: returns a private folder's items for a correct, active, unexpired password, otherwise nothing. Public on purpose.
- `create_folder_password(folder, password, identifier, expires, vault)`: owner only; stores a hash. Passwords are made in the admin panel (🔑 on a private folder, Library or Vault) and are not shown again. A Library password needs the visitor's name; the Vault asks for the password only.
- `increment_view_count(item)`: counts one view, once per browser tab, and adds a `user_interactions` row. The owner's visits are not counted. Anyone can call it, so counts are a guide, not proof.
- `update_last_page(item, page)`: furthest page reached in a Main Library PDF.

A visitor's opened folder stays in that browser tab only and is cleared on logout or when the tab closes.

Database changes are in `supabase/migrations/`, with rollbacks in `supabase/migrations/rollback/`. Before running a rollback that names `<owner email>`, put the owner's email in its place.

## 5. Workers

Two Workers belong to this repository. Both read the same Supabase project (`cgxjqsbrditbteqhdyus`) and both only accept admin actions from the owner's GitHub sign-in. Public visitors never sign in.

### Worker 1: `3c-library-api` (file uploads to R2)

| | |
|---|---|
| Code | `cloudflare-worker.js` (repo root) |
| Settings | `wrangler.toml` (repo root) |
| Address | `api.3c-public-library.org` (a Custom Domain on this Worker) |
| Storage | R2 bucket `3c-library-files`, public address `https://files.3c-public-library.org` |

**Access rules:**
- `GET /files/*` is open to everyone (the library reads files this way).
- `POST /api/upload`, `DELETE /api/delete`, `GET /api/list` and `GET /api/info/*` are owner only. The Worker sends the caller's Supabase sign-in to the database function `is_owner()`.
- Owner-only routes accept calls only from `https://3c-public-library.org` and `https://www.3c-public-library.org`.

**Settings it needs:**
- No secrets.
- Variables in `wrangler.toml`: `R2_PUBLIC_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (the anon key is public by design).
- R2 binding `R2_BUCKET` pointing at `3c-library-files`.

**How it is deployed:** by hand, with `wrangler deploy` from the local deploy folder `3c-deploy/3c-content-library`, which holds copies of `cloudflare-worker.js` and `wrangler.toml` (refresh both copies from the repository first). Pushing to GitHub does not deploy it.

**As checked on 28.12.2026:** `3c-library-api` was deployed by hand with the current code. The `OWNER_EMAIL` secret was then deleted. The extra Worker `3c-content-library`, which Cloudflare built from this repository on every push, was deleted the same day.

### Worker 2: `dropin-chat` (chat, reviews, Build Kit, share previews)

| | |
|---|---|
| Code | `worker/index.js` |
| Route | `3c-public-library.org/share/*` (the share-preview path; every other URL on the site bypasses this Worker) |
| Storage | KV namespaces `CHAT_KV`, `REVIEWS_KV`, `BUILDKIT_KV`, `SHARE_CACHE_KV`; optional R2 binding `THUMBNAILS_BUCKET` |
| Secrets | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| Schedule | Cron `0 14 * * *`: daily purge of deleted chats and rejected reviews after 7 days |

**Access rules:**
- Public chat, public reviews, public Build Kit links and share previews stay open.
- Every `/api/admin/*` route needs the owner's sign-in. The admin pages (`vault/chat/admin.html`, `vault/chat/reviews-admin.html` and `build-kit/admin.html`) sign in with GitHub through Supabase and send the login token. The Worker asks the Supabase function `is_owner()` whether that login is the owner's. There is no admin key any more.
- Admin routes accept calls only from `https://3c-public-library.org` and `https://www.3c-public-library.org`.

Observability is off (`[observability] enabled = false` in `vault/chat/wrangler.toml`; the root `wrangler.toml` has the same).

**How it is deployed:** by hand only, with `wrangler deploy` from the local deploy folder `3c-deploy/dropin-chat`. Pushing to GitHub does not deploy it, so a change to `worker/index.js` is live only after that command is run.

### Related Worker in another repository

The interactive PDF builder (repo `Anica-blip/interactive-PDF`) uses its own Worker, `interactive-pdf-api`, on `api.3c-public-library.org/pdf/*`. It writes to the same R2 bucket. It is documented in that repository, not here.

### Removed in November 2026

- The Worker `3c-library-upload` (a duplicate of `3c-library-api` with no address) was deleted from Cloudflare.
- `worker-api.js` (an old upload Worker with no sign-in check) and `.github/workflows/cloudflare-worker.yml` (an extra GitHub deploy for the Worker) were deleted from the repository.
- The `[env.production]` block was removed from `wrangler.toml`, so only `3c-library-api` is deployed from it.

## 6. Login

- GitHub sign-in through Supabase (the "Anica-blip Tools Auth" app), on `login.html`.
- Supabase `storageKey`: the default.
- Redirect URL: `https://3c-public-library.org/login.html`.
- Owner check: `auth-guard.js` calls `is_owner()`; any other account is signed out.
- Cloudflare Zero Trust sits in front of the admin side.

## 7. Deploy and Live Check

- Site: Cloudflare Pages project `3c-content-library`, deployed by Cloudflare's GitHub connection on every push to `main`.
- `3c-library-api`: deployed by hand (see Worker 1). A push does not update it.
- `dropin-chat`: by hand only (section 5).
- Live check: an unsigned `DELETE https://api.3c-public-library.org/api/delete` with a file name that does not exist must answer 401.

## 8. Tests

| Test | Expected |
|---|---|
| Unsigned delete or upload | 401 |
| Signed in as another account | 403 |
| Owner uploads and saves | success, addresses shown |
| Public pages read | work without sign-in |
| Disallowed origin on an owner route | blocked |
| Private folder, wrong password | refused |
| Private folder, right password | items shown |
| Chef's live save | add an item with a new thumbnail; edit a Default, a series and a Vault item; each address matches the R2 file |

## 9. Open Points

- Folder titles are publicly readable, including private folders.

## 10. Change Log

| Date | Change | By |
|---|---|---|
| 28.12.2026 | Folder slider: up/down arrows now work in Default folders and were added to series folders; slider buttons are symbols only | Champ |
| 28.12.2026 | Series Edit shows the thumbnail address. Fixed: a Default or Vault item edited straight after a series Edit failed to save | Champ |
| 28.12.2026 | Font Awesome moved from cdnjs to `fonts/` in the three desktop viewers | Champ |
| 28.12.2026 | Removed `.github/README.md` (it hid the main README) and an outdated sentence in `admin.html` | Champ |
| 28.12.2026 | Private folders: passwords stored only as a hash and checked in the database; public read of password tables and private content removed; the plain-text column dropped; the Vault password box connected; private library login fixed (the page was cut off and could not load) | Champ |
| 28.12.2026 | A failed upload saves nothing (no file is ever written into the database); stored addresses shown after save; Vault Edit fills the thumbnail box | Champ |
| 28.12.2026 | View counting finished (anonymous); viewer `?content=` links finished on desktop and mobile; Vault folder passwords in the admin; Privacy Policy updated | Champ |
| 28.12.2026 | Libraries self-hosted in `js/vendor/`; Privacy Policy updated | Champ |
| 28.12.2026 | Database write rules and the Worker code use `is_owner()`; observability set off. `3c-library-api` not yet redeployed | Champ |
| 28.12.2026 | Deployment notes corrected: neither Worker is deployed by a push, and the site is deployed by Cloudflare, not the GitHub Action | Champ |
| 28.12.2026 | Removed the failing GitHub Action `cloudflare-pages.yml`; Vault page watermark set to the standard wording | Champ |
| 28.12.2026 | `3c-library-api` deployed with `is_owner()`, `OWNER_EMAIL` secret deleted, extra Worker `3c-content-library` deleted | Chef |
| 28.12.2026 | Watermark wording made standard on the remaining pages; three unused lines removed from `wrangler.toml` | Champ |
| 28.12.2026 | Removed unused files (`docs-archive/`, `DOC/`, old core scripts, helper and scratch files, unused packages); SETUP.md put in the standard order | Champ |
