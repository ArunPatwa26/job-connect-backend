import mongoose from "mongoose";

const applicantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true },
    resumeLink: { type: String, required: true },
    status: {
      type: String,
      enum: [
        "applied",
        "reviewed",
        "interviewed",
        "shortlisted",
        "hired",
        "rejected",
        "selected",
      ],
      default: "applied",
    },
  },
  { timestamps: true }
);

// Prevent duplicate applications by the same user for the same job
applicantSchema.index({ user: 1, job: 1 }, { unique: true });

export default mongoose.model("Applicant", applicantSchema);