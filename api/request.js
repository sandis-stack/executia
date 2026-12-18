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

/** E3 — subject/header values: strip CR/LF + controls, collapse spaces, cap 80. */
export function sanitizeHeaderValue(v) {
  let s = String(v ?? "")
    .replace(/[\r\n\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length > 80) s = `${s.slice(0, 79)}…`;
  return s;
}

/** Europe/Oslo display: `14.12.2026 06:45` */
export function formatReceivedOslo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}`;
}

function rowHtml(label, value) {
  return `<div style="margin:0 0 8px"><strong style="color:#0f2d4a">${esc(label)}:</strong> <span style="color:#2a4260">${esc(value)}</span></div>`;
}

function rowText(label, value) {
  return `${label}: ${value}`;
}

/** D2274 E1 — visitor confirmation (HTML + text/plain). */
export function buildVisitorEmail({
  name,
  process,
  company,
  whatWentWrong,
  volume,
  calcSummary,
  requestId,
}) {
  const nameTrim = clean(name);
  const heading = nameTrim ? `Thank you, ${nameTrim}.` : "Thank you.";
  const processLine = clean(process) || "—";
  const p1 = `We received your request to check one process: ${processLine}.`;
  const p2 =
    "Within 48 hours you will get a written reply with a proposed scope, timeline and price. Nothing starts until you agree to it in writing, and no calls are needed.";
  const p3 = "To add details or documents, reply to this e-mail.";
  const safety = "We will never ask for passwords or bank logins.";

  const summaryRows = [];
  const push = (label, value) => {
    const v = clean(value);
    if (v) summaryRows.push([label, v]);
  };
  push("Company", company);
  push("Process", process);
  push("What went wrong", whatWentWrong);
  push("Invoices or payments per month", volume);
  push("From the calculator", calcSummary);
  push("Reference", requestId);

  const summaryHtml = summaryRows.map(([k, v]) => rowHtml(k, v)).join("");
  const summaryText = summaryRows.map(([k, v]) => rowText(k, v)).join("\n");

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#0f2d4a"><table width="100%" cellpadding="0" cellspacing="0" style="padding:38px 14px;background:#f3f6fa"><tr><td align="center"><table width="100%" cellpadding="0" cellspacing="0" style="max-width:720px;background:#fff;border:1px solid #d9e1ea"><tr><td style="padding:40px"><h1 style="margin:0 0 18px;font-size:28px;line-height:1.2;color:#0f2d4a">${esc(heading)}</h1><p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#415168">${esc(p1)}</p><p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#415168">${esc(p2)}</p><h2 style="margin:0 0 12px;font-size:15px;letter-spacing:0.04em;text-transform:uppercase;color:#0f2d4a">What you sent</h2><div style="background:#f1f5f9;border-left:4px solid #0f2d4a;padding:18px 22px;font-size:14px;line-height:1.6;margin:0 0 24px">${summaryHtml}</div><p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#415168">${esc(p3)}</p><p style="margin:0 0 28px;font-size:13px;line-height:1.5;color:#60758b">${esc(safety)}</p><div style="height:1px;background:#d9e1ea;margin:0 0 18px"></div><p style="margin:0;font-size:14px;line-height:1.6;color:#60758b">EXECUTIA®<br/>EXECUTIA validates execution before it happens.<br/><a href="https://executia.io" style="color:#0f2d4a;text-decoration:underline">executia.io</a></p></td></tr></table></td></tr></table></body></html>`;

  const text = [
    heading,
    "",
    p1,
    "",
    p2,
    "",
    "What you sent",
    summaryText,
    "",
    p3,
    "",
    safety,
    "",
    "EXECUTIA®",
    "EXECUTIA validates execution before it happens.",
    "executia.io",
  ].join("\n");

  return {
    subject: "Your EXECUTIA pilot request",
    html,
    text,
    replyTo: "control@executia.io",
  };
}

/** D2274 E2 — operator intake mail. */
export function buildOperatorEmail({
  company,
  name,
  email,
  process,
  whatWentWrong,
  volume,
  calcSummary,
  requestId,
  receivedAtIso,
}) {
  const companyDisp = clean(company) || "unknown company";
  const processDisp = clean(process) || "—";
  const subject = sanitizeHeaderValue(
    `Pilot request — ${companyDisp} — ${processDisp}`,
  );
  const received = formatReceivedOslo(receivedAtIso);

  const rows = [
    ["Company", clean(company) || "—"],
    ["Name", clean(name) || "—"],
    ["Work email", clean(email) || "—"],
    ["Process", clean(process) || "—"],
    ["What went wrong", clean(whatWentWrong) || "—"],
    ["Invoices or payments per month", clean(volume) || "—"],
  ];
  if (clean(calcSummary)) rows.push(["From the calculator", clean(calcSummary).replace(/^From the calculator:\s*/i, "")]);
  rows.push(["Received", received || "—"]);
  rows.push(["Reference", clean(requestId) || "—"]);

  const emailVal = clean(email);
  const rowsHtml = rows
    .map(([k, v]) => {
      if (k === "Work email" && emailOk(emailVal)) {
        return `<div style="margin:0 0 8px"><strong style="color:#0f2d4a">${esc(k)}:</strong> <a href="mailto:${esc(emailVal)}" style="color:#0f2d4a">${esc(emailVal)}</a></div>`;
      }
      return rowHtml(k, v);
    })
    .join("");
  const rowsText = rows.map(([k, v]) => rowText(k, v)).join("\n");

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#0f2d4a"><table width="100%" cellpadding="0" cellspacing="0" style="padding:38px 14px;background:#f3f6fa"><tr><td align="center"><table width="100%" cellpadding="0" cellspacing="0" style="max-width:720px;background:#fff;border:1px solid #d9e1ea"><tr><td style="padding:40px"><h1 style="margin:0 0 18px;font-size:24px;line-height:1.2;color:#0f2d4a">Pilot request</h1><div style="background:#f1f5f9;border-left:4px solid #0f2d4a;padding:18px 22px;font-size:14px;line-height:1.6;margin:0 0 24px">${rowsHtml}</div><div style="height:1px;background:#d9e1ea;margin:0 0 18px"></div><p style="margin:0;font-size:14px;line-height:1.6;color:#60758b">EXECUTIA®</p></td></tr></table></td></tr></table></body></html>`;

  const text = ["Pilot request", "", rowsText, "", "EXECUTIA®"].join("\n");

  return {
    subject,
    html,
    text,
    replyTo: emailOk(email) ? clean(email) : undefined,
  };
}

// ── sendEmail — isolated, never throws; timeoutMs capped by caller (B4) ─────
async function sendEmail({ to, subject, html, text, replyTo, timeoutMs = 8000 }) {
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
    const payload = {
      from: process.env.FROM_EMAIL || "EXECUTIA <no-reply@mail.executia.io>",
      to:   recipients,
      subject: sanitizeHeaderValue(subject),
      html,
    };
    if (text) payload.text = text;
    if (replyTo) payload.reply_to = sanitizeHeaderValue(replyTo);
    const r = await fetch("https://api.resend.com/emails", {
      method:  "POST",
      headers: { Authorization:`Bearer ${process.env.RESEND_API_KEY}`, "Content-Type":"application/json" },
      body:    JSON.stringify(payload),
      signal: controller.signal
    });
    const textBody = await r.text().catch(() => "");
    let data = {};
    try { data = textBody ? JSON.parse(textBody) : {}; } catch { data = { raw: textBody }; }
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
    const sectorRaw    = clean(b.sector);
    const sector       = sectorRaw || "Not specified";
    const context      = clean(b.context      || b.message);
    const outcomeRaw   = clean(b.outcome || b.value);
    const outcome      = outcomeRaw || "Not specified";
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

    const visitorMail = buildVisitorEmail({
      name: operator,
      process: sectorRaw,
      company: organization,
      whatWentWrong: context,
      volume: outcomeRaw,
      calcSummary,
      requestId,
    });
    const operatorMail = buildOperatorEmail({
      company: organization,
      name: operator,
      email,
      process: sectorRaw,
      whatWentWrong: context,
      volume: outcomeRaw,
      calcSummary,
      requestId,
      receivedAtIso: receivedAt,
    });

    const operatorTo = process.env.OPERATOR_EMAIL || "control@executia.io";

    // ── 2) Emails — ONE 9s budget for the request (B4); parallel visitor+operator
    const EMAIL_PHASE_MS = 9000;
    const emailPhaseStart = Date.now();
    const emailDeadline = emailPhaseStart + EMAIL_PHASE_MS;
    const remainingMs = () => Math.max(0, emailDeadline - Date.now());
    const sendTimeout = () => Math.min(8000, remainingMs());

    let [userEmail, operatorEmail] = await Promise.all([
      sendEmail({
        to: email,
        subject: visitorMail.subject,
        html: visitorMail.html,
        text: visitorMail.text,
        replyTo: visitorMail.replyTo,
        timeoutMs: sendTimeout(),
      }),
      sendEmail({
        to: operatorTo,
        subject: operatorMail.subject,
        html: operatorMail.html,
        text: operatorMail.text,
        replyTo: operatorMail.replyTo,
        timeoutMs: sendTimeout(),
      }),
    ]);

    // Operator retry only when enough budget remains (≥ 2.5 s)
    if (!operatorEmail.ok && remainingMs() >= 2500) {
      operatorEmail = await sendEmail({
        to: operatorTo,
        subject: operatorMail.subject,
        html: operatorMail.html,
        text: operatorMail.text,
        replyTo: operatorMail.replyTo,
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
