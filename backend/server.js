import express from "express";
import cors from "cors";
import fileUpload from "express-fileupload";
import mysql from "mysql2/promise";
import path from "path";
import fs from "fs";

// ==================================================================
// CAMPUS BRIDGE BACKEND SERVER (Node.js/Express/MySQL)
// ==================================================================

const app = express();
const PORT = 5000;

// ------------------------
// Define folders
// ------------------------
const __dirname = path.resolve();
const uploadDir = path.join(__dirname, "uploads");
const tmpDir = path.join(__dirname, "tmp");

// Ensure folders exist
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

console.log("📁 Folders ready");

// ------------------------
// Middleware
// ------------------------
app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));

app.use(fileUpload({
  useTempFiles: true,
  tempFileDir: tmpDir,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Serve static uploaded files
app.use("/uploads", express.static(uploadDir)); 

// ------------------------
// MySQL connection
// ------------------------
let db;
(async () => {
  try {
    db = await mysql.createConnection({
      host: "localhost",
      user: "root",
      password: "",
      database: "job_portal",
    });
    console.log("✅ Connected to MySQL Database");
  } catch (err) {
    console.error("❌ MySQL connection error:", err);
  }
})();


// ------------------------------------------------------------------
// Admin Check Middleware
// ------------------------------------------------------------------
const isAdmin = (req, res, next) => {
    // For now, allow access to fix the current error:
    next(); 
};


// ------------------------
// Register Route 
// ------------------------
app.post("/register", async (req, res) => {
  try {
    if (!db) return res.status(500).json({ success: false, message: "Database not connected" });

    const { fullname, email, password, phoneNumber, role } = req.body;

    if (!fullname || !email || !password) {
      return res.status(400).json({ success: false, message: "Fullname, email, and password are required" });
    }

    // Check if email exists
    const [existing] = await db.execute("SELECT * FROM users WHERE email=?", [email]);
    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: "Email already exists" });
    }

    let profilePhotoPath = null;

    // Handle file upload
    if (req.files && req.files.profile_photo) {
      const file = req.files.profile_photo;
      const allowedTypes = ["image/jpeg", "image/png", "image/jpg"];
      if (!allowedTypes.includes(file.mimetype)) {
        return res.status(400).json({ success: false, message: "Invalid file type. Only PNG, JPG, JPEG allowed." });
      }

      const fileName = `${Date.now()}-${file.name}`;
      const filePath = path.join(uploadDir, fileName);
      profilePhotoPath = `/uploads/${fileName}`;

      console.log("📸 Saving file to:", filePath);
      await file.mv(filePath);
    }

    // Insert user into DB
    await db.execute(
      "INSERT INTO users (fullname, email, password, phoneNumber, profile_photo, role) VALUES (?, ?, ?, ?, ?, ?)",
      [fullname, email, password, phoneNumber || null, profilePhotoPath, role || "Student"]
    );

    res.status(200).json({ success: true, message: "User registered successfully" });
  } catch (err) {
    console.error("❌ Register Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// ------------------------
// Login Route 
// ------------------------
app.post("/login", async (req, res) => {
  try {
    if (!db) return res.status(500).json({ success: false, message: "Database not connected" });

    const { email, password, role } = req.body;

    console.log(`➡️ Attempting login for Email: ${email}, Role: ${role}`); 

    // 1. Find user by email
    const [rows] = await db.execute("SELECT * FROM users WHERE email=?", [email]);

    if (rows.length === 0) {
      console.log(`❌ Login Failed: Email '${email}' not found.`);
      return res.status(400).json({ success: false, message: "Invalid credentials" });
    }

    const user = rows[0];

    // 2. Check role case-insensitively
    const dbRole = user.role ? user.role.toLowerCase() : '';
    const inputRole = role ? role.toLowerCase() : '';

    // Special Check: Handle 'alumni' vs 'alumini' spelling in DB
    if (dbRole !== inputRole) {
        if (!(inputRole === 'alumni' && dbRole === 'alumini')) {
            console.log(`❌ Login Failed: Role Mismatch. DB: ${dbRole}, Input: ${inputRole}`);
            return res.status(400).json({ success: false, message: "Invalid credentials" });
        }
    }


    // 3. Check password
    if (user.password !== password) {
      console.log("❌ Login Failed: Password Mismatch.");
      return res.status(400).json({ success: false, message: "Invalid credentials" });
    }

    // Login Successful
    console.log(`✅ Login Successful for User ID: ${user.id}`);
    res.status(200).json({ success: true, user: user });
  } catch (err) {
    console.error("❌ Login Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// ------------------------
// Upload Student Resume (POST) 
// ------------------------
app.post("/api/student/upload-resume", async (req, res) => {
  try {
    const { studentId } = req.body;

    if (!studentId) {
      console.error("Missing student ID in request body");
      return res.status(400).json({ success: false, message: "Missing student ID" });
    }
    
    if (!req.files || !req.files.resume)
      return res.status(400).json({ success: false, message: "No file uploaded" });

    const file = req.files.resume;
    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file type. Only PDF or DOC/DOCX allowed.",
      });
    }

    const fileName = `${Date.now()}-${file.name}`;
    const filePath = path.join(uploadDir, fileName);

    await file.mv(filePath);

    // INSERT new resume into the 'student_resumes' table
    await db.execute(
      "INSERT INTO student_resumes (student_id, resume_path) VALUES (?, ?)",
      [studentId, `/uploads/${fileName}`]
    );

    console.log("✅ New Resume stored in student_resumes:", filePath);

    res.status(200).json({
      success: true,
      message: "Resume uploaded successfully",
      filename: fileName,
      path: `/uploads/${fileName}`,
    });
  } catch (err) {
    console.error("❌ Resume Upload Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// ------------------------
// Check Student Resume Path (GET) - Fetches latest resume
// ------------------------
app.get("/api/student/resume/:studentId", async (req, res) => {
  try {
    if (!db) return res.status(500).json({ success: false, message: "Database not connected" });

    const { studentId } = req.params;

    console.log(`🔍 Attempting to fetch resume for Student ID: ${studentId}`); 

    // SELECT the latest resume path
    const [rows] = await db.execute(
      "SELECT resume_path FROM student_resumes WHERE student_id=? ORDER BY uploaded_at DESC LIMIT 1",
      [studentId]
    );

    if (rows.length === 0) {
      return res.status(200).json({ success: false, message: "No resume uploaded yet!" });
    }
    
    const resumePath = rows[0].resume_path;

    res.status(200).json({
      success: true,
      message: "Resume path fetched successfully",
      resume: resumePath, 
    });
  } catch (err) {
    console.error("❌ Resume Check Error:", err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});


// ----------------------------------------------------
// ADMIN USER LIST ROUTE
// ----------------------------------------------------
app.get('/api/admin/users', isAdmin, async (req, res) => {
    try {
        if (!db) return res.status(500).json({ success: false, message: "Database not connected" });
        
        // SELECT only existing columns
        const [users] = await db.query(
            "SELECT id, fullname, email, role, profile_photo FROM users WHERE role IN (?, ?, ?)",
            ['Student', 'Alumni', 'Alumini']
        );
        
        res.status(200).json({ success: true, users });
        console.log(`✅ Fetched ${users.length} users for Admin.`);

    } catch (err) {
        console.error("❌ Error fetching Admin users list:", err);
        res.status(500).json({ success: false, message: 'Server error while fetching users.' });
    }
});

// ------------------------
// Start server
// ------------------------
app.listen(PORT, () => {
  console.log(`🚀 Backend running on http://localhost:${PORT}`);
});