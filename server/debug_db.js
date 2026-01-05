const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, '../database/homequest.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    console.log("--- DEBUG DB ---");

    db.all("SELECT * FROM users", (err, rows) => {
        console.log("Users:", rows ? rows.length : 0);
        if (rows) rows.forEach(u => console.log(` - ${u.id}: ${u.name} (${u.role})`));
    });

    db.all("SELECT * FROM properties", (err, rows) => {
        console.log("Properties:", rows ? rows.length : 0);
        if (rows && rows.length > 0) console.log(` - Sample: AgentID=${rows[0].agent_id}`);
    });

    db.all("SELECT * FROM visits", (err, rows) => {
        console.log("Visits:", rows ? rows.length : 0);
        if (rows && rows.length > 0) console.log(` - Sample: Status=${rows[0].status}, VisitorID=${rows[0].visitor_id}`);
    });

    setTimeout(() => { console.log("Done"); }, 1000);
});
