import express from "express";
import * as jobController from "../controllers/jobController.js";
import { uploadImage } from "../config/upload.js";

const router = express.Router();

/* ── Create job ── */
router.post(
  "/jobs/:_id",
  uploadImage.single("companylogo"),
  jobController.createJob
);

/* ── Update job ── */
router.put(
  "/jobs/:jobId",
  uploadImage.single("companylogo"),
  jobController.updateJob
);

/* ── Search ── */
router.get("/search/:key", jobController.searchJob);

/* ── Public list + single ── */
router.get("/jobs", jobController.getJobs);
router.get("/jobs/:id", jobController.getJobById);

/* ── Recruiter's jobs ── */
router.get("/recruiter-job/:recruiterId", jobController.getJobsByRecruiter);

/* ── Recommended (skill-based) ── */
router.get("/recommended/:userId", jobController.getRecommendedJobs);

/* ── Toggle status ── */
router.put("/status/:jobId", jobController.toggleJobStatus);

/* ── Delete ── */
router.delete("/jobs/:id", jobController.deleteJob);

export default router;