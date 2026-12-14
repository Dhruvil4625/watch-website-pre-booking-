// Sample a small copy once. Firelight and ripples follow the bright areas of
// each photograph without distorting the architecture or redrawing the image.
function findLights(image: HTMLImageElement) {
  const sample = document.createElement("canvas");
  sample.width = 240;
  sample.height = 135;
  const ctx = sample.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(image, 0, 0, sample.width, sample.height);
  const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
  const lights = [];
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    if (r > 215 && g > 120 && r - b > 65) {
      lights.push({
        x: (i / 4 % sample.width + 0.5) / sample.width,
        y: (Math.floor(i / 4 / sample.width) + 0.5) / sample.height,
      });
    }
  }
  // Spread a bounded number of glints evenly across the eligible pixels.
  const stride = Math.max(1, Math.ceil(lights.length / 110));
  return lights.filter((_, i) => i % stride === 0);
}

export function animateLights(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  focus: number,
  waterline = 1,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const lights = findLights(image);
  const glow = document.createElement("canvas");
  glow.width = glow.height = 64;
  const brush = glow.getContext("2d");
  if (!brush) return;
  const gradient = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "#fff5cd");
  gradient.addColorStop(0.16, "#ffcf80ad");
  gradient.addColorStop(1, "#ff982000");
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 64, 64);

  let width = 0, height = 0, photoWidth = 0, photoHeight = 0;
  function resize() {
    // Match object-fit: cover and the photo's position, including on rotation.
    width = canvas.width = canvas.clientWidth;
    height = canvas.height = canvas.clientHeight;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    photoWidth = image.naturalWidth * scale;
    photoHeight = image.naturalHeight * scale;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let frame = 0;
  let last = 0;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (!ctx || now - last < 1000 / 30) return;
    last = now;
    const t = now / 1000;
    ctx.clearRect(0, 0, width, height);
    lights.forEach((light, i) => {
      const x = light.x * photoWidth + (width - photoWidth) * focus;
      if (x < -40 || x > width + 40) return;
      const y = light.y * photoHeight + (height - photoHeight) / 2;
      const pulse = Math.sin(t * 3 + i * 21) * Math.sin(t * 1.7 + i);
      if (light.y > waterline) {
        const length = 18 + pulse * 14;
        ctx.globalAlpha = 0.5 + 0.4 * pulse;
        ctx.drawImage(glow, x - length + 8 * Math.sin(t + y), y, length * 2, 4);
      } else {
        ctx.globalAlpha = 0.13 + 0.11 * pulse;
        ctx.drawImage(glow, x - 24, y - 24, 48, 48);
      }
    });

    // Stagger the drift and depth of pollen in the foreground.
    for (let i = 0; i < Math.min(68, width / 14); i++) {
      const age = (t / (5 + i % 7) + i * 0.371) % 1;
      const x = (i * 0.618 % 1) * width + 18 * Math.sin(t * 0.6 + i) + 28 * age;
      const y = (i * 0.731 % 1) * height + 60 - 135 * age;
      const size = 5 + i % 9;
      ctx.globalAlpha = 0.86 * Math.sin(age * Math.PI) ** 2;
      ctx.drawImage(glow, x, y, size, size);
    }
  }
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}
