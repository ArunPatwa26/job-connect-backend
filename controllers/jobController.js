import Job from '../modules/job.js';
import cloudinary from "../config/cloudinary.js";
import fs from 'fs';
import { promisify } from 'util';

const unlinkAsync = promisify(fs.unlink);

export const createJob = async (req, res) => {
  try {
    const {
      title,
      company,
      location,
      jobType,
      salaryRange,
      experience,
      vacancy,
      startDate,
      description,
      requirements,
    } = req.body;

    const companylogoUrl = req.file?.path || ""; // cloudinary auto uploads and gives path

    const job = new Job({
      title,
      company,
      companylogo: companylogoUrl,
      location,
      jobType,
      salaryRange,
      experience,
      vacancy,
      startDate,
      description,
      requirements,
      postedBy: req.params._id,
    });

    await job.save();
    res.status(201).json({ message: "Job created successfully", job });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to create job", error: error.message });
  }
};

export const getJobs = async (req, res) => {
  try {
    const filters = {};

    if (req.query.jobType) filters.jobType = req.query.jobType;
    if (req.query.location) filters.location = req.query.location;
    if (req.query.company) filters.company = req.query.company;

    const jobs = await Job.find(filters).populate('postedBy', 'fullName email');
    res.json(jobs);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch jobs", error: error.message });
  }
};

export const getJobById = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id).populate('postedBy', 'fullName email');
    if (!job) return res.status(404).json({ message: "Job not found" });

    res.json(job);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch job", error: error.message });
  }
};

export const updateJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.jobId);
    if (!job) {
      return res.status(404).json({ 
        success: false,
        message: "Job not found" 
      });
    }

    // Handle file upload if present
    if (req.file) {
      try {
        // Delete old image from Cloudinary if exists
        if (job.companylogo) {
          try {
            const publicId = job.companylogo.split('/').slice(-2).join('/').split('.')[0];
            await cloudinary.uploader.destroy(publicId);
          } catch (cloudinaryError) {
            console.error('Cloudinary delete error:', cloudinaryError);
            // Continue even if deletion fails
          }
        }

        // Upload new image
        const result = await cloudinary.uploader.upload(req.file.path, {
          folder: "job_portal_profiles/images",
        });
        req.body.companylogo = result.secure_url;

        // Delete temporary file safely
        try {
          await unlinkAsync(req.file.path);
        } catch (unlinkError) {
          console.error('File unlink error:', unlinkError);
          // Continue even if unlink fails
        }
      } catch (uploadError) {
        console.error('Cloudinary upload error:', uploadError);
        return res.status(500).json({ 
          success: false,
          message: "Failed to upload company logo",
          error: uploadError.message 
        });
      }
    }

    // Update job fields
    const updates = Object.keys(req.body);
    updates.forEach(update => job[update] = req.body[update]);
    
    await job.save();

    res.status(200).json({ 
      success: true,
      message: "Job updated successfully", 
      job 
    });
  } catch (error) {
    console.error('Update job error:', error);
    res.status(500).json({ 
      success: false,
      message: "Failed to update job",
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

export const deleteJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: "Job not found" });

    // Delete associated image from Cloudinary if exists
    if (job.companylogo) {
      try {
        const publicId = job.companylogo.split('/').slice(-2).join('/').split('.')[0];
        await cloudinary.uploader.destroy(publicId);
      } catch (cloudinaryError) {
        console.error('Cloudinary delete error:', cloudinaryError);
        // Continue with job deletion even if image deletion fails
      }
    }

    await job.deleteOne();
    res.json({ message: "Job deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete job", error: error.message });
  }
};

export const searchJob = async (req, res) => {
  try {
    console.log("Search Key:", req.params.key);

    const result = await Job.aggregate([
      {
        $search: {
          index: "default",
          text: {
            query: req.params.key,
            path: {
              wildcard: "*"
            }
          }
        }
      }
    ]);

    console.log("Search Result:", result);

    if (!result || result.length === 0) {
      return res.status(404).json({ message: "No jobs found" });
    }

    res.status(200).json(result);
  } catch (error) {
    console.error("Search Job Error:", error);
    res.status(500).json({ error: "Failed to search jobs", details: error.message });
  }
}

export const getJobsByRecruiter = async (req, res) => {
  try {
    const recruiterId = req.params.recruiterId;
    const jobs = await Job.find({ postedBy: recruiterId }).populate('postedBy', 'fullName email');

    if (!jobs || jobs.length === 0) {
      return res.status(404).json({ message: "No jobs found for this recruiter" });
    }

    res.status(200).json(jobs);
  } catch (error) {
    console.error("Error fetching jobs by recruiter:", error);
    res.status(500).json({ message: "Failed to fetch jobs", error: error.message });
  }
};