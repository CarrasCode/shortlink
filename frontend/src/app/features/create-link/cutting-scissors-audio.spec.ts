import { createCutterAudio } from './cutting-scissors-audio';

describe('WebAudioCutterAudio', () => {
  let contexts: FakeAudioContext[];

  beforeEach(() => {
    contexts = [];
    const Context = class extends FakeAudioContext {
      constructor() {
        super();
        contexts.push(this);
      }
    };
    vi.stubGlobal('AudioContext', Context);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reuses deterministic noise and shapes light and final scissors transients', () => {
    const audio = createCutterAudio();
    audio.prepare();
    audio.prepare();
    const context = contexts[0];

    expect(contexts).toHaveLength(1);
    expect(context.createBuffer).toHaveBeenCalledOnce();
    expect(context.buffers[0].data).toHaveLength(4800);
    expect([...context.buffers[0].data.slice(0, 12)]).not.toEqual(Array(12).fill(0));

    audio.play('light');
    audio.play('final');

    expect(context.sources).toHaveLength(2);
    expect(context.filters).toHaveLength(4);
    expect(context.gains).toHaveLength(2);
    expect(context.sources[0].buffer).toBe(context.buffers[0]);
    expect(context.sources[1].buffer).toBe(context.buffers[0]);
    expect(context.filters.map((filter) => filter.type)).toEqual([
      'highpass',
      'bandpass',
      'highpass',
      'bandpass',
    ]);
    expect(context.filters.map((filter) => filter.frequency.values[0][1])).toEqual([
      1850, 5200, 1150, 3800,
    ]);
    expect(context.sources[0].connections[0]).toBe(context.filters[0]);
    expect(context.filters[0].connections[0]).toBe(context.filters[1]);
    expect(context.filters[1].connections[0]).toBe(context.gains[0]);
    expect(context.gains[0].connections[0]).toBe(context.destination);
    expect(context.sources[0].start).toHaveBeenCalledWith(2, 0, 0.056);
    expect(context.sources[1].start).toHaveBeenCalledWith(2, 0, 0.078);
    expect(context.gains[0].gain.values).toEqual([
      ['set', 0.0001, 2],
      ['linear', 0.022, 2.002],
      ['exponential', 0.0001, 2.056],
    ]);
    expect(context.gains[1].gain.values).toEqual([
      ['set', 0.0001, 2],
      ['linear', 0.032, 2.002],
      ['exponential', 0.0001, 2.078],
    ]);
  });

  it('generates the same short noise buffer for each context and closes cleanly', () => {
    const first = createCutterAudio();
    const second = createCutterAudio();
    first.prepare();
    second.prepare();

    expect([...contexts[0].buffers[0].data]).toEqual([...contexts[1].buffers[0].data]);
    first.close();
    expect(contexts[0].close).toHaveBeenCalledOnce();
  });
});

class FakeAudioParam {
  readonly values: [string, number, number][] = [];

  setValueAtTime(value: number, time: number): void {
    this.values.push(['set', value, time]);
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.values.push(['linear', value, time]);
  }

  exponentialRampToValueAtTime(value: number, time: number): void {
    this.values.push(['exponential', value, time]);
  }
}

class FakeNode {
  readonly connections: unknown[] = [];

  connect(target: unknown): unknown {
    this.connections.push(target);
    return target;
  }
}

class FakeBuffer {
  readonly data: Float32Array;

  constructor(length: number) {
    this.data = new Float32Array(length);
  }

  getChannelData(): Float32Array {
    return this.data;
  }
}

class FakeBufferSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  readonly start = vi.fn();
  readonly stop = vi.fn();

  addEventListener(): void {}
}

class FakeFilter extends FakeNode {
  type = 'lowpass';
  readonly frequency = new FakeAudioParam();
  readonly Q = new FakeAudioParam();
}

class FakeGain extends FakeNode {
  readonly gain = new FakeAudioParam();
}

class FakeAudioContext {
  state: AudioContextState = 'running';
  readonly currentTime = 2;
  readonly sampleRate = 48_000;
  readonly destination = new FakeNode();
  readonly buffers: FakeBuffer[] = [];
  readonly sources: FakeBufferSource[] = [];
  readonly filters: FakeFilter[] = [];
  readonly gains: FakeGain[] = [];
  readonly createBuffer = vi.fn((_channels: number, length: number) => {
    const buffer = new FakeBuffer(length);
    this.buffers.push(buffer);
    return buffer;
  });
  readonly close = vi.fn(() => Promise.resolve());
  readonly resume = vi.fn(() => Promise.resolve());

  createBufferSource(): FakeBufferSource {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }

  createBiquadFilter(): FakeFilter {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter;
  }

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
}
