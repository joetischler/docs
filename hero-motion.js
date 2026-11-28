(() => {
  const selector = '.hs-hero-sculpture';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');


  let mounted;

  // Coordinates are measured in the original 840px artwork. Each module
  // retains its own photographed front, top and right face.
  const modules = [
    [85, 113, 189, 188], [537, 113, 189, 188],
    [85, 341, 189, 185], [315, 341, 183, 185], [537, 341, 189, 185],
    [85, 566, 189, 184], [537, 566, 189, 184],
  ];
  const size = 840;
  const depth = 188;
  const skewX = 26 / depth;
  const skewY = -25 / depth;

  function faceGeometry([x, y, width, height]) {
    const front = -depth / 2;
    const back = depth / 2;
    const left = x - size / 2;
    const right = left + width;
    const top = y - size / 2;
    const bottom = top + height;
    return [
      { origin: [left, top, front], u: [width, 0, 0], v: [0, height, 0], normal: [0, 0, -1], texture: 0 },
      { origin: [right, top, front], u: [0, 0, depth], v: [0, height, 0], normal: [1, 0, 0], texture: 1 },
      { origin: [left, top, front], u: [width, 0, 0], v: [0, 0, depth], normal: [0, -1, 0], texture: 2 },
      { origin: [left, top, back], u: [width, 0, 0], v: [0, height, 0], normal: [0, 0, 1], texture: 0, shade: .12 },
      { origin: [left, top, back], u: [0, 0, -depth], v: [0, height, 0], normal: [-1, 0, 0], texture: 1, shade: .12 },
      { origin: [left, bottom, front], u: [width, 0, 0], v: [0, 0, depth], normal: [0, 1, 0], texture: 2, shade: .36 },
    ];
  }

  function project([x, y, z], vector = false) {
    const offset = vector ? 0 : size / 2;
    const plane = z + (vector ? 0 : depth / 2);
    return [offset + x + skewX * plane, offset + y + skewY * plane];
  }

  function textureTransform(face) {
    const [x, y] = project(face.origin);
    const [ux, uy] = project(face.u, true);
    const [vx, vy] = project(face.v, true);
    return new DOMMatrix([ux, uy, vx, vy, x, y]).inverse();
  }

  const model = modules.flatMap(module => {
    const faces = faceGeometry(module);
    return faces.map(face => ({
      ...face,
      sample: textureTransform(faces[face.texture]),
      center: face.origin.map((value, axis) => value + (face.u[axis] + face.v[axis]) / 2),
    }));
  });

  function draw(context, canvas, image, angle) {
    const width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 3));
    if (!width || !image.naturalWidth) return false;
    if (canvas.width !== width || canvas.height !== width) canvas.width = canvas.height = width;
    const scale = width / size;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, size, size);

    const radians = angle * Math.PI / 180;
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    const rotate = ([x, y, z]) => [x * c + z * s, y, z * c - x * s];
    const distance = ([x, y, z]) => z - skewX * x - skewY * y;
    const visible = model.filter(face => distance(rotate(face.normal)) < -.0001);
    visible.sort((a, b) => distance(rotate(b.center)) - distance(rotate(a.center)));

    for (const face of visible) {
      const [x, y] = project(rotate(face.origin));
      const [ux, uy] = project(rotate(face.u), true);
      const [vx, vy] = project(rotate(face.v), true);
      context.save();
      context.transform(ux, uy, vx, vy, x, y);
      context.beginPath();
      context.rect(0, 0, 1, 1);
      context.clip();
      const { a, b, c, d, e, f } = face.sample;
      context.transform(a, b, c, d, e, f);
      context.drawImage(image, 0, 0, size, size);
      context.restore();
      if (face.shade) {
        context.save();
        context.transform(ux, uy, vx, vy, x, y);
        context.fillStyle = `rgba(0,0,0,${face.shade})`;
        context.fillRect(0, 0, 1, 1);
        context.restore();
      }
    }
    return true;
  }

  function mount(art) {
    const image = art.querySelector('.hs-hero-art');
    if (!image) return;
    const scene = document.createElement('canvas');
    const context = scene.getContext('2d');
    if (!context) return;
    scene.className = 'hs-h-scene';
    scene.setAttribute('aria-hidden', 'true');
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
      yaw = Math.min(180, Math.max(-180, angle));
      const rendered = Math.abs(yaw) > .05 && draw(context, scene, image, yaw);
      const blend = rendered ? Math.min(1, Math.abs(yaw) / 4) : 0;
      art.style.setProperty('--hero-motion-blend', blend);
      art.setAttribute('aria-valuenow', Math.round(yaw));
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
        render(Math.min(10, Math.max(0, (scrollY - firstVisible - 12) / hero.offsetHeight * 24)));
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
    image.addEventListener('load', () => render(yaw), { signal });
    const resize = new ResizeObserver(() => render(yaw));
    resize.observe(art);

    return {
      art,
      dispose() {
        controller.abort();
        resize.disconnect();
        cancelAnimationFrame(frame);
        scene.remove();
        art.classList.remove('hs-h-interactive', 'hs-h-dragging');
        for (const attribute of ['role', 'tabindex', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-description']) {
          art.removeAttribute(attribute);
        }
        art.style.removeProperty('--hero-motion-blend');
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
