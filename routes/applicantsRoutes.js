import express from "express";
import {
  createApplicant,
  updateApplicantStatus,
  getApplicantsByJob,
  getApplicantsByUser,
  getAllApplicants,
  getApplicantById,
  getApplicantsByRecruiter,
} from "../controllers/applicantsController.js";
import { uploadResume } from "../config/upload.js";

const router = express.Router();

// Create Applicant with resume upload
router.post(
  "/apply/:userId/:jobId",
  uploadResume.single("resume"),
  createApplicant
);

// Update Applicant Status
router.put("/status/:applicantId", updateApplicantStatus);

// Get all applicants
router.get("/all", getAllApplicants);

// Get applicants by Job ID
router.get("/by-job/:jobId", getApplicantsByJob);

// Get applicants by User ID
router.get("/by-user/:userId", getApplicantsByUser);

// Alias for dashboard "Applications Sent" stat
router.get("/myapplications/:userId", getApplicantsByUser);

// Get applicants for a specific recruiter
router.get("/by-recruiter/:recruiterId", getApplicantsByRecruiter);

// Get single applicant by ID
router.get("/:applicantId", getApplicantById);

export default router;