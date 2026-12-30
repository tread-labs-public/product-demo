// Mounting lifted fragments (capture/lift.mjs output) into a page. capture/lift.mjs embeds liftMount.toString() into
// every fragment.html, so its fidelity check exercises the code the film runs.

/** How much of a part's text parts.json keeps, in characters. */
export const TEXT_LIMIT = 10_000;
/** Whether parts.json may hold only the start of this text. Version 0.1.0 kept 200 characters. */
export const isCut = (text) => text.length >= TEXT_LIMIT || text.length === 200;

/** The types of field whose value is words on the screen. Not a password, a hidden field or a date, which shows another way. */
export const TYPED = /^(text|search|email|url|tel|number|button|submit|reset|textarea)$/;

// Mounts a lift into host's open shadow root (film CSS and fragment CSS never meet): stylesheet
// first, then the XHTML markup; resolves when the CSS, the faces it uses and its images are ready.
// Returns the [data-lift-shell] element.
export async function liftMount(host, lift, cssHref) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = cssHref;
  const loaded = new Promise((ok, no) => { link.onload = ok; link.onerror = () => no(new Error('lift: ' + cssHref + ' failed')); });
  const doc = new DOMParser().parseFromString(lift.markup, 'application/xhtml+xml');
  // a frame keeps its box and loads nothing: the page's policy blocks its content, not the connection, and no policy
  // or route sees a <link rel="prerender">
  for (const n of doc.querySelectorAll('iframe, frame, object, embed, link')) for (const a of ['src', 'srcdoc', 'data', 'href']) n.removeAttribute(a);
  root.replaceChildren(link, document.importNode(doc.documentElement, true));
  await loaded;
  await Promise.all(lift.faces.map((f) => document.fonts.load(f)));
  await document.fonts.ready;
  // Inert sibling clones carry no src (lift.mjs); every real image must decode, and a failure names its src.
  await Promise.all([...root.querySelectorAll('img:not([data-lift-inert])')].map((i) => i.decode().catch(() => {
    throw new Error(`lift: image ${(i.currentSrc || i.src || '(no src)').slice(0, 160)} failed to decode`);
  })));
  for (const el of root.querySelectorAll('[data-lift-scroll]')) {
    const [x, y] = el.dataset.liftScroll.split(',').map(Number);
    el.scrollLeft = x;
    el.scrollTop = y;
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return root.querySelector('[data-lift-shell]');
}

const fontSheets = new Map();
// @font-face and @property inside a shadow root are ignored, so each lift's fonts.css goes in the document once.
function documentFonts(href) {
  if (!fontSheets.has(href)) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
    fontSheets.set(href, new Promise((ok, no) => { link.onload = ok; link.onerror = () => no(new Error(`lift: ${href} failed`)); }));
    document.head.append(link);
  }
  return fontSheets.get(href);
}

async function fetchOk(url, as) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`lift: ${url} ${res.status}`);
  return res[as]();
}

// Mounts the lift in folder `base` into host. mode 'lift' = the live fragment (inner parts addressable through
// host.shadowRoot); mode 'image' = the part's ref@2x.png (the fallback for a part that failed its fidelity check: exact
// app pixels, no inner parts).
export async function loadPart(host, base, mode = 'lift') {
  const meta = await fetchOk(`${base}/parts.json`, 'json');
  if (mode === 'image') {
    const image = new Image();
    image.src = `${base}/ref@2x.png`;
    Object.assign(image.style, { display: 'block', width: `${meta.clip.w}px`, height: `${meta.clip.h}px` });
    await image.decode();
    host.replaceChildren(image);
    return { meta, root: null, image };
  }
  const markup = await fetchOk(`${base}/markup.xhtml`, 'text');
  await documentFonts(`${base}/fonts.css`);
  await liftMount(host, { markup, faces: meta.faces }, `${base}/styles.css`);
  return { meta, root: host.shadowRoot, image: null };
}
