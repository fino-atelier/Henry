// 특보 지도에서 가리킨 구역의 이름과 특보를 작은 상자로 보여준다.
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.querySelector('.warning-map-canvas');
  if (!canvas) return;
  const tip = canvas.querySelector('.warning-map-tip');

  function show(zone, x, y) {
    const name = document.createElement('strong');
    name.textContent = zone.dataset.name;
    const lines = zone.dataset.lines.split('|').map((text) => {
      const line = document.createElement('div');
      line.textContent = text;
      return line;
    });
    tip.replaceChildren(name, ...lines);
    tip.hidden = false;
    // 상자가 지도 밖으로 나가지 않게 한다.
    const left = Math.min(x + 14, canvas.clientWidth - tip.offsetWidth);
    const above = y + 14 + tip.offsetHeight > canvas.clientHeight;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${above ? y - tip.offsetHeight - 14 : y + 14}px`;
  }

  canvas.addEventListener('pointermove', (event) => {
    const zone = event.target.closest('path[data-name]');
    const box = canvas.getBoundingClientRect();
    if (zone) show(zone, event.clientX - box.left, event.clientY - box.top);
    else tip.hidden = true;
  });
  canvas.addEventListener('pointerleave', () => (tip.hidden = true));

  // 키보드로 옮겨 갈 때도 같은 내용을 보여준다.
  canvas.addEventListener('focusin', (event) => {
    const zone = event.target.querySelector('path[data-name]');
    if (!zone || !event.target.matches(':focus-visible')) return;
    const box = canvas.getBoundingClientRect();
    const place = zone.getBoundingClientRect();
    show(zone, place.right - box.left, place.bottom - box.top);
  });
  canvas.addEventListener('focusout', () => (tip.hidden = true));
});
