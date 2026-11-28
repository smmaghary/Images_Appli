import { Router } from "express";
import { uploadSingleImage } from "./middlewares/upload";
import backgroundActions from "./modules/background/BackgroundActions";
import imagesActions from "./modules/images/ImagesActions";
import productsActions from "./modules/products/ProductsActions";
import systemActions from "./modules/system/SystemActions";

const router = Router();

// --- Système ---
router.get("/system/status", systemActions.status);
router.delete("/system/bg-cache", systemActions.clearBgCache);

// --- Détourage ---
router.post("/background/remove", uploadSingleImage, backgroundActions.remove);
router.get("/background/status", backgroundActions.status);
router.get("/background/models", backgroundActions.models);

// --- Produits ---
router.get("/products", productsActions.browse);
router.post("/products", productsActions.upsert);
router.get("/products/:code", productsActions.read);

// --- Images ---
router.post("/images", uploadSingleImage, imagesActions.create);
router.get("/images", imagesActions.browse);
router.get("/images/:id", imagesActions.read);
router.get("/images/:id/file", imagesActions.file);
router.delete("/images/:id", imagesActions.destroy);

export default router;
