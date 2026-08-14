# IZKO — industrial boiler manufacturer

**A 31-page catalogue site for a Russian factory that builds block-modular boiler houses. My biggest project, and the one I'm proudest of.**

*[Читать на русском →](README.ru.md)*

🔗 **Live:** [test.izko18.ru](https://test.izko18.ru) — going live as the company's main site.

---

## What this is

IZKO manufactures boiler houses, water treatment plants and steel structures in
Izhevsk. Their old site was a brochure. This is a catalogue: every product line,
every model, with the specifications an engineer actually needs before they pick
up the phone.

It's built entirely from hand-written HTML, CSS and vanilla JavaScript. No React,
no build step, no framework. That was a deliberate choice — the client needs a
site that still works in five years without anyone running `npm install`, and
static files on nginx are about as durable as the web gets.

Every page is bespoke to this client. Nothing here started as a template.

## The part I'd show you first

**Every boiler model has an interactive technical drawing, and I wrote the
renderer from scratch.**

`catalog/js/blueprint.js` is a 1,676-line 3D→SVG engine with no dependencies. It
holds each product as geometry, projects it, and draws it. You can rotate the
drawing by dragging. It rotates by itself for about six seconds when you arrive,
then stops and leaves you alone.

Media flows are animated along their real routes — fuel into the firebox, flue
gas up the stack, return water back to the boiler — colour-coded by medium, with
each model captioned in its own terms. Under a steel structure the animated path
isn't fuel, it's load.

And the drawing is wired to the spec table. Hover a specification row and the
matching part of the drawing lights up, because the row carries a `data-part`
that the renderer knows about. Sixteen models are drawn this way, and each is
genuinely different geometry — the three «Буран» boiler houses aren't one box
with a swapped label. «К» is a 9-metre block with manual loading and an ash pan;
«КА» is 12 metres with a hopper, screw feed and ash removal; «Г» is two boilers
in cascade with two stacks and a gas inlet.

## What else is in it

**A filterable catalogue** across two product families — 10 boiler-house and
boiler models with full specs, plus six IZKO product categories on a single
scroll-spy page. Filter state lives in the URL, so a filtered view is a link you
can send to a colleague.

**Screen-by-screen scrolling.** One wheel notch moves exactly one viewport
height, every time. Measured across 11 pages × 3 window heights: **0% deviation**
in step size. Two earlier versions were thrown out on measurements — stepping by
block height gave no rhythm because the blocks differ, and stretching blocks to
fill the screen added 2,300–3,500px of dead space per page.

**A lead form that actually reaches someone.** Before this, 84 «order» buttons
across the site were `mailto:` links, which for most visitors do nothing at all.
Now they open a form that carries context — the category is pre-selected from the
breadcrumb, the message is pre-written — and the submission lands in a database
and an inbox. If it fails, you see it fail, with a tappable phone number and a
copyable address, instead of a silent dead end.

**Performance treated as a feature.** The landing page went from 4.4 MB to about
1.45 MB and from 47 requests to 23. Fonts are self-hosted and subset. Images
ship as AVIF with JPEG fallbacks. Font Awesome was replaced with an inline Lucide
sprite (−253 KB). Worst cumulative layout shift across 15 pages × 11 widths is
**0.0083**. Contrast meets WCAG AA throughout.

**Real Russian content.** Every specification, every product description, every
FAQ answer was checked against what the factory actually builds, with the client
confirming the facts that mattered.

---

## Things this project taught me

I keep a running list of everything that surprised me. Four that changed how I
work:

**A media query below the base rule loses to it.** `index.html` is one long file
with its CSS inline, and the media queries sat *above* the base rules. Equal
specificity, so the later rule wins — which silently killed the mobile hamburger
menu across the whole site. The lesson wasn't about specificity. It was that I'd
tested by asserting the desktop nav was hidden, and *that assertion passed*. Test
that the thing you expect to appear actually appears.

**Measuring locally lied to me about deferred scripts.** From disk, the script
finished before first paint, so no layout shift happened and my check honestly
reported 0.000. On the live site, network latency pushes the script past first
paint and everything jumps. You have to measure with a forced delay, or the
entire class of bug is invisible.

**My layout-shift observer never ran at all.** I was passing an arrow function to
something that takes source text, so the body was evaluated and thrown away. Every
page measured a perfect 0.0000. I only caught it by deliberately breaking a page
and finding it *still* scored zero. If a broken thing passes your test, you aren't
measuring.

**Two fail2ban jails hadn't banned a single address in three months.** They
inherited a `backend = systemd` setting from a shared default and were reading the
journal instead of the log file I'd pointed them at. The path was silently
ignored. Meanwhile the SSH jail was banning thousands, which made the whole setup
look healthy.

---

## Working on it

```bash
git clone <this repo>
cd test.izko18.ru
python -m http.server 8000      # http://localhost:8000
```

No build step. Edit the HTML and refresh.

```
test.izko18.ru/
├── index.html          the landing page
├── catalog/            the catalogue
│   ├── izko/             IZKO product line — one page, six sections
│   ├── kotelnye/         boiler houses — «Буран» К / КА / Г
│   ├── kotly/            seven boiler models
│   ├── js/blueprint.js   the 3D→SVG drawing engine
│   ├── js/catalog.js     filtering, URL state, lightbox
│   └── data/             product specifications as JSON
├── products/           category pages
├── js/                 scroll stepping, FAQ accordion
├── img/                photography and renders (AVIF + JPEG)
├── video/              factory footage for the hero
└── fonts/              self-hosted, subset
```

Every visual change is checked at 1440×900, 768×1024 and 375×812 before it counts
as done.

Deployment is a push: merge to `main`, and a GitHub Actions workflow syncs the
static files to the nginx host in about twenty seconds. Rolling back is
`git revert`.

## Credits

Built for ООО «ИЗКО», Izhevsk. Design, build and infrastructure by me, with
[Claude Code](https://claude.com/claude-code) as a pair-programming partner
throughout — I directed the work, made the calls, and verified every measurement
quoted above.
