const initSqlJs = require("sql.js");
const fs = require("fs");

const DB_FILE = "bot.db";

async function getDB() {
    const SQL = await initSqlJs();

    let db;

    if (fs.existsSync(DB_FILE)) {
        db = new SQL.Database(fs.readFileSync(DB_FILE));
    } else {
        db = new SQL.Database();
    }

    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT,
            coin INTEGER DEFAULT 1000,
            xp INTEGER DEFAULT 0,
            level INTEGER DEFAULT 1,
            energy INTEGER DEFAULT 100
        )
    `);

    return db;
}

function saveDB(db) {
    const data = db.export();
    fs.writeFileSync(DB_FILE, Buffer.from(data));
}

async function getUser(id, name = "User") {
    const db = await getDB();

    const result = db.exec(
        "SELECT * FROM users WHERE id = ?",
        [id]
    );

    if (result.length === 0) {
        db.run(
            "INSERT INTO users (id, name) VALUES (?, ?)",
            [id, name]
        );

        saveDB(db);
    }

    const result2 = db.exec(
        "SELECT * FROM users WHERE id = ?",
        [id]
    );

    const columns = result2[0].columns;
    const values = result2[0].values[0];

    const data = {};

    columns.forEach((column, i) => {
        data[column] = values[i];
    });

    return data;
}

async function addCoin(id, amount) {
    const db = await getDB();

    db.run(
        "UPDATE users SET coin = coin + ? WHERE id = ?",
        [amount, id]
    );

    saveDB(db);
}

module.exports = {
    getDB,
    saveDB,
    getUser,
    addCoin
};
