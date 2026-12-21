module.exports = function scf(s, dir, gene = "KRAS", extra = {}) {
  const m = s.length,
    n = m * 12,
    base = 128 + n * 4;
  const b = Buffer.alloc(base + 12 * m);
  b.write(".scf");
  [n, 128, m, 0, 0, base, 0, 0].forEach((x, i) =>
    b.writeUInt32BE(x, 4 + i * 4),
  );
  b.write("3.00", 36);
  b.writeUInt32BE(1, 40);
  for (let i = 0; i < m; i++) {
    const peak = i * 12 + 6;
    b.writeUInt32BE(peak, base + i * 4);
    const c = "ACGT".indexOf(s[i]);
    b[base + (4 + c) * m + i] = extra[i]?.q ?? 37;
    if (extra[i]?.minor) {
      const alt = "ACGT".indexOf(extra[i].minor);
      for (let t = -5; t <= 5; t++)
        b[128 + n * alt + peak + t] = Math.round(
          extra[i].height * Math.exp((-t * t) / 6.5),
        );
    }
    for (let t = -5; t <= 5; t++)
      b[128 + n * c + peak + t] = Math.round(
        (145 + 43 * Math.sin(i * 2.43) ** 2) * Math.exp((-t * t) / 6.5),
      );
  }
  for (let c = 0; c < 4; c++)
    for (let rep = 0; rep < 2; rep++)
      for (let j = 128 + (c + 1) * n - 1; j > 128 + c * n; j--)
        b[j] -= b[j - 1];
  b.write(s, base + 8 * m);
  return {
    name:
      "demo-" +
      gene +
      "-2" +
      dir +
      "_" +
      (dir === "F" ? "A01" : "B01") +
      "_001.scf",
    mimeType: "application/octet-stream",
    buffer: b,
  };
};
