import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { env } from "../config/env";

/** Upload en mémoire : les photos sont traitées puis écrites explicitement sur disque. */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.uploadMaxBytes,
    files: 1,
    fields: 12,
  },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|jpg|png|webp|heic|heif|avif)$/iu.test(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error(`Type de fichier non supporté : ${file.mimetype}`));
  },
});

/** Champ unique "image" pour toutes les routes qui reçoivent une photo. */
export const singleImageUpload = upload.single("image");

export const uploadSingleImage = (req: Request, res: Response, next: NextFunction): void => {
  singleImageUpload(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      const message =
        error.code === "LIMIT_FILE_SIZE"
          ? `Image trop lourde (max ${Math.round(env.uploadMaxBytes / (1024 * 1024))} Mo).`
          : `Upload refusé : ${error.message}`;
      res.status(400).json({ error: message, code: error.code });
      return;
    }
    res.status(400).json({ error: (error as Error).message });
  });
};
