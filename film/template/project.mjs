// A project's own files, as a film page reads them from render.mjs.
import { validateBrand, withDefaults } from './brand.mjs';

export async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`FILE_MISSING: ${url} ${res.status}`);
  return res.json();
}

/** film.json as it is, and brand.json checked, with its defaults. */
export async function loadProject() {
  const [film, given] = await Promise.all([json('/project/film.json'), json('/project/brand.json')]), [wrong] = validateBrand(given);
  if (wrong) throw new Error(`${wrong.code}: ${wrong.detail}`);
  return { film, brand: withDefaults(given) };
}
