# Design System

## Visual References & Priority

Three visual references inform the product interface:

1. **Lens.app (Primary Layout & Social Feed Structure):** Three-column desktop shell (persistent left navigation sidebar, centered `580–720px` content column, contextual right sidebar), clear navigation groups, profile preview slot, prominent `Create Post` trigger, generous negative space, and subtle dividers instead of heavy nested card stacks.
2. **Uniswap (Colors & Financial Interfaces):** Matte dark charcoal surfaces (`#0D0D0F`–`#1B1B20`), `1px` subtle hairline borders, bright magenta/pink reserved strictly for primary actions and active accents, clean rounded financial cards, tabular numeral balance displays, and clean network/wallet modal hierarchy.
3. **Applio (Motion Principles):** Crisp typography pairing, subtle tactile button press scale, smooth non-bouncy transitions (`[0.22, 1, 0.36, 1]`), and gliding active nav indicators.

**Conflict resolution:** Lens.app governs layout, feed structure and page headings, Uniswap governs dark surfaces/pink accents/financial panels, and Applio governs motion.

### Lens-Derived Style (applied in Phase 0.1)

Implemented in ORBYT's own identity (pink accents, original orbit logo), not copied:

- **Left sidebar** shares the page background (no divider): brand + round collapse chevron, greeting-style profile block (avatar ring + two-line text + chevron), nav groups separated by whitespace only (no group labels), active item = edge-anchored 3px pink bar + fading `primary-muted` gradient + small dot + pink label, large `Create a Post` button pinned at the bottom with a soft pink shadow.
- **Page heading** (`AppHeader`): bold Outfit title (26–28px) with a quiet subtitle; no floating card. Sticky with a soft background blur. Network + wallet controls as compact pills on the right.
- **Right column** (`ContextSidebar`): full-height, slightly lighter `--sidebar` surface; sections use bold headings without card wrappers (`ContextSection`), rounded chips (`ContextChip`) for lists, and one event-style card (badge pill top-right, subtle corner glow) for the network.
- **Tabs (pill variant)**: rounded-full `surface` chips; selected = `primary-muted` + `primary-soft` text.

## Color Tokens (`src/styles/tokens.css`)

Dark mode is the active default (`data-theme="dark"` on `<html>`). Light-theme token hooks are structurally prepared but deferred.

| Semantic Token | Value | Purpose |
| --- | --- | --- |
| `--background` | `#0D0D0F` | Main application canvas |
| `--sidebar` | `#131316` | Right context column, composer, empty states and elevated modal background |
| `--surface` | `#1B1B20` | Primary elevated panels and inputs |
| `--surface-hover` | `#25252B` | Interactive hover surfaces |
| `--border` | `#303037` | Standard interactive component borders |
| `--border-subtle` | `#222228` | Hairline container and divider lines |
| `--primary` | `#FF37C7` | Primary buttons and focused highlights |
| `--primary-hover` | `#F029B9` | Hover state on primary buttons |
| `--primary-muted` | `#32152C` | Tinted surface for active nav & soft badges |
| `--primary-foreground` | `#0D0D0F` | High-contrast dark ink on `#FF37C7` buttons (WCAG AA compliant) |
| `--primary-soft-foreground` | `#FF7BE0` | Accessible bright magenta text on dark/muted surfaces |
| `--foreground` | `#F7F7FA` | Primary text |
| `--foreground-secondary` | `#A1A1AA` | Supporting descriptions and labels |
| `--muted` | `#71717A` | Tertiary captions and footnotes |
| `--success` | `#34D399` | Confirmed transactions and positive indicators |
| `--destructive` | `#F87171` | Errors and failed states |
| `--warning` | `#FBBF24` | Testnet network badges and warnings |

## Typography (`src/app/fonts.ts`)

- **Primary Display & UI Font (`--font-display`):** `Outfit` (weights `400`, `500`, `600`, `700`) for brand wordmark, headings, nav labels, buttons, and prominent financial numerals (`tabular-nums`).
- **Secondary Body Font (`--font-sans`):** `Nunito` (weights `400`, `500`, `600`, `700`) for post text, descriptions, metadata, form labels, and transaction details.
- **Asset source:** User-provided Outfit and Nunito WOFF2 files live in `src/app/fonts/outfit/` and `src/app/fonts/nunito/`, loaded via `next/font/local` in `src/app/fonts.ts` (CSS variables `--font-outfit`, `--font-nunito`).

## Spacing & Border Radii

- Spacing follows a `4px`/`8px` grid (`gap-2`, `gap-3`, `gap-4`, `gap-6`, `p-4`, `p-5`, `p-6`).
- Radii tokens:
  - `--radius-control`: `8px` (badges, small icon buttons, tight list wells)
  - `--radius-button`: `10px` (standard buttons, nav items, inputs)
  - `--radius-card`: `14px` (surface panels, empty states)
  - `--radius-panel`: `18px` (right-column cards, composer, empty states, dialogs)
  - `--radius-pill`: `9999px` (network chips, avatars, pill buttons)

## Motion Guidelines (`src/lib/motion.ts`)

- Global `<MotionConfig reducedMotion="user">` wraps the root layout (`src/components/providers/MotionProvider.tsx`), reinforced by `@media (prefers-reduced-motion: reduce)` CSS overrides in `src/app/globals.css`.
- Durations: micro `150ms`, standard `220ms`, panel `260ms`, initial entrance `360ms`.
- Active navigation pill (`layoutId="sidebar-active-indicator"` and `layoutId="mobile-nav-dot"`) uses a taut, non-bouncy spring (`TACTILE_SPRING`).
- Avoid continuous background animations, heavy scroll animations, or layout-shifting transitions.

## Responsive Breakpoints

- **Desktop (`xl+`, `>=1280px`):** Full 3-column shell (`248px` collapsible left rail + centered feed `max-w-[660px]` + `304px` right `ContextSidebar`). `/wallet` switches to `layoutMode="workspace"` (`max-w-[980px]`).
- **Desktop Compact (`lg`, `1024px–1279px`):** Left sidebar (`248px`, collapsible to `76px`) + centered content; right sidebar hidden to preserve reading width.
- **Tablet (`md`, `768px–1023px`):** Left sidebar automatically collapses to a `76px` icon rail with accessible tooltips; single comfortable content column.
- **Mobile (`<768px`):** Left sidebar hidden; sticky `AppHeader` with a brand + network row above the page title + fixed `MobileNavigation` bottom bar (`Home`, `Bounties`, `Create Post`, `Wallet`, `Profile`) with `48px+` touch targets.

## Wallet UI (Phase 1)

- Connect modal: dark `sidebar` dialog, ORBYT mark, rounded `surface` wallet rows (real EIP-6963 icons), dashed rows + pink "Install" for missing wallets, pink ring + spinner on the pending row, inline destructive error.
- Status colors: success dot = connected to Fuji, muted dot = target network only (disconnected), warning = wrong network.
- Connected chip: deterministic `WalletAvatar` (address-derived gradient + orbit; no randomness) + short address (+ balance on xl).
- Animations: `.orbyt-pop` (dropdowns) and `.orbyt-dialog` / `.orbyt-overlay` CSS keyframes in `globals.css`; reduced-motion rule shortens them.

## Token UI (Phase 2)

- `AssetIcon`: ORBT = `primary` pink coin with the dark (`background`) ORBYT orbit mark; AVAX = neutral `destructive` red coin with an "A" monogram (no third-party logo artwork). Use at 18 to 40px.
- Balances for different assets are always shown separately (never summed, no fiat). Unavailable token = "Not available yet" in muted text, never "0".
- Send modal: form, then review (amount hero, details list, max-fee row), then status (spinner / success / error icon, tx hash pill linking to the explorer).

## Identity UI (Phase 3)

- **Onboarding modal:** 3-dot step indicator (active dot stretches pink), large `WalletAvatar` with a `primary-muted` ring, @-prefixed Outfit username input with a live status line (success = green check, error = red), a review card, and a warning-tinted "usernames can't be changed" note. Steps slide horizontally (220 ms; reduced-motion respected).
- **Profile header:** deterministic `ProfileCover` (address-tinted radial gradients + faint orbit ellipses on `surface`; clearly generated), avatar overlapping the cover by 40px, `@username` in Outfit bold 24–28px, mono short address with copy, "Joined" date, pink "Registered on Avalanche Fuji" pill, and a "Your profile" tag on your own profile. No counts or stats until real data exists.
- **Identity display:** `@username` when registered, otherwise the short address. Never an invented name.

## Profile Editing UI (Phase 4)

- **Edit Profile dialog** (560px): cover area with Change/Remove pills over the image, avatar overlapping the cover with its own pills, Outfit labels with tabular character counters, a locked username row ("Can't be changed yet"), and a muted public-data notice above Cancel / Save.
- **Cropper:** a frame at the target aspect ratio (1:1 with a circular mask for avatars, 3:1 for covers), drag or arrow keys to move, a pink-accented zoom slider, then Cancel / Apply. Touch-friendly (`touch-none`).
- **Publishing status:** one centered status view (spinner, success or error icon, the current step's text, an upload progress bar, a tx-hash pill), with Back to editing / Try again.
- **Profile header:** display name (Outfit bold) over the @handle (Outfit medium, secondary), plain-text bio (`whitespace-pre-line`), website as a pink link with a globe icon (`rel="noopener noreferrer nofollow ugc"`), and a discreet surface pill for metadata problems with a retry. Custom images fade in over the deterministic fallbacks.

## Posts UI (Phase 5)

- **Composer:**
  - Layout: 600px modal on desktop, full-screen on phones (`max-sm:` overrides on `DialogContent`). Header with the user's avatar, display name and @username.
  - Text area: borderless, auto-growing 17px textarea with the "What's happening in your orbit?" placeholder.
  - Footer: sticky, with a pink image button (with an `n/4` count), a tabular character counter (warning colour near the limit, destructive over it) and a pill **Publish** button.
- **Attachment previews:** same 1/2/3/4 layouts as published posts, with translucent pill controls on each tile (ALT, remove, replace, left/right).
- **Publishing view:** a vertical stage list (done check success, active spinner pink, failed X destructive), one status sentence, a pink progress bar for real upload progress, and a tx-hash pill.
- **Post card:**
  - No heavy card: posts sit in one `bg-sidebar` panel separated by `divide-border-subtle`, with a hover tint.
  - Author row: 42px avatar, Outfit display name, a small pink `BadgeCheck` for on-chain registration, then `@handle · 5m`.
  - Text: 15px (17px on the post page), line breaks preserved.
  - Images: 18px radius, 2px gaps, natural ratio for a single image (clamped 3:4 to 2:1), 16:10 grids for 2-4 images.
  - Actions: quiet text buttons (Share, Copy link, On-chain); there are no placeholder engagement buttons.
- **Full-screen viewer:** black overlay, contained image, round translucent controls, alt text caption.
- **Toast:** a bottom-centre pill "Post published · View post · Explorer", auto-dismissed after 8 s.
- **Body text** stays in the existing Nunito body font (the design system's body face), with Outfit for headings and controls.
