// Match the DynoForce live scale, including headroom and reverse loads.
export function forceScale(values) {
  let extent = 0, reverse = false;
  for (const value of values) {
    extent = Math.max(extent, Math.abs(value));
    if (value < -0.5) reverse = true;
  }
  const max = Math.max(10, Math.ceil(extent / 5) * 5 + 5);
  return { min: reverse ? -max : 0, max };
}

export function forceChart(canvas) {
  const ctx = canvas.getContext("2d");
  const start = performance.now();
  const samples = [];
  let lastDraw = -Infinity;

  function add(value) {
    const time = (performance.now() - start) / 1000;
    samples.push({ time, value });
    while (samples[0].time < time - 15) samples.shift();
  }

  function draw(now) {
    if (now - lastDraw < 32 || !samples.length) return;
    lastDraw = now;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (width < 100 || height < 80) return;
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const end = samples[samples.length - 1].time;
    const from = Math.max(0, end - 15);
    const span = Math.max(5, end - from);
    const { min, max } = forceScale(samples.map(point => point.value));
    const left = 46, right = width - 14, top = 12, bottom = height - 30;
    const x = time => left + (time - from) / span * (right - left);
    const y = value => bottom - (Math.max(min, value) - min) / (max - min) * (bottom - top);
    ctx.font = "600 13px Jakarta, sans-serif";
    ctx.fillStyle = "#62626a";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    const step = min < 0 ? max / 2 : max <= 15 ? 5 : Math.ceil(max / 20) * 5;
    for (let v = min; v <= max; v += step) {
      ctx.fillText(String(v).replace(".", ","), left - 10, y(v));
      ctx.fillStyle = v === 0 ? "#c3c4c6" : "#e8e8e5";
      ctx.fillRect(left, y(v), right - left, 1);
      ctx.fillStyle = "#62626a";
    }
    ctx.textAlign = "center";
    const interval = span <= 6 && width > 340 ? 1 : span <= 10 ? 2 : 5;
    for (let t = Math.ceil(from / interval) * interval; t <= from + span; t += interval) {
      ctx.fillText(t + " s", Math.min(width - 20, x(t)), bottom + 18);
    }

    const line = new Path2D();
    for (const point of samples) line.lineTo(x(point.time), y(point.value));
    const last = samples[samples.length - 1];
    const area = new Path2D(line);
    area.lineTo(x(end), y(0));
    area.lineTo(x(samples[0].time), y(0));
    area.closePath();
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, "#ffcd3688");
    fill.addColorStop(1, "#ffcd3614");
    ctx.fillStyle = fill;
    ctx.fill(area);
    ctx.strokeStyle = "#19191c";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke(line);
    ctx.beginPath();
    ctx.arc(x(end), y(last.value), 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffcd36";
    ctx.fill();
    ctx.stroke();
  }
  return { add, draw };
}
