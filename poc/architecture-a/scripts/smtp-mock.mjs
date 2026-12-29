import net from "node:net";

/**
 * Serveur SMTP simulé, local uniquement (127.0.0.1), sans aucun e-mail réel.
 * Modes :
 *   - accept          : accepte AUTH, MAIL FROM, RCPT TO et DATA ;
 *   - reject-rcpt     : refuse tous les destinataires (550) ;
 *   - reject-domain:<suffixe> : refuse les destinataires contenant <suffixe> ;
 *   - reject-auth     : refuse l'authentification (535) ;
 *   - plain-only      : EHLO annonce uniquement AUTH PLAIN ;
 *   - login-only      : EHLO annonce uniquement AUTH LOGIN ;
 *   - no-auth         : EHLO n'annonce aucune méthode AUTH ;
 *   - reject-greeting : répond 421 puis ferme la connexion ;
 *   - drop            : ferme immédiatement la connexion sans réponse.
 * La connexion est fermée après chaque message ou refus pour forcer une
 * reconnexion (et donc tester chaque scénario avec une session neuve).
 */
export function startSmtpMock({ port = 0, host = "127.0.0.1", mode = "accept", user = "test-user", password = "test-password" } = {}) {
  const messages = [];
  const events = [];
  let currentMode = mode;
  const sockets = new Set();

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.setNoDelay(true);
    socket.setEncoding("utf8");
    if (currentMode === "drop") {
      socket.destroy();
      return;
    }
    if (currentMode === "reject-greeting") {
      socket.end("421 4.7.0 Service unavailable (mock)\r\n");
      return;
    }
    socket.write("220 localhost ESMTP mock Parrainio\r\n");
    let buffer = "";
    let dataMode = false;
    let dataBuffer = "";
    let authStep = null;
    let envelope = { from: "", to: [] };

    const send = (line) => { if (!socket.destroyed) socket.write(`${line}\r\n`); };
    const closeAfter = (line) => { send(line); socket.end(); };

    const rejectRecipient = (recipient) => {
      if (currentMode === "reject-rcpt") return true;
      if (currentMode.startsWith("reject-domain:")) {
        const needle = currentMode.slice("reject-domain:".length).toLowerCase();
        return recipient.toLowerCase().includes(needle);
      }
      return false;
    };

    socket.on("data", (chunk) => {
      buffer += chunk;
      while (true) {
        if (dataMode) {
          const endIndex = buffer.indexOf("\r\n.\r\n");
          if (endIndex === -1) {
            if (buffer.length > 5) {
              dataBuffer += buffer.slice(0, -5);
              buffer = buffer.slice(-5);
            }
            return;
          }
          dataBuffer += buffer.slice(0, endIndex);
          buffer = buffer.slice(endIndex + 5);
          dataMode = false;
          messages.push({ from: envelope.from, to: [...envelope.to], raw: dataBuffer, receivedAt: new Date().toISOString() });
          events.push({ type: "message", to: [...envelope.to] });
          envelope = { from: "", to: [] };
          dataBuffer = "";
          closeAfter("250 2.0.0 OK queued (mock)");
          return;
        }
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);

        if (authStep === "username") {
          authStep = "password";
          send("334 UGFzc3dvcmQ6");
          continue;
        }
        if (authStep === "password") {
          const pass = Buffer.from(line, "base64").toString("utf8");
          authStep = null;
          if (currentMode === "reject-auth") {
            events.push({ type: "auth-rejected" });
            closeAfter("535 5.7.8 Authentication credentials invalid");
          } else if (pass === password) {
            events.push({ type: "auth-ok", mechanism: "LOGIN" });
            send("235 2.7.0 Authentication successful");
          } else {
            closeAfter("535 5.7.8 Authentication credentials invalid");
          }
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
          if (upper.startsWith("EHLO")) {
            send("250-localhost");
            if (currentMode === "plain-only") send("250-AUTH PLAIN");
            else if (currentMode === "login-only") send("250-AUTH LOGIN");
            else if (currentMode === "no-auth") { /* aucune capacité AUTH */ }
            else send("250-AUTH PLAIN LOGIN");
            send("250 SIZE 10485760");
          } else {
            send("250 localhost");
          }
        } else if (upper.startsWith("AUTH PLAIN")) {
          if (currentMode === "reject-auth") {
            events.push({ type: "auth-rejected" });
            closeAfter("535 5.7.8 Authentication credentials invalid");
            continue;
          }
          const payload = line.slice("AUTH PLAIN".length).trim();
          if (payload) {
            let ok = false;
            try {
              const decoded = Buffer.from(payload, "base64").toString("utf8").split("\u0000");
              ok = decoded[decoded.length - 1] === password && decoded[decoded.length - 2] === user;
            } catch { ok = false; }
            if (ok) { events.push({ type: "auth-ok", mechanism: "PLAIN" }); send("235 2.7.0 Authentication successful"); }
            else closeAfter("535 5.7.8 Authentication credentials invalid");
          } else {
            send("334 ");
            authStep = "plain-inline";
          }
        } else if (upper.startsWith("AUTH LOGIN")) {
          if (currentMode === "reject-auth") {
            events.push({ type: "auth-rejected" });
            closeAfter("535 5.7.8 Authentication credentials invalid");
            continue;
          }
          authStep = "username";
          send("334 VXNlcm5hbWU6");
        } else if (authStep === "plain-inline") {
          const decoded = Buffer.from(line, "base64").toString("utf8").split("\u0000");
          const ok = decoded[decoded.length - 1] === password && decoded[decoded.length - 2] === user;
          authStep = null;
          if (ok) { events.push({ type: "auth-ok", mechanism: "PLAIN" }); send("235 2.7.0 Authentication successful"); }
          else closeAfter("535 5.7.8 Authentication credentials invalid");
        } else if (upper.startsWith("MAIL FROM")) {
          envelope.from = line.slice(line.indexOf(":") + 1).trim();
          send("250 2.1.0 OK");
        } else if (upper.startsWith("RCPT TO")) {
          const recipient = line.slice(line.indexOf(":") + 1).trim().replace(/^<|>$/g, "");
          if (rejectRecipient(recipient)) {
            events.push({ type: "rcpt-rejected", recipient });
            closeAfter("550 5.1.1 Mailbox unavailable (mock)");
            continue;
          }
          envelope.to.push(recipient);
          send("250 2.1.5 OK");
        } else if (upper === "DATA") {
          dataMode = true;
          dataBuffer = "";
          send("354 End data with <CR><LF>.<CR><LF>");
        } else if (upper === "QUIT") {
          closeAfter("221 2.0.0 Bye");
        } else if (upper === "RSET" || upper === "NOOP") {
          send("250 2.0.0 OK");
        } else {
          events.push({ type: "unknown", line: line.slice(0, 80) });
          send("502 5.5.2 Command not recognized (mock)");
        }
      }
    });
    socket.on("error", () => { /* client coupé */ });
    socket.on("close", () => { sockets.delete(socket); });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve({
        port: typeof address === "object" && address ? address.port : port,
        host,
        messages,
        events,
        setMode(nextMode) { currentMode = nextMode; },
        getMode() { return currentMode; },
        close() {
          for (const socket of sockets) socket.destroy();
          return new Promise((done) => server.close(() => done()));
        },
      });
    });
  });
}
