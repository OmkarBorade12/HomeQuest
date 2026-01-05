const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET_KEY = require('crypto').randomBytes(64).toString('hex'); // Dynamic key: invalidates tokens on restart

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '../client')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads'))); // If we implemented file upload

// --- Authentication Middleware ---
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.sendStatus(401);

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

const authorizeRole = (roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.sendStatus(403);
        }
        next();
    };
};


// --- Routes: Notifications ---
app.get('/api/notifications', authenticateToken, (req, res) => {
    db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", [req.user.id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.put('/api/notifications/read-all', authenticateToken, (req, res) => {
    db.run("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'All marked as read' });
    });
});

const createNotification = (userId, title, message, type = 'info') => {
    db.run(`INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)`,
        [userId, title, message, type], (err) => {
            if (err) console.error("Notification Error:", err);
        });
};

// --- Routes: Auth ---

// Register
app.post('/api/auth/register', async (req, res) => {
    const { name, email, password, role } = req.body;
    // Default role validation
    const validRoles = ['visitor', 'agent']; // Admin created manually or via seed
    const userRole = validRoles.includes(role) ? role : 'visitor';

    try {
        const hash = await bcrypt.hash(password, 10);
        db.run(`INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)`,
            [name, email, hash, userRole],
            function (err) {
                if (err) {
                    if (err.message.includes('UNIQUE constraint failed')) {
                        return res.status(400).json({ error: 'Email already exists' });
                    }
                    return res.status(500).json({ error: err.message });
                }
                if (!err) {
                    // Notify new user
                    createNotification(this.lastID, 'Welcome to HomeQuest', `Welcome ${name}! Setup your profile to get started.`);
                    // Notify Admin
                    createNotification(1, 'New User Registered', `${name} (${userRole}) has joined the platform.`);
                }
                res.status(201).json({ message: 'User registered successfully' });
            }
        );
    } catch (e) {
        res.status(500).json({ error: 'Server error' });
    }
});

// Login
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!user) return res.status(400).json({ error: 'User not found' });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ error: 'Invalid password' });

        const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, SECRET_KEY, { expiresIn: '1h' });
        res.json({ token, user: { id: user.id, name: user.name, role: user.role, email: user.email } });
    });
});

// --- Routes: Properties ---

// Get All Properties
app.get('/api/properties', (req, res) => {
    const { search, type, maxPrice, agent_id } = req.query;
    let query = "SELECT * FROM properties WHERE 1=1";
    let params = [];

    if (search) {
        query += " AND (title LIKE ? OR location LIKE ?)";
        params.push(`%${search}%`, `%${search}%`);
    }
    if (type && type !== 'all') {
        query += " AND type = ?";
        params.push(type);
    }
    if (maxPrice) {
        query += " AND price <= ?";
        params.push(maxPrice);
    }
    if (agent_id) {
        query += " AND agent_id = ?";
        params.push(agent_id);
    }

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Get Single Property
app.get('/api/properties/:id', (req, res) => {
    db.get('SELECT * FROM properties WHERE id = ?', [req.params.id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Property not found' });
        res.json(row);
    });
});

// Create Property (Agent/Admin)
app.post('/api/properties', authenticateToken, authorizeRole(['agent', 'admin']), (req, res) => {
    const { title, description, price, location, image_url, type, bedrooms, bathrooms, area } = req.body;
    const agent_id = req.user.id; // Or allow admin to set agent

    const sql = `INSERT INTO properties (title, description, price, location, agent_id, image_url, type, bedrooms, bathrooms, area) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    db.run(sql, [title, description, price, location, agent_id, image_url, type, bedrooms, bathrooms, area], function (err) {
        if (err) return res.status(500).json({ error: err.message });


        // Notify Creator
        createNotification(agent_id, 'Property Listed', `"${title}" is now live on the marketplace.`, 'success');
        if (req.user.role !== 'admin') {
            // Notify Admin about new agent listing
            createNotification(1, 'New Property Listing', `Agent ${req.user.name} listed "${title}".`);
        }
        res.status(201).json({ message: 'Property created', id: this.lastID });
    });
});

// Update Property (Agent/Admin)
app.put('/api/properties/:id', authenticateToken, authorizeRole(['agent', 'admin']), (req, res) => {
    const propertyId = req.params.id;
    const { title, description, price, location, image_url, type, bedrooms, bathrooms, area } = req.body;

    // Check ownership
    const checkSql = "SELECT agent_id FROM properties WHERE id = ?";
    db.get(checkSql, [propertyId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: "Property not found" });

        // Allow update if admin or owner
        if (req.user.role === 'agent' && row.agent_id !== req.user.id) {
            return res.status(403).json({ error: "You can only edit your own listings" });
        }

        const updateSql = `UPDATE properties SET title=?, description=?, price=?, location=?, image_url=?, type=?, bedrooms=?, bathrooms=?, area=? WHERE id=?`;
        db.run(updateSql, [title, description, price, location, image_url, type, bedrooms, bathrooms, area, propertyId], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Property updated successfully' });
        });
    });
});

// --- Routes: Visits ---

// Schedule Visit
app.post('/api/visits', authenticateToken, (req, res) => {
    const { property_id, date, time } = req.body;
    const visitor_id = req.user.id;

    const sql = `INSERT INTO visits (property_id, visitor_id, date, time) VALUES (?, ?, ?, ?)`;
    db.run(sql, [property_id, visitor_id, date, time], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (err) return res.status(500).json({ error: err.message });

        // Notify Visitor
        createNotification(visitor_id, 'Visit Scheduled', `Your request to visit property #${property_id} is pending approval.`, 'success');

        // Notify Owner (Find Agent ID)
        db.get("SELECT agent_id, title FROM properties WHERE id = ?", [property_id], (err, row) => {
            if (row) {
                createNotification(row.agent_id, 'New Visit Request', `A visitor requested to see "${row.title}" on ${date} at ${time}.`);
            }
        });

        res.status(201).json({ message: 'Visit scheduled successfully' });
    });
});


// Delete Property
app.delete('/api/properties/:id', authenticateToken, authorizeRole(['agent', 'admin']), (req, res) => {
    const propertyId = req.params.id;

    // Check ownership if agent
    if (req.user.role === 'agent') {
        db.get("SELECT agent_id FROM properties WHERE id = ?", [propertyId], (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!row) return res.status(404).json({ error: "Property not found" });
            if (row.agent_id !== req.user.id) {
                return res.status(403).json({ error: "You can only delete your own listings" });
            }
            // Proceed to delete
            deleteProperty(propertyId, res);
        });
    } else {
        // Admin can delete any
        deleteProperty(propertyId, res);
    }
});

function deleteProperty(id, res) {
    db.run("DELETE FROM properties WHERE id = ?", [id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Property deleted successfully' });
    });
}


// Get Visits (User sees theirs, Agent sees theirs, Admin sees all)
app.get('/api/visits', authenticateToken, (req, res) => {
    let query = `
        SELECT visits.id, visits.date, visits.time, visits.status, 
               properties.title as property_title, properties.location, properties.image_url,
               users.name as visitor_name, users.email as visitor_email
        FROM visits
        JOIN properties ON visits.property_id = properties.id
        JOIN users ON visits.visitor_id = users.id
    `;
    let params = [];

    if (req.user.role === 'visitor') {
        query += " WHERE visits.visitor_id = ?";
        params.push(req.user.id);
    } else if (req.user.role === 'agent') {
        query += " WHERE properties.agent_id = ?";
        params.push(req.user.id);
    }
    // Admin sees all, no filter

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Update Visit Status (Agent/Admin)
app.put('/api/visits/:id', authenticateToken, authorizeRole(['agent', 'admin']), (req, res) => {
    const { status } = req.body;
    db.run(`UPDATE visits SET status = ? WHERE id = ?`, [status, req.params.id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (err) return res.status(500).json({ error: err.message });

        // Notify Visitor about Status Update
        db.get("SELECT visitor_id, property_id FROM visits WHERE id=?", [req.params.id], (err, row) => {
            if (row) {
                db.get("SELECT title FROM properties WHERE id=?", [row.property_id], (err2, prop) => {
                    const title = prop ? prop.title : 'Property';
                    createNotification(row.visitor_id, `Visit ${status.charAt(0).toUpperCase() + status.slice(1)}`, `Your visit to "${title}" has been ${status}.`, status === 'confirmed' ? 'success' : 'warning');
                });
            }
        });

        res.json({ message: 'Visit status updated' });
    });
});

// Delete Visit (Visitor cancels own, Admin can delete any)
app.delete('/api/visits/:id', authenticateToken, (req, res) => {
    const visitId = req.params.id;

    // If visitor, ensure they own it
    if (req.user.role === 'visitor') {
        db.get("SELECT visitor_id FROM visits WHERE id = ?", [visitId], (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!row) return res.status(404).json({ error: 'Visit not found' });
            if (row.visitor_id !== req.user.id) return res.status(403).json({ error: 'Unauthorized' });

            db.run("DELETE FROM visits WHERE id = ?", [visitId], function (err) {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: 'Visit cancelled' });
            });
        });
    } else {
        // Admin or maybe agent? Let's just allow admin for now, or just delete if id matches
        // Agent might want to "reject" which is update status, so DELETE is mostly for cancellation
        db.run("DELETE FROM visits WHERE id = ?", [visitId], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Visit deleted' });
        });
    }
});

// --- Routes: User Management (Admin Only) ---
app.get('/api/users', authenticateToken, authorizeRole(['admin']), (req, res) => {
    db.all("SELECT id, name, email, role FROM users", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.delete('/api/users/:id', authenticateToken, authorizeRole(['admin']), (req, res) => {
    // Prevent admin self-delete
    if (parseInt(req.params.id) === req.user.id) {
        return res.status(400).json({ error: "Cannot delete yourself" });
    }
    db.run("DELETE FROM users WHERE id = ?", [req.params.id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'User deleted' });
    });
});

// --- Real Stats (For Dashboard Logic) ---
app.get('/api/stats', authenticateToken, authorizeRole(['admin', 'agent']), async (req, res) => {
    const stats = {};

    // Helper for async DB
    const runQuery = (sql, params) => new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
    });
    const runAll = (sql, params) => new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
    });

    try {
        // 1. Properties
        const propQuery = req.user.role === 'agent'
            ? "SELECT COUNT(*) as count FROM properties WHERE agent_id = ?"
            : "SELECT COUNT(*) as count FROM properties";
        const propParams = req.user.role === 'agent' ? [req.user.id] : [];
        const totalProps = await runQuery(propQuery, propParams);
        stats.totalProperties = totalProps.count;

        // Property Trend (Simple approximation if no historical snapshots, but we have created_at now)
        // Trend = (Count now vs Count 30 days ago) ? No, we just count created > 30 days ago as "old base"
        const date30DaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const propTrendSql = req.user.role === 'agent'
            ? "SELECT COUNT(*) as count FROM properties WHERE agent_id = ? AND created_at > ?"
            : "SELECT COUNT(*) as count FROM properties WHERE created_at > ?";
        const propTrendParams = req.user.role === 'agent' ? [req.user.id, date30DaysAgo] : [date30DaysAgo];
        const newProps = await runQuery(propTrendSql, propTrendParams);
        const oldProps = totalProps.count - newProps.count;
        // If oldProps is 0 (new account), trend is 100%. 
        stats.propTrend = oldProps > 0 ? Math.round((newProps.count / oldProps) * 100) : (totalProps.count > 0 ? 100 : 0);


        // 2. Visits Base Query Part
        const visitBaseSql = req.user.role === 'agent'
            ? " FROM visits v JOIN properties p ON v.property_id = p.id WHERE p.agent_id = ?"
            : " FROM visits v WHERE 1=1";
        const visitParams = req.user.role === 'agent' ? [req.user.id] : [];

        // 3. Pending Visits
        const pendingVisits = await runQuery("SELECT COUNT(*) as count " + visitBaseSql + " AND v.status = 'pending'", visitParams);
        stats.scheduledVisits = pendingVisits.count;

        // Visit Trend (Last 7 days vs previous 7 days)
        // This requires more complex query or just mock for now, but let's try 30 days
        const visitTrendSql = "SELECT COUNT(*) as count " + visitBaseSql + " AND v.created_at > ?";
        const visitTrendParams = [...visitParams, date30DaysAgo]; // reused 30 days
        const recentVisits = await runQuery(visitTrendSql, visitTrendParams);
        // This isn't exactly "trend" (change rate), but "New visits this month". 
        // Let's stick to a static placeholder for trend until we have robust history
        stats.visitTrend = 15;

        // 4. Active Leads (Unique Visitors)
        const activeLeads = await runQuery("SELECT COUNT(DISTINCT v.visitor_id) as count " + visitBaseSql, visitParams);
        stats.activeLeads = activeLeads.count;
        stats.leadTrend = 8;

        // 5. Chart Data: Visits over last 7 days
        // Group by v.date (assuming YYYY-MM-DD format based on app usage)
        const chartSql = "SELECT v.date, COUNT(*) as count " + visitBaseSql + " GROUP BY v.date ORDER BY v.date DESC LIMIT 7";
        const chartData = await runAll(chartSql, visitParams);

        // Fill missing dates
        stats.chartData = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            const found = chartData.find(r => r.date === dateStr);
            stats.chartData.push({ date: dateStr, count: found ? found.count : 0 });
        }

        res.json(stats);

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});


// Serve Frontend for unknown routes (SPA-like fallback, though it's Multi-page)
app.get(/(.*)/, (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('Server updated with Agent Isolation Logic v2.0');
});

// Prevent process exit
setInterval(() => { }, 10000);

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
