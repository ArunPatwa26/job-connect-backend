import multer from "multer";
import path from "path";

const chatFileFilter = (req, file, cb) => {
  // Allow images, videos, and common documents
  const allowedExt =
    /jpeg|jpg|png|gif|webp|mp4|mov|avi|mkv|pdf|doc|docx|ppt|pptx|xls|xlsx|zip|rar|txt/;
  const allowedMime =
    /image\/(jpeg|jpg|png|gif|webp)|video\/(mp4|quicktime|x-msvideo|x-matroska)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document|vnd\.ms-powerpoint|vnd\.openxmlformats-officedocument\.presentationml\.presentation|vnd\.ms-excel|vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|zip|x-zip-compressed|x-rar-compressed)|text\/plain/;

  const extOk = allowedExt.test(path.extname(file.originalname).toLowerCase());
  const mimeOk = allowedMime.test(file.mimetype);

  if (extOk || mimeOk) {
    cb(null, true);
  } else {
    cb(new Error("Unsupported file type for chat"), false);
  }
};

const chatUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: chatFileFilter,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});

export default chatUpload;