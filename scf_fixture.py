"""Construct small four-channel SCF v3 files for import tests."""

import struct


def scf_bytes(sequence, *, blank=False):
    channels = b"ACGT"
    seq = sequence.encode()
    m = len(seq)
    n = 12 * m
    base = 128 + 4 * n
    data = bytearray(base + 12 * m)
    struct.pack_into(
        ">4s8I4sI", data, 0, b".scf", n, 128, m, 0, 0, base, 0, 0, b"3.00", 1
    )
    for i, letter in enumerate(seq):
        x = i * 12 + 6
        channel = channels.index(letter)
        struct.pack_into(">I", data, base + 4 * i, x)
        data[base + (4 + channel) * m + i] = 38
        if not blank:
            data[128 + channel * n + x] = 155
    for channel in range(4):
        start = 128 + channel * n
        for _ in range(2):
            for j in range(start + n - 1, start, -1):
                data[j] = (data[j] - data[j - 1]) % 256
    data[base + 8 * m : base + 9 * m] = seq
    return bytes(data)
