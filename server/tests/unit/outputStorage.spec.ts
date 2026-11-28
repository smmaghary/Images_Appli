import sharp from "sharp";
import {
  prepareImage,
  sanitizeFilenameStem,
} from "../../src/services/outputStorage";
import { saveImageMetaSchema } from "../../src/types";

describe("sanitizeFilenameStem", () => {
  it("remplace les caractères interdits par un tiret", () => {
    expect(sanitizeFilenameStem("ART<12:34>")).toBe("ART-12-34-");
  });

  it("remplace les espaces par un souligné", () => {
    expect(sanitizeFilenameStem("ART 1234 XL")).toBe("ART_1234_XL");
  });

  it("évite les noms réservés Windows", () => {
    expect(sanitizeFilenameStem("CON")).toBe("CON_img");
    expect(sanitizeFilenameStem("com1")).toBe("com1_img");
  });

  it("retombe sur un nom par défaut si tout est nettoyé", () => {
    expect(sanitizeFilenameStem("   ")).toBe("produit");
  });
});

describe("prepareImage", () => {
  const meta = saveImageMetaSchema.parse({ code: "ART-1", format: "png" });

  it("convertit une image en PNG aux bonnes dimensions", async () => {
    const input = await sharp({
      create: { width: 300, height: 200, channels: 3, background: "#ff0000" },
    })
      .jpeg()
      .toBuffer();

    const prepared = await prepareImage(input, { ...meta, format: "png", quality: 90 });
    expect(prepared.format).toBe("png");
    expect(prepared.width).toBe(300);
    expect(prepared.height).toBe(200);
    expect(prepared.buffer.subarray(1, 4).toString()).toBe("PNG");
  });

  it("aplatit la transparence lors d'un export JPEG", async () => {
    const input = await sharp({
      create: { width: 120, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    const prepared = await prepareImage(input, {
      ...meta,
      format: "jpeg",
      quality: 80,
      background: { mode: "white" },
    });
    expect(prepared.format).toBe("jpeg");
    const check = await sharp(prepared.buffer).metadata();
    expect(check.hasAlpha).toBe(false);
  });
});
