# creativecommerceai.com – static rebuild

Self-hosted, 1:1 copy of the Framer site. No build step needed to host: **deploy the `public/` folder**.

```
public/            ← the site (deploy this)
  index.html, about/, contact/, projects/…   pages (clean URLs)
  assets/          images + fonts (mirrored from Framer, incl. responsive variants)
  site.js          replaces the Framer runtime (entrance/scroll animations, hover, accordions,
                   counters, slideshow, mobile menu, contact form)
  wave-gradient.js the WebGL "Wave Gradient" shader above the Services list
  site.css         small style additions the runtime used to apply
  config.js        ← set `formEndpoint` here to make the contact form work
source/            original Framer HTML snapshots (input to the build)
tools/build.py     regenerates public/ pages from source/ (python3 tools/build.py)
```

Preview locally: `cd public && python3 -m http.server 8080` → http://localhost:8080

## Before going live
1. **Contact form** – Framer used to receive submissions. Put a form-service URL in `public/config.js`.
2. **Hosting** – any static host works (Cloudflare Pages, Netlify, GitHub Pages, Vercel: all have free tiers).
   Point the domain's DNS at the new host *after* confirming the preview, then cancel Framer.
3. `404.html` is served automatically by Netlify / Cloudflare Pages / GitHub Pages.
