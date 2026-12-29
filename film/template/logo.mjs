// The brand's logo as an image contained in w x h, whatever its shape; an <img> never runs or inlines an SVG's own
// markup. With no logo, the brand's name in type, at most `wide` across. The caller places the node.
export async function logo(parent, { name, logo: src }, { w, h, wide = w, size = 150, color = '#FFF4EA' }) {
  const n = document.createElement(src ? 'img' : 'div');
  n.style.position = 'absolute';
  parent.append(n);
  if (src) {
    n.src = new URL(src, new URL('/project/', location.href)).href;
    await n.decode().catch(() => { throw new Error(`BRAND_LOGO: "${src}" is not an image Chrome can draw`); });
    Object.assign(n.style, { width: `${w}px`, height: `${h}px`, objectFit: 'contain' });
  } else {
    n.textContent = name;
    Object.assign(n.style, { font: `600 ${size}px/1.12 "Film Inter"`, letterSpacing: '-0.035em', whiteSpace: 'pre', color });
    n.style.fontSize = `${size * Math.min(1, wide / n.offsetWidth)}px`;
  }
  return n;
}
