import Job from "../modules/job.js";
import cloudinary from "../config/cloudinary.js";
import mongoose from "mongoose";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

/* ── helper: delete Cloudinary image ── */
const destroyLogo = async (url) => {
  if (!url || !url.includes("cloudinary")) return;
  try {
    const match = url.match(/\/job_portal[^/]*\/([^/]+)\/([^./]+)/);
    if (match) {
      const publicId = `${match[1]}/${match[2]}`;
      await cloudinary.uploader.destroy(publicId);
    }
  } catch (err) {
    console.error("Cloudinary destroy error:", err.message);
  }
};

/* ═════════════════════════════════════════════════════════════
   CREATE JOB
   ═════════════════════════════════════════════════════════════ */
/* ═════════════════════════════════════════════════════════════
   CREATE JOB — sanitised + verbose logging
   ═════════════════════════════════════════════════════════════ */
export const createJob = async (req, res) => {
  try {
    const {
      title,
      company,
      location,
      remote,
      jobType,
      category,
      experienceLevel,
      experience,
      salaryRange,
      salaryMin,
      salaryMax,
      currency,
      vacancy,
      startDate,
      deadline,
      description,
      requirements,
      responsibilities,
      skillsRequired,
      benefits,
      contactEmail,
      contactPhone,
      website,
      companyDescription,
      postedBy,
    } = req.body;

    if (!title || !company || !description) {
      return res
        .status(400)
        .json({ message: "Title, company and description are required" });
    }

    const recruiterId = postedBy || req.params._id;
    if (!isValidId(recruiterId)) {
      return res.status(400).json({ message: "Invalid recruiter ID" });
    }

    const companylogoUrl = req.file?.path || req.file?.secure_url || "";

    const parseList = (v) => {
      if (Array.isArray(v))
        return v.map(String).map((s) => s.trim()).filter(Boolean);
      if (typeof v === "string")
        return v.split(",").map((s) => s.trim()).filter(Boolean);
      return [];
    };

    /* ✅ Fix: never send an empty string to a Date field */
    const safeDate = (v) => {
      if (!v || v === "") return undefined;
      const d = new Date(v);
      return isNaN(d.getTime()) ? undefined : d;
    };

    const jobPayload = {
      title,
      company,
      companylogo: companylogoUrl,
      companyDescription: companyDescription || "",
      location,
      remote: remote === true || remote === "true",
      jobType: jobType || "Full-time",
      category: category || "Technology",
      experienceLevel: experienceLevel || "Entry Level",
      experience: experience || "",
      salaryRange: salaryRange || "",
      salaryMin: Number(salaryMin) || 0,
      salaryMax: Number(salaryMax) || 0,
      currency: currency || "INR",
      vacancy: Number(vacancy) || 1,
      description,
      requirements: requirements || "",
      responsibilities: responsibilities || "",
      skillsRequired: parseList(skillsRequired),
      benefits: parseList(benefits),
      contactEmail: contactEmail || "",
      contactPhone: contactPhone || "",
      website: website || "",
      postedBy: recruiterId,
      status: "open",
      active: true,
      featured: false,
      views: 0,
      applicantsCount: 0,
    };

    const sd = safeDate(startDate);
    if (sd) jobPayload.startDate = sd;
    const dl = safeDate(deadline);
    if (dl) jobPayload.deadline = dl;

    const job = new Job(jobPayload);
    await job.save();
    res.status(201).json({ message: "Job created successfully", job });
  } catch (error) {
    /* ✅ Detailed logging — so we can see WHICH field broke */
    console.error("createJob FULL ERROR:");
    console.error("name:", error?.name);
    console.error("message:", error?.message);
    if (error?.errors) {
      Object.keys(error.errors).forEach((k) => {
        console.error(`  ${k}:`, error.errors[k].message);
      });
    }
    if (error?.stack) console.error(error.stack);

    res.status(500).json({
      message: "Failed to create job",
      error: error?.message || String(error),
      details: error?.errors
        ? Object.fromEntries(
            Object.entries(error.errors).map(([k, v]) => [k, v.message])
          )
        : undefined,
    });
  }
};

/* ═════════════════════════════════════════════════════════════
   GET JOBS — works for BOTH legacy and new jobs
   ═════════════════════════════════════════════════════════════ */
export const getJobs = async (req, res) => {
  try {
    const {
      jobType,
      category,
      experienceLevel,
      location,
      company,
      remote,
      minSalary,
      q,
      page = 1,
      limit = 20,
      sort = "newest",
    } = req.query;

    /*
      ✅ IMPORTANT:
      Legacy jobs have NO `status` and NO `active` field.
      We must NOT hide them.

      Rules:
      - Hide jobs whose status is explicitly "closed" or "draft"
      - Hide jobs whose active is explicitly false
      - Missing fields are ALLOWED
    */
    const filters = {
      $and: [
        { status: { $nin: ["closed", "draft"] } },
        { active: { $ne: false } },
      ],
    };

    if (jobType) filters.jobType = jobType;
    if (category) filters.category = category;
    if (experienceLevel) filters.experienceLevel = experienceLevel;
    if (company) filters.company = new RegExp(company, "i");
    if (location) filters.location = new RegExp(location, "i");
    if (remote === "true" || remote === true) filters.remote = true;
    if (minSalary) filters.salaryMin = { $gte: Number(minSalary) };

    if (q?.trim()) {
      const regex = new RegExp(
        q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );
      filters.$or = [
        { title: regex },
        { company: regex },
        { description: regex },
        { skillsRequired: regex },
        { category: regex },
      ];
    }

    // Sorting
    let sortObj = { createdAt: -1 };
    if (sort === "oldest") sortObj = { createdAt: 1 };
    if (sort === "salary") sortObj = { salaryMax: -1 };
    if (sort === "views") sortObj = { views: -1 };

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(50, Number(limit) || 20);
    const skip = (pageNum - 1) * limitNum;

    const [jobs, total] = await Promise.all([
      Job.find(filters)
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .populate(
          "postedBy",
          "fullName email profilePicture headline position companyName"
        ),
      Job.countDocuments(filters),
    ]);

    res.json({
      jobs,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    });
  } catch (error) {
    console.error("getJobs:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch jobs", error: error.message });
  }
};

/* ═════════════════════════════════════════════════════════════
   GET SINGLE JOB (increments views)
   ═════════════════════════════════════════════════════════════ */
export const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ message: "Invalid job ID" });

    const job = await Job.findByIdAndUpdate(
      id,
      { $inc: { views: 1 } },
      { new: true }
    ).populate(
      "postedBy",
      "fullName email profilePicture headline position companyName createdAt"
    );

    if (!job) return res.status(404).json({ message: "Job not found" });

    res.json(job);
  } catch (error) {
    console.error("getJobById:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch job", error: error.message });
  }
};

/* ═════════════════════════════════════════════════════════════
   UPDATE JOB
   ═════════════════════════════════════════════════════════════ */
export const updateJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    if (!isValidId(jobId)) {
      return res.status(400).json({ success: false, message: "Invalid job ID" });
    }

    const job = await Job.findById(jobId);
    if (!job) return res.status(404).json({ success: false, message: "Job not found" });

    if (req.file) {
      await destroyLogo(job.companylogo);
      req.body.companylogo = req.file.path || req.file.secure_url || "";
    }

    const editable = [
      "title",
      "company",
      "companylogo",
      "companyDescription",
      "location",
      "remote",
      "jobType",
      "category",
      "experienceLevel",
      "experience",
      "salaryRange",
      "salaryMin",
      "salaryMax",
      "currency",
      "vacancy",
      "startDate",
      "deadline",
      "description",
      "requirements",
      "responsibilities",
      "skillsRequired",
      "benefits",
      "contactEmail",
      "contactPhone",
      "website",
      "active",
      "status",
      "featured",
    ];

    editable.forEach((key) => {
      if (req.body[key] !== undefined) job[key] = req.body[key];
    });

    if (typeof job.skillsRequired === "string") {
      job.skillsRequired = job.skillsRequired
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (typeof job.benefits === "string") {
      job.benefits = job.benefits
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }

    await job.save();

    res.status(200).json({
      success: true,
      message: "Job updated successfully",
      job,
    });
  } catch (error) {
    console.error("updateJob:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update job",
      error: error.message,
    });
  }
};

/* ═════════════════════════════════════════════════════════════
   DELETE JOB
   ═════════════════════════════════════════════════════════════ */
export const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ message: "Invalid job ID" });

    const job = await Job.findById(id);
    if (!job) return res.status(404).json({ message: "Job not found" });

    await destroyLogo(job.companylogo);
    await job.deleteOne();

    res.json({ message: "Job deleted successfully" });
  } catch (error) {
    console.error("deleteJob:", error);
    res
      .status(500)
      .json({ message: "Failed to delete job", error: error.message });
  }
};

/* ═════════════════════════════════════════════════════════════
   SEARCH JOB — regex fallback (works without Atlas)
   ═════════════════════════════════════════════════════════════ */
export const searchJob = async (req, res) => {
  try {
    const key = req.params.key?.trim();
    if (!key) return res.status(400).json({ message: "Search key required" });

    const regex = new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    let jobs = await Job.find({
      $and: [
        { status: { $nin: ["closed", "draft"] } },
        { active: { $ne: false } },
      ],
      $or: [
        { title: regex },
        { company: regex },
        { location: regex },
        { description: regex },
        { skillsRequired: regex },
        { category: regex },
      ],
    })
      .limit(50)
      .populate("postedBy", "fullName email profilePicture headline position");

    // Try Atlas $search if regex returned nothing
    if (jobs.length === 0) {
      try {
        const atlasResults = await Job.aggregate([
          {
            $search: {
              index: "default",
              text: { query: key, path: { wildcard: "*" } },
            },
          },
          { $limit: 50 },
        ]);
        if (atlasResults.length > 0) jobs = atlasResults;
      } catch {
        // Atlas not configured — ignore
      }
    }

    res.status(200).json(jobs);
  } catch (error) {
    console.error("searchJob:", error);
    res
      .status(500)
      .json({ error: "Failed to search jobs", details: error.message });
  }
};

/* ═════════════════════════════════════════════════════════════
   JOBS BY RECRUITER
   ═════════════════════════════════════════════════════════════ */
export const getJobsByRecruiter = async (req, res) => {
  try {
    const { recruiterId } = req.params;
    if (!isValidId(recruiterId)) {
      return res.status(400).json({ message: "Invalid recruiter ID" });
    }

    const jobs = await Job.find({ postedBy: recruiterId })
      .sort({ createdAt: -1 })
      .populate("postedBy", "fullName email profilePicture headline companyName");

    res.status(200).json(jobs);
  } catch (error) {
    console.error("getJobsByRecruiter:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch jobs", error: error.message });
  }
};

/* ═════════════════════════════════════════════════════════════
   TOGGLE JOB STATUS
   ═════════════════════════════════════════════════════════════ */
export const toggleJobStatus = async (req, res) => {
  try {
    const { jobId } = req.params;
    const { status } = req.body;

    const valid = ["open", "closed", "paused", "draft"];
    if (!valid.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const job = await Job.findByIdAndUpdate(
      jobId,
      { status, active: status === "open" },
      { new: true }
    );
    if (!job) return res.status(404).json({ message: "Job not found" });

    res.json({ message: `Job ${status}`, job });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to toggle status", error: err.message });
  }
};

/* ═════════════════════════════════════════════════════════════
   RECOMMENDED JOBS (skill-based)
   ═════════════════════════════════════════════════════════════ */
export const getRecommendedJobs = async (req, res) => {
  try {
    const { userId } = req.params;
    const User = (await import("../modules/user.js")).default;

    const user = await User.findById(userId).select("profile.skills");
    const skills = user?.profile?.skills || [];

    const baseFilter = {
      $and: [
        { status: { $nin: ["closed", "draft"] } },
        { active: { $ne: false } },
      ],
    };

    if (skills.length === 0) {
      const jobs = await Job.find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(10)
        .populate("postedBy", "fullName companyName");
      return res.json(jobs);
    }

    const jobs = await Job.find({
      ...baseFilter,
      skillsRequired: { $in: skills },
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("postedBy", "fullName companyName");

    res.json(jobs);
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to get recommendations", error: err.message });
  }
};