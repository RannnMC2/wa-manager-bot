const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason
} = require("baileys");

const readline = require("readline");

const {
    getUser,
    addCoin
} = require("./database/database");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function question(text) {
    return new Promise(resolve => {
        rl.question(text, resolve);
    });
}

async function startBot() {

    const { state, saveCreds } =
        await useMultiFileAuthState("./session");

    const sock = makeWASocket({
        auth: state,

        // ❌ QR DIMATIKAN
        printQRInTerminal: false,

        markOnlineOnConnect: false
    });

    sock.ev.on("creds.update", saveCreds);

    // =====================================
    // PAIRING CODE
    // =====================================

    if (!state.creds.registered) {

        let phoneNumber = await question(
            "\n📱 Masukkan nomor WhatsApp\n" +
            "Contoh: 6281234567890\n\n" +
            "Nomor: "
        );

        phoneNumber = phoneNumber
            .replace(/\+/g, "")
            .replace(/\s/g, "")
            .replace(/-/g, "");

        if (!/^[0-9]+$/.test(phoneNumber)) {
            console.log("\n❌ Nomor tidak valid!");
            rl.close();
            process.exit(1);
        }

        console.log("\n⏳ Meminta pairing code...\n");

        // Tunggu socket mulai connecting
        await new Promise(resolve => setTimeout(resolve, 1500));

        try {

            const code =
                await sock.requestPairingCode(phoneNumber);

            console.log("╔══════════════════════════╗");
            console.log("║    🔗 PAIRING CODE       ║");
            console.log("╠══════════════════════════╣");
            console.log(`║       ${code}             ║`);
            console.log("╚══════════════════════════╝");

            console.log(
                "\n📱 Di WhatsApp:"
            );

            console.log(
                "WhatsApp → Setelan → Perangkat tertaut"
            );

            console.log(
                "→ Tautkan perangkat → Tautkan dengan nomor telepon"
            );

            console.log(
                "\nMasukkan kode di atas."
            );

        } catch (error) {

            console.log(
                "\n❌ Gagal mendapatkan pairing code."
            );

            console.error(error);

        }
    }

    // =====================================
    // STATUS KONEKSI
    // =====================================

    sock.ev.on(
        "connection.update",
        ({ connection, lastDisconnect }) => {

            if (connection === "open") {

                console.log("\n");
                console.log("╔══════════════════════════╗");
                console.log("║   🤖 BOT ONLINE!         ║");
                console.log("╚══════════════════════════╝");
                console.log("\nBot siap menerima command.");
            }

            if (connection === "close") {

                const shouldReconnect =
                    lastDisconnect?.error?.output?.statusCode !==
                    DisconnectReason.loggedOut;

                console.log(
                    "\n⚠️ WhatsApp terputus."
                );

                if (shouldReconnect) {

                    console.log(
                        "🔄 Menghubungkan kembali..."
                    );

                    startBot();

                } else {

                    console.log(
                        "❌ Akun sudah logout."
                    );
                }
            }
        }
    );

    // =====================================
    // MESSAGE HANDLER
    // =====================================

    sock.ev.on(
        "messages.upsert",
        async ({ messages }) => {

            const msg = messages[0];

            if (!msg?.message) return;
            if (msg.key.fromMe) return;

            const jid = msg.key.remoteJid;

            const text =
                msg.message.conversation ||
                msg.message.extendedTextMessage?.text ||
                "";

            if (!text.startsWith(".")) return;

            const args = text
                .trim()
                .split(/\s+/);

            const command =
                args[0].toLowerCase();

            const userId = jid;

            const name =
                msg.pushName || "User";

            // ==========================
            // PING
            // ==========================

            if (command === ".ping") {

                await sock.sendMessage(jid, {
                    text: "🏓 Pong!\nBot aktif!"
                });

            }

            // ==========================
            // MENU
            // ==========================

            else if (command === ".menu") {

                await sock.sendMessage(jid, {
                    text:
`╭━━━「 🤖 BOT MENU 」━━━╮
│
│ 👤 USER
│ .profile
│ .daily
│
│ 🎮 GAME
│ .tebakangka
│ .tebakkata
│ .kuis
│
│ 🤖 AI
│ .ai
│ .gambar
│
│ 🛠️ TOOLS
│ .ping
│ .menu
│
╰━━━━━━━━━━━━━━━━━━╯`
                });

            }

            // ==========================
            // PROFILE
            // ==========================

            else if (command === ".profile") {

                const user =
                    await getUser(userId, name);

                await sock.sendMessage(jid, {
                    text:
`╭━━「 👤 PROFILE 」━━╮
│ Nama   : ${user.name}
│ Level  : ${user.level}
│ XP     : ${user.xp}
│ Coin   : ${user.coin}
│ Energy : ${user.energy}
╰━━━━━━━━━━━━━━╯`
                });

            }

            // ==========================
            // DAILY
            // ==========================

            else if (command === ".daily") {

                await getUser(userId, name);

                await addCoin(
                    userId,
                    500
                );

                const user =
                    await getUser(userId, name);

                await sock.sendMessage(jid, {
                    text:
`🎁 DAILY REWARD

💰 +500 Coin

💰 Coin kamu:
${user.coin}`
                });

            }

            // ==========================
            // UNKNOWN COMMAND
            // ==========================

            else {

                await sock.sendMessage(jid, {
                    text:
`❌ Command tidak ditemukan.

Ketik *.menu* untuk melihat semua command.`
                });

            }
        }
    );
}

startBot().catch(console.error);
