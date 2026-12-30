import mongoose from "mongoose";

/* ── Sub-schemas ─────────────────────────────────────────── */

const experienceSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true },
    company: { type: String, trim: true },
    location: String,
    employmentType: {
      type: String,
      enum: ["Full-time", "Part-time", "Contract", "Freelance", "Internship"],
    },
    startDate: Date,
    endDate: Date,
    current: { type: Boolean, default: false },
    description: String,
  },
  { _id: true }
);

const educationSchema = new mongoose.Schema(
  {
    school: { type: String, trim: true },
    degree: String,
    fieldOfStudy: String,
    startYear: Number,
    endYear: Number,
    grade: String,
    description: String,
  },
  { _id: true }
);

const certificationSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    issuer: String,
    issueDate: Date,
    expiryDate: Date,
    credentialId: String,
    credentialUrl: String,
  },
  { _id: true }
);

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    description: String,
    link: String,
    image: String,
    startDate: Date,
    endDate: Date,
    technologies: [String],
  },
  { _id: true }
);

/* ── Main User schema ────────────────────────────────────── */

const userSchema = new mongoose.Schema(
  {
    /* ── Core identity ── */
    fullName: { type: String, required: true, trim: true },
    email: {
      type: String,
      unique: true,
      required: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, select: false },
    role: {
      type: String,
      enum: ["user", "admin", "recruiter"],
      default: "user",
    },

    /* ── Profile ── */
    profilePicture: { type: String, default: "" },
    coverPicture: { type: String, default: "" },
    headline: { type: String, default: "", trim: true },
    username: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },

    profile: {
      bio: { type: String, default: "" },
      skills: [String],
      location: String,
      country: String,
      phoneno: Number,
      experience: String, // legacy free-text kept for compatibility
      jobType: { type: String },
      resumeLink: String,
      website: String,
      industry: String,
    },

    /* ── Structured career data ── */
    experiences: [experienceSchema],
    education: [educationSchema],
    certifications: [certificationSchema],
    projects: [projectSchema],
    languages: [{ name: String, proficiency: String }],

    /* ── Social graph ── */
    connections: [
      { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    ],
    connectionRequests: [
      {
        from: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        status: {
          type: String,
          enum: ["pending", "accepted", "rejected"],
          default: "pending",
        },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],

    /* ── Profile visibility / privacy ── */
    privacy: {
      profileVisibility: {
        type: String,
        enum: ["public", "connections", "private"],
        default: "public",
      },
      showEmail: { type: Boolean, default: false },
      showPhone: { type: Boolean, default: false },
      showResume: { type: Boolean, default: true },
      allowMessages: {
        type: String,
        enum: ["everyone", "connections", "none"],
        default: "everyone",
      },
      showActivity: { type: Boolean, default: true },
    },

    /* ── Account state / verification ── */
    isVerified: { type: Boolean, default: false },
    isRecruiterVerified: { type: Boolean, default: false },
    isPremium: { type: Boolean, default: false },
    isBanned: { type: Boolean, default: false },
    banReason: String,
    emailVerified: { type: Boolean, default: false },

    /* ── Engagement stats (real, incremented on actions) ── */
    profileViews: { type: Number, default: 0 },
    profileViewers: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        viewedAt: { type: Date, default: Date.now },
      },
    ],

    /* ── Auth lifecycle ── */
    lastActiveAt: { type: Date, default: Date.now },
    tokenVersion: { type: Number, default: 0 }, // bump to invalidate JWTs
    online: { type: Boolean, default: false },

    /* ── Preferences ── */
    preferences: {
      theme: { type: String, enum: ["light", "dark", "system"], default: "light" },
      language: { type: String, default: "en" },
      notifications: {
        email: { type: Boolean, default: true },
        push: { type: Boolean, default: true },
        jobAlerts: { type: Boolean, default: true },
        messages: { type: Boolean, default: true },
      },
    },

    /* ── Resume ── */
    resumeUrl: String, // canonical resume file (Cloudinary URL)
    resumeUpdatedAt: Date,

    /* ── Company link (recruiters) ── */
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company" },
    companyName: String,
    position: String,
  },
  { timestamps: true }
);

/* ── Indexes ─────────────────────────────────────────────── */
userSchema.index({ fullName: "text", headline: "text", "profile.skills": "text" });
userSchema.index({ role: 1 });
userSchema.index({ connections: 1 });
userSchema.index({ followers: 1 });

/* ── Virtuals ────────────────────────────────────────────── */

// Friend recommendation for UI convenience
userSchema.virtual("connectionCount").get(function () {
  return this.connections?.length || 0;
});
userSchema.virtual("followerCount").get(function () {
  return this.followers?.length || 0;
});
userSchema.virtual("followingCount").get(function () {
  return this.following?.length || 0;
});

/* ── Methods ─────────────────────────────────────────────── */

// Profile completion score 0–100
userSchema.methods.calculateProfileCompletion = function () {
  const fields = [
    "fullName",
    "email",
    "profilePicture",
    "headline",
    "profile.bio",
    "profile.location",
    "profile.skills",
    "profile.experience",
    "experiences",
    "education",
    "resumeUrl",
  ];

  const get = (obj, path) =>
    path.split(".").reduce((acc, k) => acc?.[k], obj);

  const filled = fields.filter((f) => {
    const val = get(this, f);
    if (Array.isArray(val)) return val.length > 0;
    return Boolean(val && String(val).trim());
  }).length;

  return Math.round((filled / fields.length) * 100);
};

/* ── JSON output ─────────────────────────────────────────── */
userSchema.set("toJSON", {
  virtuals: true,
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.tokenVersion;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model("User", userSchema);