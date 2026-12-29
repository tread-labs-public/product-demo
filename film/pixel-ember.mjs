// A film that fails to build publishes { error }, so render.mjs fails at once with the reason.
try {
  const { boot } = await import('./template/pixel-ember/compose.mjs');
  window.__film = await boot(document.getElementById('stage'));
} catch (e) {
  window.__film = { error: e.message };
}
