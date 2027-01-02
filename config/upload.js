import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import cloudinary from "./cloudinary.js";
import path from "path";
import fs from "fs";

/* ═════════════════════════════════════════════════════════════
   IMAGE UPLOADER (Cloudinary) — used for profile picture + job logo
   ✅ `params` MUST be a function — this was the root cause of 500.
   ═════════════════════════════════════════════════════════════ */
const imageStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const baseName = file.originalname
      .split(".")[0]
      .replace(/[^a-zA-Z0-9-_]/g, "_")
      .slice(0, 40);

    const ext = path.extname(file.originalname).toLowerCase().replace(".", "");
    const format = ext || undefined; // jpg | png | webp | gif

    return {
      folder: "job_portal_profiles/images",
      allowed_formats: ["jpg", "jpeg", "png", "webp", "gif"],
      resource_type: "image",
      public_id: `${Date.now()}-${baseName}`,
      format,
      // Company logos benefit from more room; 800x800 is a good middle ground
      transformation: [{ width: 800, height: 800, crop: "limit" }],
    };
  },
});

const imageFilter = (req, file, cb) => {
  const allowed = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only image files (JPG, PNG, WEBP, GIF) are allowed"), false);
  }
};

export const uploadImage = multer({
  storage: imageStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

/* ═════════════════════════════════════════════════════════════
   RESUME UPLOADER (local disk) — used for job applications + user profile
   ✅ Now also accepts DOC / DOCX so it matches the frontend.
   ═════════════════════════════════════════════════════════════ */
const resumeStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadsDir = path.join("uploads", "resumes");
    fs.mkdirSync(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const safeName = file.originalname
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9-_.]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const resumeFilter = (req, file, cb) => {
  const allowedExt = /^\.(pdf|doc|docx)$/i.test(path.extname(file.originalname));
  const allowedMime = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ].includes(file.mimetype);

  if (allowedExt && allowedMime) return cb(null, true);
  cb(new Error("Only PDF, DOC or DOCX resume files are allowed"), false);
};

export const uploadResume = multer({
  storage: resumeStorage,
  fileFilter: resumeFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB — was 2 MB; UI says max 5 MB
});