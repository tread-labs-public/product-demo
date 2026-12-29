// The film styles. Each has film/<name>.html (its page) and film/template/<name>/ with spec.mjs validate(film, index?)
// -> [{ code, shot, detail }] and lint.mjs lint({ ...film, brand }, index) -> { errors, warnings }.
// sub: the most samples a frame is averaged from. shutter: the share of a frame it is open.
export const STYLES = {
  launch: { sub: 8, shutter: 0.5 },
  'pro-max': { sub: 4, shutter: 0.22 },
  signal: { sub: 4, shutter: 0.28 },
  'pixel-ember': { sub: 1, shutter: 0.5 },
};
export const DEFAULT_STYLE = 'launch';
export const isStyle = (name) => typeof name === 'string' && Object.hasOwn(STYLES, name);

/** The rules of a style: { validate, lint }. */
export async function rulesOf(name) {
  const [{ validate }, { lint }] = await Promise.all([import(`./${name}/spec.mjs`), import(`./${name}/lint.mjs`)]);
  return { validate, lint };
}
