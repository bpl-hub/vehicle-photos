/** One PDF page made of a single full-page JPEG plus clickable link areas (in image pixels). */
export interface PdfPage {
  jpeg: Uint8Array;
  width: number;
  height: number;
  links: { x: number; y: number; w: number; h: number; url: string }[];
}

const A4 = { w: 595.28, h: 841.89 };

/** PDF string literal: printable ASCII as is, everything else escaped. */
export function pdfString(s: string) {
  const bytes = new TextEncoder().encode(s);
  let out = '(';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) out += '\\' + String.fromCharCode(b);
    else if (b < 0x20 || b > 0x7e) out += '\\' + b.toString(8).padStart(3, '0');
    else out += String.fromCharCode(b);
  }
  return out + ')';
}

/** A minimal PDF 1.4 writer: A4 portrait pages, each one JPEG (DCTDecode) image + link annotations. */
export function writeImagePdf(pages: PdfPage[]): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === 'string' ? enc.encode(b) : b;
    chunks.push(u);
    pos += u.length;
  };
  // Object numbers: 1 catalog, 2 page tree, then per page: page, content, image, link annotations.
  let nextId = 3;
  const plan = pages.map((p) => {
    const page = nextId++;
    const content = nextId++;
    const image = nextId++;
    const annots = p.links.map(() => nextId++);
    return { p, page, content, image, annots };
  });
  const obj = (id: number, body: string | (() => void)) => {
    offsets[id] = pos;
    push(`${id} 0 obj\n`);
    if (typeof body === 'string') push(body);
    else body();
    push('\nendobj\n');
  };

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // binary marker comment
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${plan.map((x) => `${x.page} 0 R`).join(' ')}] >>`);
  for (const { p, page, content, image, annots } of plan) {
    const sx = A4.w / p.width;
    const sy = A4.h / p.height;
    obj(
      page,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R` +
        (annots.length ? ` /Annots [${annots.map((a) => `${a} 0 R`).join(' ')}]` : '') +
        ' >>',
    );
    const stream = `q ${A4.w} 0 0 ${A4.h} 0 0 cm /Im0 Do Q`;
    obj(content, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    obj(image, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      );
      push(p.jpeg);
      push('\nendstream');
    });
    p.links.forEach((l, i) => {
      const x1 = (l.x * sx).toFixed(2);
      const x2 = ((l.x + l.w) * sx).toFixed(2);
      const y1 = (A4.h - (l.y + l.h) * sy).toFixed(2);
      const y2 = (A4.h - l.y * sy).toFixed(2);
      obj(annots[i], `<< /Type /Annot /Subtype /Link /Rect [${x1} ${y1} ${x2} ${y2}] /Border [0 0 0] /A << /S /URI /URI ${pdfString(l.url)} >> >>`);
    });
  }
  const xref = pos;
  let x = `xref\n0 ${nextId}\n0000000000 65535 f \n`;
  for (let i = 1; i < nextId; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
