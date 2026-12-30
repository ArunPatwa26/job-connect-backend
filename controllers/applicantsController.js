import Applicant from "../modules/applicant.js";

// ── Create a new applicant with resume upload ──
export const createApplicant = async (req, res) => {
  try {
    const { userId, jobId } = req.params;

    if (!req.file) {
      return res.status(400).json({ message: "No resume uploaded" });
    }

    // Cloudinary / multer can expose path, secure_url, or url
    const resumeUrl =
      req.file.path || req.file.secure_url || req.file.url || "";

    if (!resumeUrl) {
      return res.status(400).json({ message: "Resume URL missing" });
    }

    const existing = await Applicant.findOne({ user: userId, job: jobId });
    if (existing) {
      return res
        .status(400)
        .json({ message: "You have already applied to this job." });
    }

    const applicant = new Applicant({
      user: userId,
      job: jobId,
      resumeLink: resumeUrl,
    });

    await applicant.save();

    res.status(201).json({
      message: "Application submitted successfully",
      applicant,
    });
  } catch (error) {
    console.error("Application Error:", error);
    if (error.code === 11000) {
      return res
        .status(400)
        .json({ message: "You have already applied to this job." });
    }
    res.status(500).json({ message: "Server error" });
  }
};

// ── Update applicant status ──
export const updateApplicantStatus = async (req, res) => {
  try {
    const { applicantId } = req.params;
    const { status } = req.body;

    const validStatuses = [
      "applied",
      "reviewed",
      "interviewed",
      "shortlisted",
      "hired",
      "rejected",
      "selected",
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }

    const applicant = await Applicant.findByIdAndUpdate(
      applicantId,
      { status },
      { new: true }
    );

    if (!applicant) {
      return res.status(404).json({ message: "Applicant not found" });
    }

    res.status(200).json(applicant);
  } catch (err) {
    res.status(500).json({
      message: "Error updating status",
      error: err.message,
    });
  }
};

// ── Get applicants by job ID ──
export const getApplicantsByJob = async (req, res) => {
  try {
    const { jobId } = req.params;

    const applicants = await Applicant.find({ job: jobId })
      .populate(
        "user",
        "fullName email profilePicture role profile skills headline"
      )
      .populate("job", "title company location jobType postedBy salaryRange");

    res.status(200).json(applicants);
  } catch (err) {
    res.status(500).json({
      message: "Failed to fetch applicants by job ID",
      error: err.message,
    });
  }
};

// ── Get all applicants (recruiter/admin) ──
export const getAllApplicants = async (req, res) => {
  try {
    const applicants = await Applicant.find()
      .populate(
        "user",
        "fullName email profilePicture role profile skills headline"
      )
      .populate(
        "job",
        "title company location jobType postedBy salaryRange createdAt"
      );

    res.status(200).json(applicants);
  } catch (err) {
    console.error("Error fetching all applicants:", err);
    res.status(500).json({
      message: "Failed to fetch all applicants",
      error: err.message,
    });
  }
};

// ── Get applicants by user ID ("My Applications") ──
export const getApplicantsByUser = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res
        .status(400)
        .json({ message: "User ID is required in route parameters" });
    }

    const applicants = await Applicant.find({ user: userId })
      .populate(
        "job",
        "title company location jobType salaryRange postedBy createdAt"
      )
      .populate("user", "fullName email profilePicture");

    res.status(200).json(applicants);
  } catch (err) {
    console.error("Failed to fetch applicants for user:", err);
    res.status(500).json({
      message: "Failed to fetch applicants for user",
      error: err.message,
    });
  }
};

// ── Get single applicant by ID ──
export const getApplicantById = async (req, res) => {
  try {
    const { applicantId } = req.params;

    const applicant = await Applicant.findById(applicantId)
      .populate(
        "user",
        "fullName email profilePicture role profile skills headline"
      )
      .populate("job", "title company location jobType salaryRange postedBy");

    if (!applicant) {
      return res.status(404).json({ message: "Applicant not found" });
    }

    res.status(200).json(applicant);
  } catch (err) {
    res.status(500).json({
      message: "Failed to fetch applicant",
      error: err.message,
    });
  }
};

// ── Get applicants for a specific recruiter ──
export const getApplicantsByRecruiter = async (req, res) => {
  try {
    const { recruiterId } = req.params;

    const applicants = await Applicant.find()
      .populate(
        "user",
        "fullName email profilePicture role profile skills headline"
      )
      .populate(
        "job",
        "title company location jobType postedBy salaryRange createdAt"
      );

    const filtered = (applicants || []).filter(
      (a) => a.job?.postedBy?.toString() === recruiterId
    );

    res.status(200).json(filtered);
  } catch (err) {
    res.status(500).json({
      message: "Failed to fetch recruiter applicants",
      error: err.message,
    });
  }
};