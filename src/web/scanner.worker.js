import jsQR from 'jsqr';

self.onmessage = ({ data: { pixels, size } }) => {
  const code = jsQR(new Uint8ClampedArray(pixels), size, size, { inversionAttempts: 'dontInvert' });
  if (code) {
    const bytes = Uint8Array.from(code.binaryData);
    self.postMessage(bytes, [bytes.buffer]);
  } else {
    self.postMessage(null);
  }
};
