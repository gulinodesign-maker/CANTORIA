package it.gulinodesign.cantoria;

final class MidiDecoder {
    interface Sink { void message(int status, int first, int second); }
    private final Sink sink;
    private int status, count, first, length;
    MidiDecoder(Sink sink) { this.sink = sink; }
    void reset() { status = count = length = 0; }
    void accept(byte[] bytes, int offset, int size) {
        for (int i = offset; i < offset + size; i++) {
            int b = bytes[i] & 255;
            if (b >= 0xF8) continue;
            if (b >= 0xF0) { reset(); continue; }
            if (b >= 128) {
                status = b; count = 0;
                int type = b & 0xF0;
                length = type == 0xC0 || type == 0xD0 ? 1 : 2;
            } else if (status != 0) {
                if (length == 1) sink.message(status, b, 0);
                else if (count++ == 0) first = b;
                else { sink.message(status, first, b); count = 0; }
            }
        }
    }
}
