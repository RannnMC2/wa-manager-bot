const {
    getUser,
    addCoin
} = require("../database/database");

const games = new Map();
const cooldowns = new Map();

function cooldown(id, cmd, seconds) {
    const key = id + ":" + cmd;
    const last = cooldowns.get(key) || 0;
    const left = seconds * 1000 - (Date.now() - last);

    if (left > 0) return Math.ceil(left / 1000);

    cooldowns.set(key, Date.now());
    return 0;
}

function text(msg) {
    return (
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        ""
    );
}

async function commandHandler(sock, msg) {
    if (!msg.message || msg.key.fromMe) return false;

    const jid = msg.key.remoteJid;
    const sender = msg.key.participant || jid;
    const name = msg.pushName || "User";

    const body = text(msg).trim();

    if (!body.startsWith(".")) return false;

    const parts = body.slice(1).trim().split(/\s+/);
    const cmd = (parts.shift() || "").toLowerCase();
    const input = parts.join(" ");

    await getUser(sender, name);

    // =========================
    // USER
    // =========================

    if (cmd === "profile") {
        const u = await getUser(sender, name);

        await sock.sendMessage(jid, {
            text:
`👤 PROFILE

Nama: ${u.name}
💰 Coin: ${u.coin}
⭐ XP: ${u.xp}
🎖️ Level: ${u.level}
⚡ Energy: ${u.energy}`
        });
        return true;
    }

    if (cmd === "balance" || cmd === "coin") {
        const u = await getUser(sender, name);

        await sock.sendMessage(jid, {
            text: `💰 Coin kamu: ${u.coin}`
        });
        return true;
    }

    if (cmd === "level") {
        const u = await getUser(sender, name);

        await sock.sendMessage(jid, {
            text:
`🎖️ LEVEL

Level: ${u.level}
XP: ${u.xp}`
        });
        return true;
    }

    if (cmd === "xp") {
        const u = await getUser(sender, name);

        await sock.sendMessage(jid, {
            text: `⭐ XP kamu: ${u.xp}`
        });
        return true;
    }

    if (cmd === "stats") {
        const u = await getUser(sender, name);

        await sock.sendMessage(jid, {
            text:
`📊 STATISTIK

👤 ${u.name}
💰 ${u.coin}
⭐ ${u.xp} XP
🎖️ Level ${u.level}
⚡ ${u.energy} Energy`
        });
        return true;
    }

    if (cmd === "setname") {
        if (!input) {
            await sock.sendMessage(jid, {
                text: "Contoh: .setname Aertherly"
            });
            return true;
        }

        const db = await require("../database/database").getDB();

        db.run(
            "UPDATE users SET name = ? WHERE id = ?",
            [input, sender]
        );

        require("../database/database").saveDB(db);

        await sock.sendMessage(jid, {
            text: `✅ Nama diubah menjadi ${input}`
        });
        return true;
    }

    if (cmd === "inventory") {
        await sock.sendMessage(jid, {
            text:
`🎒 INVENTORY

📦 Starter Item
💰 Coin
⭐ XP

Sistem item akan kita kembangkan.`
        });
        return true;
    }

    if (cmd === "achievement") {
        const u = await getUser(sender, name);
        const achievements = [];

        if (u.level >= 2)
            achievements.push("⭐ Level 2");

        if (u.coin >= 1000)
            achievements.push("💰 Coin Collector");

        if (u.xp >= 500)
            achievements.push("🔥 XP Hunter");

        await sock.sendMessage(jid, {
            text:
`🏆 ACHIEVEMENT

${achievements.length
    ? achievements.join("\n")
    : "🔒 Belum ada achievement"}`
        });
        return true;
    }

    // =========================
    // ECONOMY
    // =========================

    if (cmd === "daily") {
        const left = cooldown(sender, "daily", 86400);

        if (left) {
            await sock.sendMessage(jid, {
                text: `⏳ Daily tersedia lagi dalam ${Math.ceil(left / 3600)} jam.`
            });
            return true;
        }

        const reward =
            Math.floor(Math.random() * 101) + 100;

        await addCoin(sender, reward);

        await sock.sendMessage(jid, {
            text:
`🎁 DAILY REWARD

💰 +${reward} Coin
⭐ +5 XP`
        });
        return true;
    }

    if (cmd === "work") {
        const left = cooldown(sender, "work", 30);

        if (left) {
            await sock.sendMessage(jid, {
                text: `⏳ Tunggu ${left} detik lagi.`
            });
            return true;
        }

        const reward =
            Math.floor(Math.random() * 101) + 50;

        await addCoin(sender, reward);

        await sock.sendMessage(jid, {
            text:
`💼 WORK

💰 +${reward} Coin`
        });
        return true;
    }

    if (cmd === "give") {
        const mentioned =
            msg.message?.extendedTextMessage
            ?.contextInfo?.mentionedJid || [];

        const amount =
            Number(parts.find(x => /^\d+$/.test(x)));

        if (!mentioned.length || !amount) {
            await sock.sendMessage(jid, {
                text: "Contoh: .give @user 100"
            });
            return true;
        }

        const u = await getUser(sender, name);

        if (u.coin < amount) {
            await sock.sendMessage(jid, {
                text: "❌ Coin kamu tidak cukup."
            });
            return true;
        }

        await addCoin(sender, -amount);
        await addCoin(mentioned[0], amount);

        await sock.sendMessage(jid, {
            text: `💸 Berhasil mengirim ${amount} Coin.`
        });
        return true;
    }

    if (cmd === "quest") {
        await addCoin(sender, 25);

        await sock.sendMessage(jid, {
            text:
`📜 QUEST

Selesaikan satu aktivitas positif hari ini.

🎁 Reward:
💰 +25 Coin`
        });
        return true;
    }

    // =========================
    // GAME
    // =========================

    if (cmd === "tebakangka") {
        if (!input) {
            const answer =
                Math.floor(Math.random() * 10) + 1;

            games.set(sender, {
                type: "angka",
                answer
            });

            await sock.sendMessage(jid, {
                text:
`🎯 TEBAK ANGKA

Aku memilih angka 1-10.
Balas:
.tebakangka 5`
            });

            return true;
        }

        const game = games.get(sender);

        if (!game || game.type !== "angka") {
            await sock.sendMessage(jid, {
                text: "Mulai dulu dengan .tebakangka"
            });
            return true;
        }

        const guess = Number(input);

        if (guess === game.answer) {
            games.delete(sender);
            await addCoin(sender, 50);

            await sock.sendMessage(jid, {
                text: "🎉 BENAR!\n💰 +50 Coin"
            });
        } else {
            await sock.sendMessage(jid, {
                text:
                guess < game.answer
                    ? "❌ Terlalu kecil!"
                    : "❌ Terlalu besar!"
            });
        }

        return true;
    }

    if (cmd === "dadu") {
        const result =
            Math.floor(Math.random() * 6) + 1;

        await sock.sendMessage(jid, {
            text: `🎲 Dadu mendapatkan angka ${result}`
        });
        return true;
    }

    if (cmd === "pilih") {
        const choices = input
            .split("|")
            .map(x => x.trim())
            .filter(Boolean);

        if (choices.length < 2) {
            await sock.sendMessage(jid, {
                text:
                "Contoh: .pilih nasi | mie"
            });
            return true;
        }

        const result =
            choices[
                Math.floor(
                    Math.random() * choices.length
                )
            ];

        await sock.sendMessage(jid, {
            text: `🎯 Pilihan bot:\n\n${result}`
        });
        return true;
    }

    // =========================
    // TOOLS
    // =========================

    if (cmd === "upper") {
        await sock.sendMessage(jid, {
            text: input.toUpperCase()
        });
        return true;
    }

    if (cmd === "lower") {
        await sock.sendMessage(jid, {
            text: input.toLowerCase()
        });
        return true;
    }

    if (cmd === "reverse") {
        await sock.sendMessage(jid, {
            text: input.split("").reverse().join("")
        });
        return true;
    }

    if (cmd === "count") {
        await sock.sendMessage(jid, {
            text: `🔢 Jumlah karakter: ${input.length}`
        });
        return true;
    }

    if (cmd === "fakta") {
        const facts = [
            "Gurita memiliki tiga jantung.",
            "Matahari adalah sebuah bintang.",
            "Air menutupi sebagian besar permukaan Bumi.",
            "Lebah menggunakan gerakan untuk berkomunikasi."
        ];

        await sock.sendMessage(jid, {
            text:
`💡 FAKTA

${facts[
    Math.floor(Math.random() * facts.length)
]}`
        });
        return true;
    }

    if (cmd === "joke") {
        await sock.sendMessage(jid, {
            text:
"😂 Kenapa buku matematika sedih? Karena banyak masalah."
        });
        return true;
    }

    if (cmd === "motivasi") {
        await sock.sendMessage(jid, {
            text:
"🔥 Pelan-pelan nggak masalah. Yang penting terus maju!"
        });
        return true;
    }

    if (cmd === "quote") {
        await sock.sendMessage(jid, {
            text:
"💭 Proses kecil yang konsisten bisa menghasilkan perubahan besar."
        });
        return true;
    }

    if (cmd === "echo") {
        await sock.sendMessage(jid, {
            text: input || "Echo kosong 😭"
        });
        return true;
    }

    return false;
}

module.exports = commandHandler;
