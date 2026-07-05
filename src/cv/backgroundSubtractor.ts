export interface BgSubtractorConfig {
  threshold: number;
  learningRate: number;
  warmupFrames: number;
}

export class BackgroundSubtractor {
  private background: Float32Array | null = null;
  private frameCount = 0;
  private config: BgSubtractorConfig;

  constructor(config: BgSubtractorConfig) {
    this.config = config;
  }

  process(grayImageData: ImageData): ImageData | null {
    const { width, height, data } = grayImageData;
    const len = width * height;

    if (!this.background) {
      this.background = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        this.background[i] = data[i * 4];
      }
    }

    this.frameCount++;

    if (this.frameCount <= this.config.warmupFrames) {
      // Update background from each warmup frame
      for (let i = 0; i < len; i++) {
        this.background[i] =
          this.background[i] * (1 - this.config.learningRate) +
          data[i * 4] * this.config.learningRate;
      }
      return null;
    }

    // Create foreground mask
    const out = new Uint8ClampedArray(grayImageData.data.length);
    for (let i = 0; i < len; i++) {
      const pixel = data[i * 4];
      const diff = Math.abs(pixel - this.background[i]);
      const fg = diff > this.config.threshold ? 255 : 0;
      out[i * 4] = fg;
      out[i * 4 + 1] = fg;
      out[i * 4 + 2] = fg;
      out[i * 4 + 3] = 255;

      // Update background
      this.background[i] =
        this.background[i] * (1 - this.config.learningRate) +
        pixel * this.config.learningRate;
    }

    return new ImageData(out, width, height);
  }

  reset(): void {
    this.background = null;
    this.frameCount = 0;
  }
}
