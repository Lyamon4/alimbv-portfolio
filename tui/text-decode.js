const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function decodeText(root, duration = 380) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!/[A-Za-z0-9]/.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
      if (node.parentElement.closest('.lemon-art, .qwen-art, input, textarea, script, style, template, [hidden], .response')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const records = [];
  let node;
  while ((node = walker.nextNode())) {
    const original = node.nodeValue;
    const characters = Array.from(original);
    records.push({
      node,
      original,
      characters,
      reveal: characters.map((character, index) => /[A-Za-z0-9]/.test(character)
        ? 0.12 + index / characters.length * 0.65 + Math.random() * 0.15
        : -1),
    });
  }
  let frame = 0;
  let stopped = false;
  let lastDraw = 0;
  const started = performance.now();
  root.setAttribute('data-decoding', '');

  function restore() {
    stopped = true;
    cancelAnimationFrame(frame);
    records.forEach(record => { record.node.nodeValue = record.original; });
    root.removeAttribute('data-decoding');
  }

  function tick(now) {
    if (stopped) return;
    const progress = Math.min(1, (now - started) / duration);
    if (progress === 1) { restore(); return; }
    if (now - lastDraw >= 30) {
      records.forEach(record => {
        record.node.nodeValue = record.characters.map((character, index) =>
          progress >= record.reveal[index] ? character : GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        ).join('');
      });
      lastDraw = now;
    }
    frame = requestAnimationFrame(tick);
  }

  tick(started + 1);
  return restore;
}
