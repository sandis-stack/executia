import {
  hashUserAgent,
  newRequestId,
  pilotStore,
} from './lib/pilot-requests-store.js';

function json(res, code, payload) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(code).json(payload);
}
function clean(v) { return String(v || "").trim(); }
function emailOk(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(v)); }
function esc(v) { return String(v||"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;"); }

function mailTemplate(title, lines, body) {
  const rows = lines.map(([k,v]) => `<strong>${esc(k)}:</strong> ${esc(v)}<br/>`).join("");
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#0f2d4a"><table width="100%" cellpadding="0" cellspacing="0" style="padding:38px 14px;background:#f3f6fa"><tr><td align="center"><table width="100%" cellpadding="0" cellspacing="0" style="max-width:720px;background:#fff;border:1px solid #d9e1ea"><tr><td style="padding:40px"><div style="font-size:12px;letter-spacing:4px;color:#60758b;font-weight:700;margin-bottom:24px">EXECUTIA · EXECUTION CONTROL</div><h1 style="margin:0 0 18px;font-size:32px;line-height:1.12;color:#0f2d4a">${esc(title)}</h1><p style="margin:0 0 26px;font-size:16px;line-height:1.6;color:#415168">${esc(body)}</p><div style="background:#f1f5f9;border-left:4px solid #0f2d4a;padding:20px 24px;font-family:Courier New,monospace;font-size:14px;line-height:1.8;color:#2a4260">${rows}</div><div style="height:1px;background:#d9e1ea;margin:34px 0 22px"></div><p style="margin:0;font-size:14px;line-height:1.6;color:#60758b">EXECUTIA®<br/>Execution Control Standard<br/>ENTRY → ENGINE → PROOF → REQUEST</p></td></tr></table></td></tr></table></body></html>`;
}

// ── sendEmail — isolated, never throws; timeoutMs capped by caller (B4) ─────
async function sendEmail({ to, subject, html, timeoutMs = 8000 }) {
  if (!process.env.RESEND_API_KEY) {
    console.warn("RESEND_API_KEY_MISSING");
    return { ok:false, skipped:true, error:"RESEND_API_KEY_MISSING" };
  }
  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (!recipients.length) return { ok:false, skipped:true, error:"NO_RECIPIENTS" };

  const waitMs = Math.max(1, Math.min(8000, Number(timeoutMs) || 8000));
  const controller = new AbortController();
  const timeout    = setTimeout(() => controller.abort(), waitMs);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method:  "POST",
      headers: { Authorization:`Bearer ${process.env.RESEND_API_KEY}`, "Content-Type":"application/json" },
      body:    JSON.stringify({
        from: process.env.FROM_EMAIL || "EXECUTIA <no-reply@mail.executia.io>",
        to:   recipients,
        subject,
        html
      }),
      signal: controller.signal
    });
    const text = await r.text().catch(() => "");
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
    if (!r.ok) {
      console.error("RESEND_FAILED", r.status, JSON.stringify(data));
      return { ok:false, status:r.status, error:data };
    }
    return { ok:true, data };
  } catch (e) {
    const reason = e.name === "AbortError" ? "RESEND_TIMEOUT" : e.message;
    console.error("RESEND_ERROR", reason);
    return { ok:false, error:reason };
  } finally {
    clearTimeout(timeout);
  }
}

// ── forwardToEngine — only when ENGINE_CONTROL_REQUEST_URL is set (no default host; #658/#659)
async function forwardToEngine(payload) {
  const token = process.env.ENGINE_REQUEST_TOKEN;
  const url = process.env.ENGINE_CONTROL_REQUEST_URL;
  if (!url) return { ok:false, skipped:true, error:"ENGINE_CONTROL_REQUEST_URL_MISSING" };
  if (!token) return { ok:false, skipped:true, error:"ENGINE_REQUEST_TOKEN_MISSING" };

  const controller = new AbortController();
  const timeout    = setTimeout(() => controller.abort(), 8000);
  try {
    const r = await fetch(url, {
      method:  "POST",
      headers: { "Content-Type":"application/json", Authorization:`Bearer ${token}` },
      body:    JSON.stringify(payload),
      signal:  controller.signal
    });
    const text = await r.text().catch(() => "");
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw:text }; }
    return r.ok
      ? { ok:true,  status:r.status, data }
      : { ok:false, status:r.status, error:data.error||"ENGINE_FORWARD_FAILED" };
  } catch (e) {
    return { ok:false, error: e.name==="AbortError" ? "ENGINE_TIMEOUT" : e.message };
  } finally {
    clearTimeout(timeout);
  }
}

function headerGet(req, name) {
  const h = req.headers || {};
  const key = Object.keys(h).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? h[key] : undefined;
}

function calculatorSummaryFromBody(b) {
  // BACKLOG-666 F2 — prefer visitor-edited display line; else calculatorMeta.
  const display = b.calculatorSummaryDisplay ?? b.calculator_summary_display;
  const raw =
    (typeof display === "string" && display.trim()
      ? display
      : null) ??
    b.calculator_summary ??
    b.calculatorMeta ??
    b.calculator_meta ??
    "";
  if (raw == null) return null;
  const s = typeof raw === "string" ? raw.trim() : JSON.stringify(raw);
  return s ? s.slice(0, 500) : null;
}

/** BACKLOG-665 N2 — granular email_status for stored rows + API. */
function classifyEmailStatus(userOk, operatorOk) {
  if (userOk && operatorOk) return "sent";
  if (operatorOk && !userOk) return "operator_only";
  if (userOk && !operatorOk) return "user_only";
  return "failed";
}

const MAX_BODY_BYTES = 16 * 1024; // BACKLOG-665 N3

function bodyByteLength(body) {
  try {
    return Buffer.byteLength(JSON.stringify(body || {}), "utf8");
  } catch {
    return MAX_BODY_BYTES + 1;
  }
}

// ── Handler ──────────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { ok:false, error:"METHOD_NOT_ALLOWED" });

  try {
    const b = req.body || {};

    // BACKLOG-665 N3 — body size gate (413) before any store/email.
    if (bodyByteLength(b) > MAX_BODY_BYTES) {
      return json(res, 413, { ok: false, error: "PAYLOAD_TOO_LARGE" });
    }

    // BACKLOG-666 F1 — honeypot hp_ref (not "website"); filled ⇒ store spam_suspect, no email, 200.
    const honeypot = clean(b.hp_ref || b.honeypot || b.website || b.company_url);

    const organization = clean(b.organization || b.company);
    const operator     = clean(b.operator     || b.name);
    const email        = clean(b.email);
    const sector       = clean(b.sector       || "Not specified");
    const context      = clean(b.context      || b.message);
    const outcome      = clean(b.outcome      || b.value || "Not specified");
    const calcSummary  = calculatorSummaryFromBody(b);

    if (honeypot) {
      const spamId = newRequestId();
      const spamSource = clean(b.source) || "executia.io/request";
      const spamStored = await pilotStore.insert({
        id: spamId,
        source: spamSource,
        company: organization || null,
        name: operator || null,
        email: email || null,
        process: sector || null,
        message: context || null,
        volume: outcome || null,
        calculator_summary: calcSummary,
        email_status: "spam_suspect",
        user_agent_hash: hashUserAgent(headerGet(req, "user-agent")),
      });
      return json(res, 200, {
        ok: true,
        status: "REQUEST_RECEIVED",
        stored: Boolean(spamStored?.ok),
        email_status: "spam_suspect",
        requestId: spamStored?.ok ? spamId : undefined,
      });
    }

    if (!organization || !operator || !email || !context)
      return json(res, 400, { ok:false, error:"MISSING_REQUIRED_FIELDS" });
    if (!emailOk(email))
      return json(res, 400, { ok:false, error:"INVALID_EMAIL" });

    const requestId  = newRequestId();
    const receivedAt = new Date().toISOString();
    const source     = clean(b.source) || "executia.io/request";
    const uaHash     = hashUserAgent(headerGet(req, "user-agent"));

    // ── 1) Durable INSERT first (validate already done) ─────────────────────
    const stored = await pilotStore.insert({
      id: requestId,
      source,
      company: organization,
      name: operator,
      email,
      process: sector,
      message: context,
      volume: outcome,
      calculator_summary: calcSummary,
      email_status: "pending",
      user_agent_hash: uaHash,
    });
    const dbOk = Boolean(stored.ok);

    const userHtml = mailTemplate(
      "Thank you. We received your request to check one process.",
      [["REQUEST ID",requestId],["REPLY","We reply in writing within 48 hours."]],
      "We never ask for passwords or bank logins."
    );
    // B1 — include calculator summary on operator mail when non-empty
    const operatorLines = [
      ["REQUEST ID",requestId],
      ["ORGANIZATION",organization],
      ["OPERATOR",operator],
      ["EMAIL",email],
      ["SECTOR",sector],
      ["CONTEXT",context],
      ["Invoices or payments per month",outcome],
      ["RECEIVED",receivedAt],
    ];
    if (calcSummary) operatorLines.push(["CALCULATOR", calcSummary]);
    const operatorHtml = mailTemplate(
      "New EXECUTIA pilot request received.",
      operatorLines,
      "Review the requested process and define the controlled pilot scope."
    );

    const operatorTo = process.env.OPERATOR_EMAIL || "control@executia.io";

    // ── 2) Emails — ONE 9s budget for the request (B4); parallel visitor+operator
    const EMAIL_PHASE_MS = 9000;
    const emailPhaseStart = Date.now();
    const emailDeadline = emailPhaseStart + EMAIL_PHASE_MS;
    const remainingMs = () => Math.max(0, emailDeadline - Date.now());
    const sendTimeout = () => Math.min(8000, remainingMs());

    let [userEmail, operatorEmail] = await Promise.all([
      sendEmail({ to:email, subject:`EXECUTIA — we received your pilot request (${requestId})`, html:userHtml, timeoutMs: sendTimeout() }),
      sendEmail({ to:operatorTo, subject:`EXECUTIA — New pilot request (${requestId})`, html:operatorHtml, timeoutMs: sendTimeout() })
    ]);

    // Operator retry only when enough budget remains (≥ 2.5 s)
    if (!operatorEmail.ok && remainingMs() >= 2500) {
      operatorEmail = await sendEmail({
        to: operatorTo,
        subject: `EXECUTIA — New pilot request (${requestId})`,
        html: operatorHtml,
        timeoutMs: sendTimeout(),
      });
    }

    const emailStatus = classifyEmailStatus(userEmail.ok, operatorEmail.ok);

    if (dbOk) {
      await pilotStore.updateEmailStatus(requestId, emailStatus);
    }

    // Engine forward — optional, fire-and-forget (no default host)
    forwardToEngine({
      request_id: requestId,
      organization,
      operator,
      email,
      sector,
      context,
      outcome,
      source,
      mode: "PILOT_INTAKE",
      received_at: receivedAt,
    })
      .then((r) => console.log("ENGINE_FORWARD", r.ok ? "OK" : r.error, requestId))
      .catch((e) => console.error("ENGINE_FORWARD_UNHANDLED", e.message));

    // ── 3) Response truth ───────────────────────────────────────────────────
    // Row stored → ok even if email failed (lead is not lost).
    if (dbOk) {
      if (emailStatus !== "sent") {
        console.error("REQUEST_EMAIL_FAILED_AFTER_STORE", requestId, {
          user: userEmail.ok,
          operator: operatorEmail.ok,
          email_status: emailStatus,
        });
      }
      return json(res, 200, {
        ok: true,
        request_id: requestId,
        status: "REQUEST_RECEIVED",
        stored: true,
        email_status: emailStatus,
        email_user_sent: userEmail.ok,
        email_operator_sent: operatorEmail.ok,
      });
    }

    // BACKLOG-665 N1 — DB down: criterion = operator email ok (lead reached ops).
    if (operatorEmail.ok) {
      console.error("PILOT_REQUEST_DB_UNAVAILABLE_OPERATOR_OK", requestId, {
        db: stored.error || "DB_UNAVAILABLE",
        user: userEmail.ok,
        email_status: emailStatus,
      });
      return json(res, 200, {
        ok: true,
        request_id: requestId,
        status: "REQUEST_RECEIVED",
        stored: false,
        email_status: emailStatus,
        email_user_sent: userEmail.ok,
        email_operator_sent: true,
      });
    }

    // DB down + operator email failed → plain error with contact@executia.io
    console.error("REQUEST_STORE_AND_EMAIL_FAILED", requestId, {
      db: stored.error,
      user: userEmail.error,
      operator: operatorEmail.error,
    });
    return json(res, 500, {
      ok: false,
      request_id: requestId,
      status: "REQUEST_NOT_CONFIRMED",
      error: "Could not save or send the request. Email contact@executia.io and we will help.",
      contact: "contact@executia.io",
    });

  } catch (e) {
    console.error("HANDLER_FAILED", e.message);
    return json(res, 500, {
      ok: false,
      error: "Could not save or send the request. Email contact@executia.io and we will help.",
      contact: "contact@executia.io",
    });
  }
}
