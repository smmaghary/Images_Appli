import request from "supertest";
import { createApp } from "../../src/app";

const app = createApp();

describe("GET /api/system/status", () => {
  it("décrit la configuration du serveur", async () => {
    const response = await request(app).get("/api/system/status");
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty("version");
    expect(response.body.output).toHaveProperty("maxSize");
    expect(response.body.bg).toHaveProperty("model");
    expect(Array.isArray(response.body.access.urls)).toBe(true);
  });
});

describe("routes inconnues", () => {
  it("renvoie un 404 JSON pour une route API inconnue", async () => {
    const response = await request(app).get("/api/nope");
    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Route API introuvable");
  });
});

describe("API produits", () => {
  it("renvoie une liste de produits", async () => {
    const response = await request(app).get("/api/products");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it("renvoie 404 pour un code inconnu", async () => {
    const response = await request(app).get("/api/products/CODE-QUI-NEXISTE-PAS");
    expect(response.status).toBe(404);
  });

  it("refuse un code vide (400)", async () => {
    const response = await request(app).post("/api/products").send({ code: "" });
    expect(response.status).toBe(400);
    expect(response.body.details).toBeDefined();
  });
});

describe("API images", () => {
  it("renvoie une page d'historique", async () => {
    const response = await request(app).get("/api/images?limit=5");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.items)).toBe(true);
    expect(response.body.limit).toBe(5);
  });

  it("refuse un enregistrement sans image (400)", async () => {
    const response = await request(app)
      .post("/api/images")
      .field("meta", JSON.stringify({ code: "ART-1" }));
    expect(response.status).toBe(400);
    expect(response.body.error).toContain("Aucune image");
  });

  it("refuse des métadonnées invalides (400)", async () => {
    const png = Buffer.from(
      "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6300010000050001",
      "hex",
    );
    const response = await request(app)
      .post("/api/images")
      .attach("image", png, { filename: "test.png", contentType: "image/png" })
      .field("meta", JSON.stringify({ code: "", format: "png" }));
    expect(response.status).toBe(400);
  });

  it("renvoie 404 pour un identifiant inconnu", async () => {
    const response = await request(app).get("/api/images/inconnu");
    expect(response.status).toBe(404);
  });
});

describe("API détourage", () => {
  it("refuse une requête sans image (400)", async () => {
    const response = await request(app).post("/api/background/remove");
    expect(response.status).toBe(400);
  });

  it("expose l'état du modèle", async () => {
    const response = await request(app).get("/api/background/status");
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty("ready");
  });
});
