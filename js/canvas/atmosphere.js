/**
 * Full-Viewport DPR-Aware Live Atmosphere Canvas for 8 Zen Scenes
 * - buddha-hall: rising warm amber incense sparks & candlelight motes
 * - meditation-room / sutra-pavilion: tranquil drifting sunbeam / oil-lamp dust motes
 * - bell-tower / dawn: gentle golden mountain dawn motes
 * - snow-temple: drifting multi-depth soft snowflakes
 * - bamboo: diagonal rainfall streaks + subtle water splashes
 * - night: glowing fireflies + drifting pale lotus/blossom petals
 */

export function initAtmosphereCanvas(canvasEl) {
  if (!canvasEl) return { setScene() {} };
  const ctx = canvasEl.getContext('2d');
  let scene = 'bell-tower';
  let w = 0;
  let h = 0;
  let dpr = 1;
  let rafId = 0;
  let particles = [];
  let splashes = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvasEl.width = Math.floor(w * dpr);
    canvasEl.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedParticles();
  }

  function seedParticles() {
    particles = [];
    splashes = [];
    let count = w < 640 ? 24 : 42;
    if (scene === 'bamboo') count = w < 640 ? 60 : 105;
    else if (scene === 'snow-temple') count = w < 640 ? 42 : 76;
    for (let i = 0; i < count; i++) {
      particles.push(createParticle(true));
    }
  }

  function createParticle(randomY = false) {
    if (scene === 'bamboo') {
      return {
        x: Math.random() * (w + 160) - 80,
        y: randomY ? Math.random() * h : -20 - Math.random() * 80,
        len: 12 + Math.random() * 18,
        vx: -1.3 - Math.random() * 0.8,
        vy: 8 + Math.random() * 6,
        alpha: 0.14 + Math.random() * 0.22,
      };
    }

    if (scene === 'snow-temple') {
      return {
        x: Math.random() * (w + 60) - 30,
        y: randomY ? Math.random() * h : -12 - Math.random() * 40,
        r: 1.2 + Math.random() * 2.8,
        vx: -0.25 + (Math.random() - 0.5) * 0.5,
        vy: 0.65 + Math.random() * 1.15,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.5,
      };
    }

    if (scene === 'buddha-hall') {
      return {
        x: w * 0.15 + Math.random() * w * 0.7,
        y: randomY ? Math.random() * h : h + 10,
        r: 1.0 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -0.28 - Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.28 + Math.random() * 0.44,
      };
    }

    if (scene === 'meditation-room' || scene === 'sutra-pavilion' || scene === 'bell-tower' || scene === 'dawn') {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : h + 10,
        r: 1.0 + Math.random() * 2.2,
        vx: (Math.random() - 0.38) * 0.26,
        vy: -0.14 - Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.18 + Math.random() * 0.32,
      };
    }

    // night: fireflies & soft petals
    const isPetal = Math.random() < 0.28;
    return {
      isPetal,
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -12,
      r: isPetal ? 2.8 + Math.random() * 2.4 : 1.4 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * (isPetal ? 0.5 : 0.35),
      vy: isPetal ? 0.35 + Math.random() * 0.45 : (Math.random() - 0.5) * 0.25,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.02,
      alpha: 0.3 + Math.random() * 0.45,
    };
  }

  function step(time) {
    if (document.hidden) {
      rafId = requestAnimationFrame(step);
      return;
    }

    ctx.clearRect(0, 0, w, h);

    if (scene === 'bamboo') {
      ctx.strokeStyle = 'rgba(215, 232, 224, 0.32)';
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 1.5, p.y + p.len);
        ctx.stroke();

        if (p.y > h * 0.78 && Math.random() < 0.03 && splashes.length < 18) {
          splashes.push({ x: p.x, y: p.y, r: 1, alpha: 0.32 });
        }
        if (p.y > h + 20 || p.x < -100) {
          Object.assign(p, createParticle(false));
        }
      }

      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.r += 0.55;
        s.alpha -= 0.015;
        if (s.alpha <= 0) {
          splashes.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = s.alpha;
        ctx.strokeStyle = 'rgba(210, 230, 220, 0.4)';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.r * 1.8, s.r * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (scene === 'snow-temple') {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx + Math.sin(time * 0.0011 + p.phase) * 0.45;
        p.y += p.vy;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = 'rgba(242, 246, 250, 0.9)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.y > h + 15 || p.x < -40 || p.x > w + 40) {
          Object.assign(p, createParticle(false));
        }
      }
      ctx.globalAlpha = 1;
    } else if (scene === 'buddha-hall') {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx + Math.sin(time * 0.001 + p.phase) * 0.18;
        p.y += p.vy;
        const glow = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 0.0028 + p.phase));
        ctx.globalAlpha = p.alpha * glow;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.8);
        grad.addColorStop(0, 'rgba(255, 206, 118, 0.95)');
        grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.8, 0, Math.PI * 2);
        ctx.fill();
        if (p.y < -15) {
          Object.assign(p, createParticle(false));
        }
      }
      ctx.globalAlpha = 1;
    } else if (
      scene === 'meditation-room' ||
      scene === 'sutra-pavilion' ||
      scene === 'bell-tower' ||
      scene === 'dawn'
    ) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx + Math.sin(time * 0.0005 + p.phase) * 0.14;
        p.y += p.vy;
        const glow = 0.5 + 0.5 * Math.sin(time * 0.0014 + p.phase);
        ctx.globalAlpha = p.alpha * (0.45 + 0.55 * glow);
        ctx.fillStyle = scene === 'meditation-room' ? 'rgba(235, 226, 200, 0.78)' : 'rgba(244, 214, 152, 0.85)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.y < -15 || p.x > w + 20 || p.x < -20) {
          Object.assign(p, createParticle(false));
        }
      }
      ctx.globalAlpha = 1;
    } else {
      // night: fireflies & soft petals
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.isPetal) {
          p.x += p.vx + Math.sin(time * 0.0008 + p.phase) * 0.35;
          p.y += p.vy;
          p.rot += p.rotSpeed;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha * 0.55;
          ctx.fillStyle = 'rgba(242, 222, 214, 0.78)';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          if (p.y > h + 18) Object.assign(p, createParticle(false));
        } else {
          p.x += p.vx + Math.sin(time * 0.0009 + p.phase) * 0.25;
          p.y += p.vy + Math.cos(time * 0.0007 + p.phase) * 0.2;
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10;
          if (p.y > h + 10) p.y = -10;

          const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 0.0022 + p.phase));
          ctx.globalAlpha = p.alpha * pulse;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4.5);
          grad.addColorStop(0, 'rgba(246, 212, 134, 0.95)');
          grad.addColorStop(1, 'rgba(246, 212, 134, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    rafId = requestAnimationFrame(step);
  }

  window.addEventListener('resize', resize);
  resize();
  rafId = requestAnimationFrame(step);

  return {
    setScene(nextScene) {
      if (scene === nextScene) return;
      scene = nextScene;
      seedParticles();
    },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    },
  };
}
