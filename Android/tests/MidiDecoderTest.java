package it.gulinodesign.cantoria;

import java.util.ArrayList;
import java.util.List;

public final class MidiDecoderTest {
    public static void main(String[] args) {
        List<String> got = new ArrayList<>();
        MidiDecoder decoder = new MidiDecoder((s, a, b) -> got.add(s + ":" + a + ":" + b));
        byte[] part = {(byte)0x91, 60, (byte)0xF8};
        decoder.accept(part, 0, part.length);
        byte[] rest = {95, 62, 0, (byte)0xB1, 64, 127, (byte)0xC0, 3,
            (byte)0xF0, 4, 5, (byte)0xF7, 7, (byte)0x81, 60, 2};
        decoder.accept(rest, 0, rest.length);
        var expected = List.of("145:60:95", "145:62:0", "177:64:127", "192:3:0", "129:60:2");
        if (!expected.equals(got)) throw new AssertionError(got);
        System.out.println("PASS: MIDI split messages, running status, real-time and SysEx.");
    }
}
