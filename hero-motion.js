(() => {
  const selector = '.hs-hero-sculpture';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!CSS.supports('transform-style', 'preserve-3d') || !CSS.supports('width', '1cqw')) return;

  let mounted;

  function mount(art) {
    const scene = document.createElement('div');
    scene.className = 'hs-h-scene';
    scene.setAttribute('aria-hidden', 'true');

    const rig = document.createElement('div');
    rig.className = 'hs-h-rig';
    scene.append(rig);

    const blocks = [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]];
    for (const [column, row] of blocks) {
      const cube = document.createElement('div');
      cube.className = column === 1 ? 'hs-h-cube hs-h-lime' : 'hs-h-cube';
      cube.style.setProperty('--column', column - 1);
      cube.style.setProperty('--row', row - 1);
      for (const side of ['front', 'right', 'back', 'left', 'top', 'bottom']) {
        const face = document.createElement('div');
        face.className = `hs-h-face hs-h-${side}`;
        cube.append(face);
      }
      rig.append(cube);
    }
    art.append(scene);
    art.classList.add('hs-h-interactive');
    for (const [name, value] of Object.entries({
      role: 'slider',
      tabindex: '0',
      'aria-label': 'Rotate the architectural H',
      'aria-valuemin': '-180',
      'aria-valuemax': '180',
      'aria-valuenow': '0',
      'aria-description': 'Drag or swipe horizontally, or use the left and right arrow keys. Home resets the artwork.',
    })) art.setAttribute(name, value);

    const controller = new AbortController();
    const { signal } = controller;
    let yaw = 0;
    let drag;
    let manual = false;
    let frame = 0;

    function render(angle) {
      yaw = Math.round(Math.min(180, Math.max(-180, angle)));
      art.style.setProperty('--yaw', `${yaw - 9}deg`);
      art.setAttribute('aria-valuenow', yaw);
      art.classList.toggle('hs-h-turned', yaw !== 0);
    }

    function followScroll() {
      if (manual || drag || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (manual || drag) return;
        const bounds = art.getBoundingClientRect();
        if (bounds.bottom < 0 || bounds.top > innerHeight) return;
        const hero = art.closest('.hs-brand-hero');
        const firstVisible = Math.max(0, bounds.top + scrollY - innerHeight + bounds.height / 4);
        render(Math.min(18, Math.max(0, (scrollY - firstVisible - 12) / hero.offsetHeight * 36)));
      });
    }

    art.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw };
      art.setPointerCapture(event.pointerId);
    }, { signal });

    art.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      if (!drag.rotating && (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(event.clientY - drag.y))) return;
      drag.rotating = manual = true;
      art.classList.add('hs-h-dragging');
      render(drag.yaw + dx / art.clientWidth * 240);
    }, { signal });

    function stopDrag(event) {
      if (drag?.id !== event.pointerId) return;
      drag = undefined;
      art.classList.remove('hs-h-dragging');
    }

    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      art.addEventListener(event, stopDrag, { signal });
    }
    art.addEventListener('keydown', event => {
      const change = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15 };
      const position = { Home: 0, End: 180 };
      if (!Object.hasOwn(change, event.key) && !Object.hasOwn(position, event.key)) return;
      event.preventDefault();
      manual = true;
      render(position[event.key] ?? yaw + change[event.key]);
    }, { signal });
    addEventListener('scroll', followScroll, { passive: true, signal });

    return {
      art,
      dispose() {
        controller.abort();
        cancelAnimationFrame(frame);
        scene.remove();
        art.classList.remove('hs-h-interactive', 'hs-h-turned', 'hs-h-dragging');
        for (const attribute of ['role', 'tabindex', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-description']) {
          art.removeAttribute(attribute);
        }
        art.style.removeProperty('--yaw');
      },
    };
  }

  function sync() {
    const art = reducedMotion.matches ? null : document.querySelector(selector);
    if (art === mounted?.art) return;
    mounted?.dispose();
    mounted = art ? mount(art) : undefined;
  }

  reducedMotion.addEventListener('change', sync);
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  sync();
})();
