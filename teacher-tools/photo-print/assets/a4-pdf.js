// Build a print-ready PDF entirely in memory. The input blobs are the
// already rotated, white-backed JPEGs used in the on-screen preview.
export function buildPhotoPDF(sheets, frame, fill, guides) {
  if (!sheets.length) throw new Error("No photos");
  const parts = [];
  const offsets = [0];
  let length = 0;
  const add = part => {
    // PDF syntax below is ASCII. Never insert a filename or other user text.
    parts.push(part);
    length += typeof part === "string" ? part.length : part.size;
  };
  const start = id => {
    offsets[id] = length;
    add(id + " 0 obj\n");
  };
  const object = (id, body) => {
    start(id);
    add(body + "\nendobj\n");
  };
  const stream = (id, dict, data) => {
    const size = typeof data === "string" ? data.length : data.size;
    start(id);
    add("<< " + dict + " /Length " + size + " >>\nstream\n");
    add(data);
    add("\nendstream\nendobj\n");
  };
  const pt = mm => (mm * 72 / 25.4).toFixed(5);
  const rect = (x,y,w,h) => [x,y,w,h].map(pt).join(" ");
  const pageIds = sheets.map((_, p) => 3 + 2*p);
  let nextId = 3 + sheets.length * 2;
  add("%PDF-1.4\n");
  add(new Blob([new Uint8Array([37, 226, 227, 207, 211, 10])]));
  object(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");
  object(2, "<< /Type /Pages /Count " + sheets.length + " /Kids [" +
    pageIds.map(id => id + " 0 R").join(" ") + "] >>");
  sheets.forEach((photos, pageIndex) => {
    if (!photos.length || photos.length > frame.slots.length) throw new Error("Invalid sheet");
    const pageId = pageIds[pageIndex];
    const images = [];
    let paint = "";
    photos.forEach((photo, slot) => {
      const {jpeg, pixelWidth: w, pixelHeight: h} = photo;
      if (!jpeg || jpeg.type !== "image/jpeg" || !jpeg.size ||
          !Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) {
        throw new Error("Invalid photo");
      }
      const imgId = nextId++;
      const name = "/Im" + (slot + 1);
      images.push(name + " " + imgId + " 0 R");
      stream(imgId, "/Type /XObject /Subtype /Image /Width " + w +
        " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode", jpeg);

      // The PDF origin is at bottom left. Row one is the upper half.
      const {cx, cy: fromTop} = frame.slots[slot];
      const cy = 210 - fromTop;
      const scale = (fill ? Math.max : Math.min)(frame.width / w, frame.height / h);
      const dw = (photo.flipped ? -1 : 1) * w * scale;
      const dh = (photo.flipped ? -1 : 1) * h * scale;
      paint += "q\n" + rect(cx - frame.width/2, cy - frame.height/2,
        frame.width, frame.height) + " re W n\n";
      // Portrait JPEGs were turned clockwise at import. Restore their
      // original orientation around the centre of a square, including flips.
      const matrix = frame.square && photo.portrait
        ? [0, dw, -dh, 0, cx + dh/2, cy - dw/2]
        : [dw, 0, 0, dh, cx - dw/2, cy - dh/2];
      paint += matrix.map(pt).join(" ") + " cm\n" + name + " Do\nQ\n";
    });
    if (guides) {
      paint += "q\n0.70 G " + pt(0.15) + " w [4 4] 0 d\n";
      for (const [x1,y1,x2,y2] of frame.lines) {
        paint += pt(x1) + " " + pt(210-y1) + " m " + pt(x2) + " " + pt(210-y2) + " l S\n";
      }
      paint += "Q\n";
    }
    stream(pageId + 1, "", paint);
    object(pageId, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
      pt(297) + " " + pt(210) + "] /Resources << /XObject << " +
      images.join(" ") + " >> >> /Contents " + (pageId + 1) + " 0 R >>");
  });
  const xref = length;
  add("xref\n0 " + nextId + "\n0000000000 65535 f \n");
  for (let id = 1; id < nextId; id++) {
    if (!offsets[id] || offsets[id] >= 1e10) throw new Error("Invalid PDF offset");
    add(String(offsets[id]).padStart(10, "0") + " 00000 n \n");
  }
  add("trailer\n<< /Size " + nextId + " /Root 1 0 R >>\nstartxref\n" +
    xref + "\n%%EOF\n");
  return new Blob(parts, {type: "application/pdf"});
}
