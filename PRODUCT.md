# Product
<!-- impeccable:product-schema 1 -->
## Platform
web
## Stack
Astro 5 + TypeScript with the Astro ClientRouter (view transitions). 3D: three.js (one lazy-loaded WebGL stage, rendered on demand) and troika-three-text (SDF type in 3D). DOM motion: GSAP with ScrollTrigger and SplitText. Pointer values: a small spring/tween/noise core (`src/lib/motion-core.ts`). Lenis smooths the wheel and runs the flight's programmatic glides; touch keeps native scroll. Code snippets are highlighted at build time with Shiki. Images go through Astro's image pipeline (WebP textures and responsive images). Static output, deployed to GitHub Pages at https://zkil27.github.io (repo zkil27/zkil27.github.io; `.github/workflows/deploy.yml` builds and publishes every push to `main`). Case studies are MDX content collections; each project declares its disciplines and its primary `world` (design or code).
## Users
Primary: international freelance clients (AU / EU / US-ET overlap) evaluating John Ezekiel Escueta for fixed-scope builds and retainers. They arrive from a resume, LinkedIn, GitHub, or a direct link, and need to know within seconds what he builds, see proof that it shipped, and reach him. Secondary (unconfirmed weight): studios and peers who will judge craft.
## Product Purpose
A portfolio for John's design and code work, presented as a camera flight through two worlds: light Design above a horizon, dark Code below it. Success: a client understands his range (design systems, product UI, full-stack, AI/automation), opens at least one case study, and starts a conversation.
## Positioning
A design engineer whose systems keep track of things: parcels (Kyna Ops, 400–2,000/day), emails (WhaleMail open/click/bounce), money (Budget AI), incidents (CrowMunity), orders and couriers (Amihan). He designs the interface and builds the system behind it, end to end.
## Operating Context
Visitors are usually on desktop between other tabs, or on a phone after tapping a link. Contact and availability have to be reachable at all times. John works remote from Cavite, Philippines (UTC+8) and is available 20–25 hrs/week.
## Capabilities and Constraints
- The home intro is short: at most 1.8 seconds, skippable on any input, played once per session.
- `prefers-reduced-motion` is a hard constraint: every effect has an instant or plain-fade path. There are no flicker effects.
- The 3D flight is an enhancement: without WebGL, or with reduced motion, every page is a normal stacked page with the same content and links. Phones keep native touch scrolling.
- Some design work (the BayanHealth design system) may be under NDA. Show only what John clears.
- Undecided: a custom domain (add `public/CNAME` and change `site` in `astro.config.mjs`), and the selection of Figma work.
## Brand Commitments
- Name: John Ezekiel Escueta. Handles: github.com/zkil27, linkedin.com/in/ezekek. The hero name reads "ESCUETA" only.
- Direction chosen by the user: **Two Worlds** (2026-11-30). This is a clean motion-graphic site with a lot of motion. Scrolling flies a camera through one 3D scene: past the name, into the light Design world, down through the horizon into the dark Code world, and out to contact. Project screens hang as thin, bending panels. Design and Code are also separate shareable pages (`/design`, `/code`). DESIGN.md holds the visual references, the type and colour rules, and the list of rejected directions that must never come back.
- The only accent is electric lavender #B79CFF.
## Evidence on Hand
- Resumes: `resumes/01-master-resume-fullstack-ai.html` plus variants and `resumes/pdf/`.
- Projects with public repos: Budget AI (github.com/zkil27/Web-Ai-Tracker), Amihan (github.com/zkil27/amihan), CrowMunity (github.com/zkil27/crowmmunity).
- Client and role work: Kyna Ops (Kyna Clothing Shop), WhaleMail (AWS Cloud Club – PCU Cavite), BayanHealth Design System (BayanHealth Telesystems internship).
- Photos come from John: his portrait and the project screenshots (`cover`, optional tall `full`, gallery `01`…), into `src/assets/media/`. Since 2026-12-01 the covers (and some gallery shots) are the 1600×1200 showcase plates from the old site (`C:\dev\portfolilolo\src\assets\projects`), widened to 16:10 by extending their edge backgrounds. The portrait is the studio shot from the older React portfolio. Gallery slots without a file still show a labelled placeholder. Hook & Box (SIA capstone, public repo github.com/zkil27/SIA-Book-and-Hook, now PHP + MySQL) and ParkSense (IoT final project, app interface design in a team of three) were added later.
- Code snippets: verbatim excerpts from the local clones (`src/data/snippets/<slug>.json`). Kyna Ops' come from its repo at `C:\systemActual`.
- Props (tape, clip, pencil, sticky notes, index card, phone, stamp, coffee ring) are AI-generated with Figma AI on chroma green and keyed by `scripts/objects.mjs`; prompts are embedded in `*.webp.json` sidecars. The six project objects in `public/objects/` were made the same way.
- Absent and must not be fabricated: testimonials, client logos, awards, screenshots, and metrics beyond those on the resume.
## Product Principles
1. Proof before polish: every slot shows real work or a clearly labelled placeholder.
2. Contact is never more than one click away (the header pill, the contact chapter or footer, the CV tab).
3. Motion is a flight: weighty, eased, always reversible by scrolling back. It never hides content, and every 3D object has a DOM twin.
4. Design and code count as one practice: two worlds of one scene, joined at the horizon. Visitors can enter either world directly.
## Accessibility & Inclusion
WCAG 2.2 AA. Full reduced-motion path. Keyboard focus is a 2px lavender ring. ←/→ and PageUp/PageDown move between stops, and focusing a card's link flies the camera to it. Text on lavender is always dark (8.07:1). `--fg-2` clears 4.5:1 in both worlds (5.81:1 and 6.74:1). The canvas is aria-hidden; all content is DOM in reading order.
