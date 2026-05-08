const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const cloudinary = require('cloudinary').v2;

const app = express();

// --- CLOUDINARY CONFIGURATION ---
cloudinary.config({ 
  cloud_name: 'daowdacyp', 
  api_key: '134229375264811', 
  api_secret: 'TBdwhj1S6VKh5noMWGhBLGRxnXE' 
});

// --- MIDDLEWARE ---
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname))); 

// 1. Get the URI from Render's environment settings
const mongoURI = process.env.MONGO_URI;

// 2. The Final Connection Logic
mongoose.connect(mongoURI)
    .then(() => console.log("Edu-K Brain connected to CLOUD! 🧠☁️"))
    .catch(err => {
        console.error("🛑 CLOUD CONNECTION FAILED!");
        console.error("Check if your password in Render has special characters.");
        console.error(err);
    });




// --- USER MODEL ---
const UserSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    birthday: String,
    stars: { type: Number, default: 0 },
    resetCode: String,
    country: { type: String, default: "Earth 🌍" },
    profilePhoto: { type: String, default: "" },
    visitCount: { type: Number, default: 1 },
    unlockedStories: [String],
    portfolio: { type: Array, default: [] }, 
    resetExpires: Date,
    spellingScore: { type: Number, default: 0 },
    mathLevel: { type: Number, default: 1 }, 
    failedABC: { type: Number, default: 0 },  
    failed123: { type: Number, default: 0 },  
    lastActive: { type: Date, default: Date.now } 
});

const User = mongoose.model('User', UserSchema);

// --- THE ROUTES (Unified under Router) ---
const router = express.Router();

// A. AUTHENTICATION
router.post('/register', async (req, res) => {
    try {
        const { name, email, password, birthday } = req.body;
        const hashedPassword = await bcrypt.hash(password, 10);
        await new User({ 
            name, 
            email: email.toLowerCase(), 
            password: hashedPassword, 
            birthday 
        }).save();
        res.status(201).json({ message: "Welcome! ✍️" });
    } catch (err) { res.status(400).json({ error: "Email exists! 🛑" }); }
});

router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email: email.toLowerCase() });
        if (user && await bcrypt.compare(password, user.password)) {
            user.visitCount += 1;
            user.lastActive = Date.now();
            await user.save();
            const token = jwt.sign({ id: user._id }, 'EDU_K_SECRET_KEY');
            res.json({ 
                token, name: user.name, email: user.email, 
                stars: user.stars, photo: user.profilePhoto, visits: user.visitCount 
            });
        } else { 
            res.status(400).json({ error: "Wrong details! 🕵️‍♂️" }); 
        }
    } catch (err) { res.status(500).json({ error: "Login failed" }); }
});

router.post('/save-explorer-progress', async (req, res) => {
    try {
        const { email, spellingScore, mathLevel, unlockedStories } = req.body;
        const updateData = {};
        if (spellingScore !== undefined) updateData.spellingScore = spellingScore;
        if (mathLevel !== undefined) updateData.mathLevel = mathLevel;
        if (unlockedStories !== undefined) updateData.unlockedStories = unlockedStories;

        const user = await User.findOneAndUpdate(
            { email: email.toLowerCase() },
            { $set: updateData },
            { new: true }
        );
        res.json({ message: "Success", count: user.unlockedStories.length });
    } catch (err) { res.status(500).send("Error"); }
});

// C. PORTFOLIO & WRITING
router.post('/user/save-writing', async (req, res) => {
    const { email, entry } = req.body;
    try {
        const user = await User.findOneAndUpdate(
            { email: email.toLowerCase() },
            { $push: { portfolio: entry } }, 
            { new: true }
        );
        res.json({ success: true, portfolio: user.portfolio });
    } catch (err) { res.status(500).json({ message: "Error saving to cloud" }); }
});

router.post('/delete-essay', async (req, res) => {
    try {
        const { email, essayTitle } = req.body;
        const user = await User.findOneAndUpdate(
            { email: email.toLowerCase() },
            { $pull: { unlockedStories: essayTitle } }, 
            { new: true }
        );
        res.json({ message: "Essay deleted!", count: user.unlockedStories.length });
    } catch (err) { res.status(500).json({ error: "Delete failed" }); }
});

router.put('/sync-stars', async (req, res) => {
    try {
        const { email, stars } = req.body;
        const user = await User.findOneAndUpdate(
            { email: email.toLowerCase() },
            { $set: { stars: Number(stars) } },
            { returnDocument: 'after' }
        );
        if (!user) return res.status(404).json({ error: "User not found" });
        res.json({ message: "Stars synced!", stars: user.stars });
    } catch (err) {
        res.status(500).json({ error: "Sync failed" });
    }
});

// MUST use router.get and MUST NOT have /api in the string
router.get('/hall-of-fame', async (req, res) => {
    try {
        const champions = await User.find({})
            .sort({ stars: -1 })
            .limit(10)
            .select('name stars profilePhoto')
            .lean();

        res.json(champions);
    } catch (err) {
        console.error("Hall of Fame DB Error:", err);
        res.status(500).json({ error: "Server Error" });
    }
});


router.get('/global-stats/:email', async (req, res) => {
    try {
        const email = req.params.email.toLowerCase();
        const user = await User.findOne({ email });

        if (!user) return res.status(404).json({ error: "User not found" });

        // Get Top 10 for the leaderboard
        const topPlayers = await User.find({})
            .sort({ stars: -1 })
            .limit(10)
            .select('name stars profilePhoto spellingScore mathLevel')
            .lean(); 

        res.json({
             child: {
                name: user.name,
                stars: user.stars,
                failedABC: user.failedABC || 0,
                failed123: user.failed123 || 0,
                visitCount: user.visitCount || 0,
                spellingScore: user.spellingScore || 0, 
                mathLevel: user.mathLevel || 1         
            }, 
            leaderboard: topPlayers 
        });
    } catch (err) { 
        console.error("Global Stats Error:", err);
        res.status(500).json({ error: "Leaderboard Error" }); 
    }
});

// E. PROFILE & PASSWORD
router.put('/update-profile', async (req, res) => {
    try {
        const { email, country, birthday, photoUrl } = req.body;
        await User.findOneAndUpdate({ email: email.toLowerCase() }, { country, birthday, profilePhoto: photoUrl });
        res.json({ message: "Success!" });
    } catch (err) { res.status(500).json({ error: "Update failed" }); }
});

router.post('/forgot-password', async (req, res) => {
    try {
        const email = req.body.email.toLowerCase();
        const user = await User.findOne({ email });
        if (!user) return res.status(404).json({ error: "Email not found!" });
        const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
        user.resetCode = resetCode;
        user.resetExpires = Date.now() + 600000;
        await user.save();
        let transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: 'thedonaldlouis1000@gmail.com', pass: 'wtbqclqekyhunusv' }, tls: { rejectUnauthorized: false } });
        await transporter.sendMail({ from: '"Edu-K Support 🛡️" <thedonaldlouis1000@gmail.com>', to: email, subject: "Your Secret Edu-K Code: " + resetCode, html: `<h2>Recovery Code: ${resetCode}</h2>` });
        res.json({ message: "Code sent!" });
    } catch (err) { res.status(500).json({ error: "Email failed" }); }
});

router.post('/reset-password', async (req, res) => {
    const { email, code, newPassword } = req.body;
    try {
        const user = await User.findOne({ email: email.toLowerCase(), resetCode: code, resetExpires: { $gt: Date.now() } });
        if (!user) return res.status(400).json({ error: "Code invalid or expired!" });
        user.password = await bcrypt.hash(newPassword, 10); 
        user.resetCode = null; 
        user.resetExpires = null; 
        await user.save();
        res.json({ message: "Password updated!" });
    } catch (err) { res.status(500).json({ error: "Reset failed" }); }
});

// --- FINAL APP SETUP ---
app.use('/api', router); // All routes now live under /api
app.listen(3000, () => console.log("Edu-k Brain Live on Port 3000! 🚀"));
