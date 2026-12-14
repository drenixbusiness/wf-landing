# Wildfire Express — 3D recruiting website (Next.js)

Next.js 16 (App Router) + TypeScript + three.js site for **Wildfire Express LLC** (USDOT 3498707 · MC 1154036).
The home page is a scroll-driven 3D story (night yard → dock → highway → dock), rendered offline at full quality and played
back as frames, so every device shows the same crisp image. Every other page uses the same design (tokens, type, cards,
forms, header and footer) over a still frame rendered from that scene. No page renders 3D in the visitor's browser.

```bash
npm install
npm run dev        # http://localhost:3010
npm run build && npm start
```

Deploy to Vercel (or any Node host). The `/api/lead` route needs a server runtime.

## Structure

```
app/
  fonts.ts              Barlow Condensed, Inter, Montserrat (next/font), shared by both layouts
  (landing)/            Home  /  — own root layout, so the frame player is never loaded on the other pages
    layout.tsx          metadata
    landing.css         the design: tokens, type, buttons, cards, forms, footer (also imported by (site))
    page.tsx            markup: hero, scroll story chapters, positions, drivers, FAQ, closing call to action (the form is on /apply)
  (site)/               every other page, same design
    layout.tsx          backdrop, header, footer, smooth scroll + reveals
    site.css            what only these pages need: page heroes, contact form, map, owner-operator calculator, legal text
    about/ services/ company-drivers/ owner-operators/ careers/ apply/ contact/ privacy/ terms/
  api/lead/route.ts     receives applications + contact messages
  sitemap.ts robots.ts
components/
  landing/LandingClient.tsx  starts the home page's frame player (or, on /?debug, the live 3D scene)
  site/SiteHeader.tsx   top bar with the page nav + accessible mobile menu (focus trap, Esc, scroll lock), on every page incl. home; styles in site/header.css
  site/SiteFooter.tsx   footer links (used on the home page too)
  site/SiteBackdrop.tsx per-page still frame (landscape + portrait) behind the inner pages
  site/SiteEffects.tsx  Lenis smooth scroll, anchor scrolling, scroll reveals (re-runs per route)
  site/OoCalculator.tsx owner-operator pay calculator (rate × miles, optional fuel: miles ÷ MPG × price)
  site/PageHero.tsx site/ClosingCta.tsx site/icons.tsx
  ApplyForm.tsx         3-step application (React state, ?role=owner|company|partner preselects)
  ContactForm.tsx       topic + message
  OfficeMap.tsx         MapLibre + CARTO office map (Contact), lazy-loaded when scrolled near
lib/
  landing/story.ts      home page frame player: streams the H.264 sequences, decodes them (WebCodecs), live rain on top
  landing/ui.ts         home page DOM side: scroll story chapters, counters, intro text, loader, Lenis
  landing/scene.ts      the 3D scene (night yard → dock A → highway → dock B); only for rendering frames and /?debug
scripts/render-frames.mjs  renders scene.ts offline into the frame sequences (headless Chrome, no installs)
  site.ts               company facts (phone, email, USDOT/MC, address) and nav
  leads.ts              phone/email validation, consent wording, client submit helper
public/assets/3d/       wildfire.glb, tractor.glb + tractor-lod.glb (Draco), night HDRI, PBR textures, Draco decoder, logos
public/assets/3d/seq/  the home page's frame sequences: land/ (1920×1080, 2560×1440, 3840×2160), port/ (1080×1920, 1440×2560)
public/assets/3d/frames/  inner-page backdrops (WebP, 1920×1080 + 1080×1920) and the OG image, rendered from the scene
legacy-static/          the earlier plain-HTML version, kept for reference only
```

Backdrops per page are mapped in `components/site/SiteBackdrop.tsx`. To render a new frame, open `/?debug` and call
`__wf.snap(p)` (p = 0…1 along the scroll story), then save the canvas.

**Home page frames.** `scripts/render-frames.mjs` opens `/?debug&full` in the installed Chrome (headless, on the GPU),
renders every frame at 2× (landscape) or 4× (portrait) supersampling, downscales it to each size and encodes it with the
browser's H.264 encoder: an intro of 225 frames (7.5 s at 30 fps) and a story of 600 frames along the scroll. The rain is
left out of the frames (it would not compress) and drawn live by `story.ts`. After a change to the scene, with
`npm run dev` running:

```bash
node scripts/render-frames.mjs --orient land --bpp 0.12
node scripts/render-frames.mjs --orient port --bpp 0.12
```

The player picks the orientation and the smallest size that covers the screen at its pixel ratio, and shows the first
frame as a still where WebCodecs is missing. `/?debug` still runs the scene live (`__wf.tier`, `__wf.gpuMs()`;
`/?debug&full` skips its quality tiers).

## Before launch

1. **Address** — `COMPANY.address` / `COMPANY.geo` in `lib/site.ts` (8113 W Mill St, Cleves, OH 45002, from the FMCSA MCS-150 record). Shown on Contact (map), footer, Privacy and Terms.
2. **Governing law** — `app/(site)/terms/page.tsx` §13 uses Ohio (from the 513 area code). Change if the LLC is elsewhere.
3. **Leads** — every application and contact message is posted to the Telegram group: set `TG_BOT_TOKEN` and `TG_GROUP_ID`
   (the bot must be a member of the group). Optionally also set `LEAD_WEBHOOK_URL` (Zapier/Make, ATS, CRM) to receive the JSON.
   **Map** — `NEXT_PUBLIC_CARTO_KEY` (CARTO basemap, recoloured in `components/OfficeMap.tsx`).
   Each lead includes a `consent` object: SMS opt-in yes/no, the exact wording (server-side copy), timestamp, page,
   IP and user agent — store it as proof of opt-in.
4. **Site URL** — set `NEXT_PUBLIC_SITE_URL` (canonical: `https://wildfire-express.com`) for canonical URLs, robots and the sitemap. `wildfireexpress.com` / `www.wildfireexpress.com` 301-redirect to it from `next.config.ts` once those hosts point at this deployment.
5. **Copy** — pay ranges, statistics, benefits, requirements and the two driver quotes are placeholders. Replace them
   with real, verifiable figures and real testimonials (with permission).
6. **Legal review** — have an attorney review the Privacy Policy and Terms before publishing.

## RingCentral / A2P 10DLC

| Requirement | Where |
| --- | --- |
| Opt-in checkbox never pre-checked, optional, separate from Terms/Privacy. Only on `/apply` (the contact form never opts in) | `components/ApplyForm.tsx`, recorded in `app/api/lead/route.ts` |
| Disclosure: brand, message types, frequency, msg & data rates, HELP/STOP, links, "not a condition…" | same |
| Privacy: mobile info / opt-in data not shared with third parties or affiliates for marketing | `/privacy` callout, §5, §6 |
| SMS Terms: program, opt-in, frequency, rates, STOP/HELP, carrier disclaimer, samples, contact | `/terms#sms` |

Campaign registration: brand **Wildfire Express LLC**; opt-in URL `https://<domain>/apply`; privacy
`https://<domain>/privacy`; terms `https://<domain>/terms#sms`; sample messages from Terms §4.9.
If you change the consent wording, update both `components/ApplyForm.tsx` and `SMS_CONSENT` in `lib/leads.ts`.

## Assets

- 3D model "Volvo VNL 2025" by gelber (sketchfab.com/liebherr996litronic), CC BY 4.0, modified — credited in Terms §7.
