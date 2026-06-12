# z1han — Liquid Slider

**Live: [bravohenry.github.io/genie-liquid-slider](https://bravohenry.github.io/genie-liquid-slider/)**

A liquid-lens slider under the **z1han** brand — the full-screen "liquid glass" refraction effect where cards melt, stretch, and disperse into rainbow fringes as they pass through the viewport edges.

![Preview](preview.png)

> The rendering technique is a 1:1 replica of **[Genie](https://liquid-g-slider.netlify.app/)**'s landing page, recovered via its published source map. Images and fonts belong to their original creators — this repo exists for studying the technique.

## Run

```bash
python3 -m http.server
# open http://localhost:8000
```

No build step. Three.js r126 and GSAP load via CDN import map.

## How the edge effect works

The distortion is **not** applied to individual cards. The entire frame passes through a virtual "liquid lens" in a two-pass Three.js pipeline:

```
hidden DOM <img> (layout only)
  → scene A: one plane per card, capsule SDF mask + cover-fit
  → offscreen WebGLRenderTarget
  → scene B: fullscreen quad with the liquid-lens shader → screen
```

The lens shader (`js/shaders.js`, `frag`) does four things:

1. **Liquid stretch — displacement ∝ 1/distance to edge.** A rounded-box SDF spans `0.525 × screen width` (slightly wider than the viewport, so its edges sit exactly at the screen sides). The core line:

   ```glsl
   vec2 q = mix(vec2(0.), normalize(y)/x, length(y));  // x = normalized SDF distance
   ```

   As distance → 0 near the sides, displacement explodes → cards smear into liquid. At screen center the distance is large → zero displacement. That's why only the sides warp — pure geometry, no special cases.

2. **Chromatic dispersion.** R/G/B are sampled at three different refraction radii (`.008 / .01 / .02`, blended by `dp = 0.25`) → rainbow fringes along the edges.

3. **Melt blur.** The refraction is accumulated from 11 weighted directional taps (center `.20`, cross `.10×4`, diagonals `.08×4`, oblique `.04×2`) — a Poisson-style blur in refraction space.

4. **Vignette + compositing.** `col/(-x*35.)*colSt` darkens the rim; `smoothstep(0., .003, -x)` confines everything inside the lens; the result is mixed over the untouched frame.

Key extracted parameters (unmodified): `rf = 1.971` (refraction), `dp = 0.25` (dispersion), `colSt = 0.35`, corner radius `60px`.

Scrolling: wheel/touch drives a target value, smoothed by exponential damping (`k = 0.09`), snapping to the nearest card after a 150ms debounce. Infinite looping repositions each card via a per-card counter (`Media.loop`).

## Structure

```
index.html      DOM mirror of the original page
style.css       original styles (local fonts)
js/App.js       entry — dual-scene pipeline, scroll, snap, events
js/Media.js     per-card plane synced to DOM rect, infinite loop
js/TextRender.js DOM text → canvas texture → blurred quad
js/shaders.js   all GLSL: liquid lens / capsule mask / text blur
img/ fonts/     assets from the original site
```

## Credits

- Original site: [liquid-g-slider.netlify.app](https://liquid-g-slider.netlify.app/) (Genie app landing page)
- Source recovered 1:1 via the site's published source map; rebuilt as a standalone project with Three.js r126 + GSAP
