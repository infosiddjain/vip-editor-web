// 4x5 RGBA ColorMatrix math (matching react-native-color-matrix-image-filters)
export type Matrix = number[]; // length 20

const LUM_R = 0.2126;
const LUM_G = 0.7152;
const LUM_B = 0.0722;

export const normal = (): Matrix => [
  1, 0, 0, 0, 0,
  0, 1, 0, 0, 0,
  0, 0, 1, 0, 0,
  0, 0, 0, 1, 0,
];

function multiplyTwo(a: Matrix, b: Matrix): Matrix {
  // Apply `a` first, then `b`: result = b * a
  const out = new Array<number>(20).fill(0);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      let sum = col === 4 ? b[row * 5 + 4] : 0;
      for (let k = 0; k < 4; k++) {
        sum += b[row * 5 + k] * a[k * 5 + col];
      }
      out[row * 5 + col] = sum;
    }
  }
  return out;
}

export function concatColorMatrices(...matrices: Matrix[]): Matrix {
  return matrices.reduce((acc, m) => multiplyTwo(acc, m), normal());
}

export const grayscale = (): Matrix => [
  LUM_R, LUM_G, LUM_B, 0, 0,
  LUM_R, LUM_G, LUM_B, 0, 0,
  LUM_R, LUM_G, LUM_B, 0, 0,
  0, 0, 0, 1, 0,
];

export const sepia = (): Matrix => [
  0.393, 0.769, 0.189, 0, 0,
  0.349, 0.686, 0.168, 0, 0,
  0.272, 0.534, 0.131, 0, 0,
  0, 0, 0, 1, 0,
];

export const brightness = (value: number): Matrix => [
  value, 0, 0, 0, 0,
  0, value, 0, 0, 0,
  0, 0, value, 0, 0,
  0, 0, 0, 1, 0,
];

export const contrast = (value: number): Matrix => {
  const t = 0.5 * (1 - value);
  return [
    value, 0, 0, 0, t,
    0, value, 0, 0, t,
    0, 0, value, 0, t,
    0, 0, 0, 1, 0,
  ];
};

export const saturate = (value: number): Matrix => {
  const inv = 1 - value;
  const r = inv * LUM_R;
  const g = inv * LUM_G;
  const b = inv * LUM_B;
  return [
    r + value, g, b, 0, 0,
    r, g + value, b, 0, 0,
    r, g, b + value, 0, 0,
    0, 0, 0, 1, 0,
  ];
};

export const temperature = (value: number): Matrix => [
  1 + value, 0, 0, 0, 0,
  0, 1, 0, 0, 0,
  0, 0, 1 - value, 0, 0,
  0, 0, 0, 1, 0,
];

export const tint = (value: number): Matrix => [
  1, 0, 0, 0, 0,
  0, 1 - value, 0, 0, 0,
  0, 0, 1, 0, 0,
  0, 0, 0, 1, 0,
];

export const hueRotate = (rad: number): Matrix => {
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    LUM_R + cos * (1 - LUM_R) + sin * -LUM_R,
    LUM_G + cos * -LUM_G + sin * -LUM_G,
    LUM_B + cos * -LUM_B + sin * (1 - LUM_B),
    0,
    0,
    LUM_R + cos * -LUM_R + sin * 0.143,
    LUM_G + cos * (1 - LUM_G) + sin * 0.14,
    LUM_B + cos * -LUM_B + sin * -0.283,
    0,
    0,
    LUM_R + cos * -LUM_R + sin * -(1 - LUM_R),
    LUM_G + cos * -LUM_G + sin * LUM_G,
    LUM_B + cos * (1 - LUM_B) + sin * LUM_B,
    0,
    0,
    0,
    0,
    0,
    1,
    0,
  ];
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const duoTone = (lightHex: string, darkHex: string): Matrix => {
  const [lr, lg, lb] = hexToRgb(lightHex);
  const [dr, dg, db] = hexToRgb(darkHex);
  const drd = lr - dr;
  const dgd = lg - dg;
  const dbd = lb - db;
  return [
    drd * LUM_R, drd * LUM_G, drd * LUM_B, 0, dr,
    dgd * LUM_R, dgd * LUM_G, dgd * LUM_B, 0, dg,
    dbd * LUM_R, dbd * LUM_G, dbd * LUM_B, 0, db,
    0, 0, 0, 1, 0,
  ];
};

export const PHOTO_FILTERS = {
  none: normal,
  mono: grayscale,
  noir: () => concatColorMatrices(grayscale(), contrast(1.4)),
  sepia,
  vintage: (): Matrix => [
    0.6279, 0.3202, -0.0396, 0, 0.0378,
    0.0257, 0.6441, 0.0325, 0, 0.0292,
    0.0466, -0.0851, 0.5241, 0, 0.0202,
    0, 0, 0, 1, 0,
  ],
  rose: () => duoTone("#F3E6EF", "#3A0D2C"),
  golden: () =>
    concatColorMatrices(saturate(1.15), [
      1.12, 0.08, 0, 0, 0.02,
      0.04, 1.02, 0, 0, 0.01,
      0, 0, 0.8, 0, 0,
      0, 0, 0, 1, 0,
    ]),
  warm: () => temperature(0.18),
  cool: () => temperature(-0.18),
  polaroid: (): Matrix => [
    1.438, -0.062, -0.062, 0, -0.03,
    -0.122, 1.378, -0.122, 0, 0.05,
    -0.016, -0.016, 1.483, 0, -0.02,
    0, 0, 0, 1, 0,
  ],
  kodak: (): Matrix => [
    1.1285, -0.3967, -0.0399, 0, 0.2499,
    -0.1640, 1.0835, -0.0549, 0, 0.0969,
    -0.1678, -0.5603, 1.6014, 0, 0.1397,
    0, 0, 0, 1, 0,
  ],
  techni: (): Matrix => [
    1.9125, -0.8545, -0.0915, 0, 0.0462,
    -0.3087, 1.7658, -0.1060, 0, -0.2758,
    -0.2311, -0.7501, 1.8475, 0, 0.1213,
    0, 0, 0, 1, 0,
  ],
  browni: (): Matrix => [
    0.5997, 0.3455, -0.2708, 0, 0.186,
    -0.0377, 0.8609, 0.1505, 0, -0.1449,
    0.2411, -0.0744, 0.4497, 0, -0.0296,
    0, 0, 0, 1, 0,
  ],
  night: (intensity = 0.1): Matrix => [
    1, 0, 0, 0, -intensity,
    0, 1, 0, 0, -intensity,
    0, 0, 1, 0, intensity * 0.5,
    0, 0, 0, 1, 0,
  ],
};

export type PhotoFilter = keyof typeof PHOTO_FILTERS;

export function applyColorMatrixToImageData(data: Uint8ClampedArray, m: Matrix) {
  const [
    r0, r1, r2, r3, r4,
    g0, g1, g2, g3, g4,
    b0, b1, b2, b3, b4,
    a0, a1, a2, a3, a4,
  ] = m;
  const rOff = r4 * 255;
  const gOff = g4 * 255;
  const bOff = b4 * 255;
  const aOff = a4 * 255;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    data[i] = r * r0 + g * r1 + b * r2 + a * r3 + rOff;
    data[i + 1] = r * g0 + g * g1 + b * g2 + a * g3 + gOff;
    data[i + 2] = r * b0 + g * b1 + b * b2 + a * b3 + bOff;
    data[i + 3] = r * a0 + g * a1 + b * a2 + a * a3 + aOff;
  }
}
