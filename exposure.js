"use strict";

const stops = {
  shutter: [
    30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3.2, 2.5, 2, 1.6, 1.3, 1, 0.8, 0.6,
    1 / 2, 0.4, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 13, 1 / 15,
    1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50, 1 / 60, 1 / 80, 1 / 100, 1 / 125,
    1 / 160, 1 / 200, 1 / 250, 1 / 320, 1 / 400, 1 / 500, 1 / 640, 1 / 800,
    1 / 1000, 1 / 1250, 1 / 1600, 1 / 2000, 1 / 2500, 1 / 3200, 1 / 4000,
    1 / 5000, 1 / 6400, 1 / 8000,
  ],
  aperture: [
    1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8,
    9, 10, 11, 13, 14, 16, 18, 20, 22,
  ],
  iso: [
    50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250,
    1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000,
    20000, 25600, 32000, 40000, 51200,
  ],
};

const profiles = {
  balanced: { aperture: 5.6, shutter: 1 / 125, depthWeight: 0.6 },
  portrait: { aperture: 2, shutter: 1 / 200, depthWeight: 1.4 },
  landscape: { aperture: 8, shutter: 1 / 60, depthWeight: 1.4 },
  action: { aperture: 4, shutter: 1 / 1000, depthWeight: 0.6 },
};

const roundingLimit = 0.25;

function ev100(aperture, shutter, iso) {
  return Math.log2((aperture ** 2 * 100) / (shutter * iso));
}

// Prefer base ISO, a steady handheld shutter and the profile's depth of field.
// Beyond ISO 3200, accepting a longer exposure costs less than adding more noise.
function recommend(target, locks, profile, widest) {
  const shutters = locks.shutter ? [locks.shutter] : stops.shutter;
  const apertures = locks.aperture ? [locks.aperture] : stops.aperture.filter(n => n >= widest);
  const sensitivities = (locks.iso ? [locks.iso] : stops.iso).map(iso => {
    const gain = Math.log2(iso / 100);
    const cost = Math.abs(gain) + 3 * Math.max(0, -gain, gain - 5);
    return { iso, gain, cost };
  });

  // With just one free dial, always choose the closest available setting.
  // Printed dial values are rounded. Allow a little leeway beyond half a
  // third-stop so small light changes don't cause large jumps between dials.
  const tolerance = Object.keys(locks).length === 2 ? 0 : roundingLimit;
  let best;
  let bestError = Infinity;
  let bestCost = Infinity;
  for (const shutter of shutters) {
    const slow = Math.log2(shutter / profile.shutter);
    const motionCost = slow > 0 ? 2.5 * slow : -0.05 * slow;
    for (const aperture of apertures) {
      const base = ev100(aperture, shutter, 100);
      const depthCost = profile.depthWeight * Math.abs(2 * Math.log2(aperture / profile.aperture));
      for (const { iso, gain, cost } of sensitivities) {
        const delta = target - (base - gain);
        const deviation = Math.abs(delta);
        const error = Math.max(0, deviation - tolerance);
        const roundingCost = deviation + 3 * Math.max(0, deviation - 1 / 6);
        const qualityCost = cost + motionCost + depthCost + roundingCost;
        if (error < bestError || (error === bestError && qualityCost < bestCost)) {
          bestError = error;
          bestCost = qualityCost;
          best = { shutter, aperture, iso, delta };
        }
      }
    }
  }
  return best;
}

// Decode sRGB before averaging light: encoded pixel values aren't linear.
const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

function analyzeFrame({ data, width, height }, point) {
  let sum = 0, center = 0, centerWeight = 0, spot = 0, spotCount = 0;
  const histogram = new Uint32Array(128);
  const radius = Math.max(1, Math.min(width, height) * 0.075);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const light = 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
      histogram[Math.floor((0.2126 * r + 0.7152 * g + 0.0722 * b) / 2)]++;
      sum += light;

      const distance = ((x + 0.5) / width - 0.5) ** 2 + ((y + 0.5) / height - 0.5) ** 2;
      const weight = 1 + 8 * Math.max(0, 1 - 8 * distance);
      center += light * weight;
      centerWeight += weight;
      if ((x + 0.5 - point.x * width) ** 2 + (y + 0.5 - point.y * height) ** 2 <= radius ** 2) {
        spot += light;
        spotCount++;
      }
    }
  }
  return { average: sum / (width * height), center: center / centerWeight, spot: spot / spotCount, histogram };
}
