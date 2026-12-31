import * as THREE from 'three';
import type {Feeling} from '../core/schema';

/** Faces for the toy style are painted on a canvas and stuck to the front of the head, like a printed toy. */
export type Face = {feel: Feeling; mouth: number; blink: boolean; hair: string; lashes: boolean};

const SIZE = 512;
const cache = new Map<string, THREE.CanvasTexture>();

export const faceTexture = ({feel, mouth, blink, hair, lashes}: Face) => {
  const open = Math.round(Math.min(1, mouth) * 5) / 5;
  const key = [feel, open, blink, hair, lashes].join();
  let texture = cache.get(key);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('No 2D canvas to draw the face on');
    paint(g, feel, open, blink, hair, lashes);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    cache.set(key, texture);
  }
  return texture;
};

const INK = '#241d22';

const paint = (g: CanvasRenderingContext2D, feel: Feeling, open: number, blink: boolean, hair: string, lashes: boolean) => {
  const wide = feel === 'scared' || feel === 'shocked';
  g.lineCap = g.lineJoin = 'round';
  const oval = (x: number, y: number, rx: number, ry: number, fill: string) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  const line = (width: number, color: string, draw: () => void) => {
    g.beginPath();
    draw();
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  };

  for (const s of [-1, 1]) {
    const x = 256 + s * 100;
    const y = 205;
    const [rx, ry] = wide ? [56, 62] : [48, 54];
    if (blink) {
      line(11, INK, () => g.arc(x, y - 12, 42, 0.25 * Math.PI, 0.75 * Math.PI));
    } else {
      oval(x, y, rx + 5, ry + 5, INK);
      oval(x, y, rx, ry, '#ffffff');
      const iris = wide ? 19 : 28;
      oval(x - s * 4, y + 2, iris, iris, '#6b4a35');
      oval(x - s * 4, y + 2, iris * 0.6, iris * 0.6, '#15100f');
      oval(x - s * 4 + iris * 0.35, y - iris * 0.35, iris * 0.28, iris * 0.28, '#ffffff');
      if (feel === 'sinister' || feel === 'calm') {
        // A lid that covers the top of the eye.
        g.save();
        g.beginPath();
        g.ellipse(x, y, rx + 6, ry + 6, 0, 0, Math.PI * 2);
        g.clip();
        g.globalCompositeOperation = 'destination-out';
        g.fillRect(x - 70, y - 80, 140, feel === 'sinister' ? 52 : 38);
        g.restore();
        const lid = y - 80 + (feel === 'sinister' ? 52 : 38);
        line(10, INK, () => { g.moveTo(x - rx * 0.86, lid); g.lineTo(x + rx * 0.86, lid); });
      }
    }
    if (lashes) {
      for (const k of [0, 1, 2]) {
        const a = -Math.PI / 2 + s * (0.62 + k * 0.36);
        line(8, INK, () => {
          g.moveTo(x + Math.cos(a) * (rx + 3), y + Math.sin(a) * (ry + 3));
          g.lineTo(x + Math.cos(a) * (rx + 23), y + Math.sin(a) * (ry + 21));
        });
      }
    }
    // Inner ends of the brows go up in fear or sorrow, and down in malice.
    const [height, tilt] = {happy: [104, 0], calm: [116, 0], scared: [88, -16], shocked: [74, -4], sad: [106, -22], sinister: [126, 22]}[feel];
    line(19, hair, () => {
      g.moveTo(x - s * 42, height + tilt);
      g.quadraticCurveTo(x, height - 12, x + s * 42, height - tilt);
    });
    if (feel === 'sad') {
      line(17, '#8fd4f4', () => { g.moveTo(x + s * 14, y + 62); g.quadraticCurveTo(x + s * 24, y + 110, x + s * 18, y + 158); });
      oval(x + s * 18, y + 166, 13, 16, '#8fd4f4');
    }
  }

  const y = 352;
  const speaking = open >= 0.3;
  if (feel === 'happy' || feel === 'sinister') {
    const w = feel === 'sinister' ? 122 : 88;
    const drop = (feel === 'sinister' ? 66 : 62) + open * 46;
    const shape = () => {
      g.beginPath();
      g.moveTo(256 - w, y - 18);
      g.quadraticCurveTo(256, y + 6, 256 + w, y - 18);
      g.quadraticCurveTo(256 + w * 0.62, y + drop, 256, y + drop);
      g.quadraticCurveTo(256 - w * 0.62, y + drop, 256 - w, y - 18);
      g.closePath();
    };
    shape();
    g.fillStyle = '#6d2230';
    g.fill();
    g.save();
    shape();
    g.clip();
    g.fillStyle = '#ffffff';
    g.fillRect(100, y - 40, 312, speaking ? 66 : 200);
    if (feel === 'sinister') for (let i = -4; i <= 4; i++) line(4, '#9b8f8f', () => { g.moveTo(256 + i * 28, y - 30); g.lineTo(256 + i * 28, y + 100); });
    if (speaking) oval(256, y + drop, 46, 26, '#e8697a');
    g.restore();
    shape();
    g.lineWidth = 11;
    g.strokeStyle = INK;
    g.stroke();
  } else if (speaking || feel === 'shocked') {
    const tall = 20 + (feel === 'shocked' ? Math.max(0.4, open) : open) * 50;
    oval(256, y + 12, 42 + open * 12, tall + 6, INK);
    oval(256, y + 12, 34 + open * 12, tall - 2, '#6d2230');
    g.save();
    g.beginPath();
    g.ellipse(256, y + 12, 34 + open * 12, tall - 2, 0, 0, Math.PI * 2);
    g.clip();
    oval(256, y + 12 + tall, 34, tall * 0.7, '#e8697a');
    g.restore();
  } else {
    const bend = {calm: 14, scared: -20, sad: -34}[feel as 'calm' | 'scared' | 'sad'];
    line(13, INK, () => { g.moveTo(256 - 46, y + 8); g.quadraticCurveTo(256, y + 8 + bend * 1.6, 256 + 46, y + 8); });
  }
};
