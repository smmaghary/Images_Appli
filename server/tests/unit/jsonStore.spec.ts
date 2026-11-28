import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { JsonStore } from "../../src/services/jsonStore";

type Doc = { items: { id: string }[] };

describe("JsonStore", () => {
  let dir: string;
  let file: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "jsonstore-"));
    file = path.join(dir, "nested", "collection.json");
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("renvoie la valeur par défaut quand le fichier n'existe pas", async () => {
    const store = new JsonStore<Doc>(file, () => ({ items: [] }));
    await expect(store.read()).resolves.toEqual({ items: [] });
  });

  it("persiste puis relit les données", async () => {
    const store = new JsonStore<Doc>(file, () => ({ items: [] }));
    await store.write({ items: [{ id: "a" }] });
    await expect(store.read()).resolves.toEqual({ items: [{ id: "a" }] });
  });

  it("sérialise les écritures concurrentes sans perdre d'élément", async () => {
    const store = new JsonStore<Doc>(file, () => ({ items: [] }));
    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        store.update((current) => ({ items: [...current.items, { id: `id-${index}` }] })),
      ),
    );
    const result = await store.read();
    expect(result.items).toHaveLength(12);
  });

  it("repart d'une base vide si le fichier est corrompu", async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, "{ pas du json", "utf8");
    const store = new JsonStore<Doc>(file, () => ({ items: [] }));
    await expect(store.read()).resolves.toEqual({ items: [] });
  });
});
