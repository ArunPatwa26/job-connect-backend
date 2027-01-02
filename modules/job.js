import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    /* ── Core ── */
    title: { type: String, required: true, trim: true, index: true },
    company: { type: String, required: true, trim: true, index: true },
    companylogo: { type: String, default: "" },
    companyDescription: { type: String, default: "" },

    /* ── Location ── */
    location: { type: String, trim: true, index: true },
    remote: { type: Boolean, default: false },

    /* ── Job details ── */
    jobType: {
      type: String,
      enum: ["Full-time", "Part-time", "Contract", "Freelance", "Internship"],
      default: "Full-time",
    },
    category: {
      type: String,
      enum: [
        "Technology",
        "Design",
        "Marketing",
        "Finance",
        "Healthcare",
        "Engineering",
        "Other",
      ],
      default: "Technology",
    },
    experienceLevel: {
      type: String,
      enum: ["Entry Level", "Mid Level", "Senior", "Executive"],
      default: "Entry Level",
    },
    experience: { type: String, default: "" }, // free-text fallback

    /* ── Salary ── */
    salaryRange: { type: String, default: "" },
    salaryMin: { type: Number, default: 0 },
    salaryMax: { type: Number, default: 0 },
    currency: { type: String, default: "INR" },

    /* ── Vacancy / dates ── */
    vacancy: { type: Number, default: 1 },
    startDate: { type: Date, default: Date.now },
    deadline: { type: Date, default: null },

    /* ── Content ── */
    description: { type: String, required: true },
    requirements: { type: String, default: "" },
    responsibilities: { type: String, default: "" },
    skillsRequired: [{ type: String }],
    benefits: [{ type: String }],

    /* ── Recruiter / company ── */
    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    contactEmail: { type: String, default: "" },
    contactPhone: { type: String, default: "" },
    website: { type: String, default: "" },
    isVerifiedCompany: { type: Boolean, default: false },

    /* ── Status ── */
    active: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["open", "closed", "paused", "draft"],
      default: "open",
    },
    featured: { type: Boolean, default: false },

    /* ── Analytics ── */
    views: { type: Number, default: 0 },
    applicantsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/* ── Indexes ── */
jobSchema.index({ title: "text", company: "text", description: "text" });
jobSchema.index({ createdAt: -1 });
jobSchema.index({ company: 1, jobType: 1 });
jobSchema.index({ category: 1, experienceLevel: 1 });

/* ── Virtual ── */
jobSchema.virtual("isExpired").get(function () {
  if (!this.deadline) return false;
  return new Date(this.deadline) < new Date();
});

jobSchema.set("toJSON", { virtuals: true });

export default mongoose.model("Job", jobSchema);