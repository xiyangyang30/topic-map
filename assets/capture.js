// Loaded by the local server only. The audio context supplies 16 kHz mono input.
// Leave the output silent. Transfer 20 ms of PCM at a time to bound the tail on stop.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.offset = 0;
    this.buffer = new DataView(new ArrayBuffer(640));
    this.peak = 0;
  }
  process(inputs) {
    const channel = inputs[0][0];
    if (!channel) return true;
    for (const sample of channel) {
      this.peak = Math.max(this.peak, Math.abs(sample));
      const pcm = Math.max(-32768, Math.min(32767, Math.round(32768 * sample)));
      this.buffer.setInt16(this.offset, pcm, true);
      this.offset += 2;
      if (this.offset === this.buffer.byteLength) {
        const data = this.buffer.buffer;
        this.port.postMessage({ data, peak: this.peak }, [data]);
        this.offset = this.peak = 0;
        this.buffer = new DataView(new ArrayBuffer(640));
      }
    }
    return true;
  }
}
registerProcessor('topic-map-input', Capture);
