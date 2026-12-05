"""
Garena Bind Manager — Flask API
Railyway deployment: Flask API + PostgreSQL
"""

import os, re, json, time, hashlib, secrets, logging
from datetime import datetime, timedelta
from functools import wraps

import requests as _req
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

# ── Optional deps (graceful if missing) ──────────────────────────────────────
try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
    PG_AVAILABLE = True
except ImportError:
    PG_AVAILABLE = False

try:
    import jwt as pyjwt
    JWT_AVAILABLE = True
except ImportError:
    JWT_AVAILABLE = False

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
    import base64
    AES_AVAILABLE = True
except ImportError:
    AES_AVAILABLE = False

# ── Config ────────────────────────────────────────────────────────────────────
API_KEY        = os.environ.get("API_KEY", "")
DATABASE_URL   = os.environ.get("DATABASE_URL", "")
JWT_SECRET     = os.environ.get("JWT_SECRET", secrets.token_hex(32))
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "HIFZALOVESFAZIL")
BOT_TOKEN      = os.environ.get("BOT_TOKEN", "")
OWNER_ID       = int(os.environ.get("OWNER_ID", "0"))

UPI_ID         = "fazil6dec@fam"
PLAN_1CREDIT   = {"credits": 1, "price": 50,  "label": "1 Credit"}
PLAN_3CREDITS  = {"credits": 3, "price": 100, "label": "3 Credits"}

# AES key/IV for update_bio (keep same as before)
AES_KEY = b"GarenaSecureKey!"
AES_IV  = b"InitVector123456"

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)

app = Flask(__name__, static_folder="dist", static_url_path="")
CORS(app, resources={r"/api/*": {"origins": "*"}})

# ── Database FIXED for Railway ────────────────────────────────────────────────
def get_db():
    if not PG_AVAILABLE or not DATABASE_URL:
        return None
    try:
        # 1. Agar URL mein sslmode pehle se hai, toh directly connect karo
        if "sslmode=require" in DATABASE_URL:
            conn = psycopg2.connect(DATABASE_URL)
        # 2. Agar nahi hai, toh bina sslmode ke try karo (Railway Internal URL ke liye)
        elif "railway.internal" in DATABASE_URL or "postgres.railway" in DATABASE_URL:
            conn = psycopg2.connect(DATABASE_URL)
        # 3. Public URL ke liye sslmode require lagao
        else:
            conn = psycopg2.connect(DATABASE_URL, sslmode="require")
        return conn
    except Exception as e:
        log.error(f"DB connect failed: {e}")
        # Fallback: ek aur baar bina sslmode ke try karo (agar URL mein ?sslmode= ho toh hata kar)
        try:
            if "?sslmode=require" in DATABASE_URL:
                fallback_url = DATABASE_URL.replace("?sslmode=require", "")
                conn = psycopg2.connect(fallback_url)
                return conn
        except Exception as e2:
            log.error(f"DB fallback failed: {e2}")
        return None

def init_db():
    conn = get_db()
    if not conn:
        log.warning("No DB — skipping init")
        return
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id          SERIAL PRIMARY KEY,
            username    TEXT UNIQUE NOT NULL,
            email       TEXT UNIQUE NOT NULL,
            password    TEXT NOT NULL,
            credits     INTEGER NOT NULL DEFAULT 0,
            is_banned   BOOLEAN NOT NULL DEFAULT FALSE,
            is_admin    BOOLEAN NOT NULL DEFAULT FALSE,
            created_at  TIMESTAMP DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS transactions (
            id          SERIAL PRIMARY KEY,
            username    TEXT NOT NULL,
            utr         TEXT UNIQUE NOT NULL,
            amount      INTEGER NOT NULL,
            credits     INTEGER NOT NULL,
            status      TEXT NOT NULL DEFAULT 'pending',
            submitted_at TIMESTAMP DEFAULT NOW(),
            resolved_at  TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS otp_log (
            id          SERIAL PRIMARY KEY,
            username    TEXT NOT NULL,
            email       TEXT NOT NULL,
            sent_at     TIMESTAMP DEFAULT NOW()
        );
    """)
    conn.commit()
    cur.close()
    conn.close()
    log.info("DB initialized")

# ── Helpers ───────────────────────────────────────────────────────────────────
def hash_password(pw: str) -> str:
    return hashlib.sha256(pw.encode()).hexdigest()

def make_token(username: str, is_admin: bool = False) -> str:
    if not JWT_AVAILABLE:
        return ""
    payload = {
        "sub": username,
        "admin": is_admin,
        "exp": datetime.utcnow() + timedelta(days=30),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm="HS256")

def decode_token(token: str):
    if not JWT_AVAILABLE:
        return None
    try:
        return pyjwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        return None

def require_auth(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        token = auth.replace("Bearer ", "").strip()
        payload = decode_token(token)
        if not payload:
            return jsonify({"ok": False, "error": "Unauthorized"}), 401
        request.username = payload["sub"]
        request.is_admin = payload.get("admin", False)
        return f(*args, **kwargs)
    return wrapper

def require_admin(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        token = auth.replace("Bearer ", "").strip()
        payload = decode_token(token)
        if not payload or not payload.get("admin"):
            return jsonify({"ok": False, "error": "Admin only"}), 403
        request.username = payload["sub"]
        request.is_admin = True
        return f(*args, **kwargs)
    return wrapper

def require_api_key(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        key = request.headers.get("X-API-Key", "")
        if API_KEY and key != API_KEY:
            return jsonify({"ok": False, "error": "Invalid API key"}), 403
        return f(*args, **kwargs)
    return wrapper

def notify_owner(text: str):
    """Send Telegram message to OWNER_ID."""
    if not BOT_TOKEN or not OWNER_ID:
        return
    try:
        _req.post(
            f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage",
            json={"chat_id": OWNER_ID, "text": text, "parse_mode": "HTML"},
            timeout=5,
        )
    except Exception:
        pass

def get_user(conn, username: str):
    cur = conn.cursor(cursor_factory=RealDictCursor)
    cur.execute("SELECT * FROM users WHERE username=%s", (username,))
    row = cur.fetchone()
    cur.close()
    return row

def validate_utr(utr: str) -> bool:
    """UTR: 12-22 alphanumeric chars."""
    return bool(re.match(r'^[A-Za-z0-9]{10,22}$', utr.strip()))

def garena_post(endpoint: str, data: dict, extra_headers: dict = None):
    base = "https://api.garena.com"
    headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0",
    }
    if extra_headers:
        headers.update(extra_headers)
    try:
        r = _req.post(base + endpoint, data=data, headers=headers, timeout=15)
        return r.json()
    except Exception as e:
        return {"ok": False, "error": str(e)}

# ── Health ────────────────────────────────────────────────────────────────────
@app.route("/health")
def health():
    return jsonify({"status": "ok", "db": PG_AVAILABLE and bool(DATABASE_URL)})

# ═════════════════════════════════════════════════════════════════════════════
#  AUTH
# ═════════════════════════════════════════════════════════════════════════════
@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    data = request.json or {}
    username = (data.get("username") or "").strip().lower()
    email    = (data.get("email") or "").strip().lower()
    password = (data.get("password") or "").strip()

    if not username or not email or not password:
        return jsonify({"ok": False, "error": "All fields required"}), 400
    if len(password) < 6:
        return jsonify({"ok": False, "error": "Password min 6 characters"}), 400
    if not re.match(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', email):
        return jsonify({"ok": False, "error": "Invalid email"}), 400

    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "Database unavailable"}), 503

    try:
        cur = conn.cursor()
        cur.execute(
            "INSERT INTO users (username, email, password) VALUES (%s,%s,%s)",
            (username, email, hash_password(password))
        )
        conn.commit()
        cur.close()
    except psycopg2.errors.UniqueViolation:
        conn.rollback()
        conn.close()
        return jsonify({"ok": False, "error": "Username or email already registered"}), 409
    except Exception as e:
        conn.rollback()
        conn.close()
        return jsonify({"ok": False, "error": str(e)}), 500

    conn.close()
    token = make_token(username)
    return jsonify({"ok": True, "token": token, "username": username})

@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.json or {}
    username = (data.get("username") or "").strip().lower()
    password = (data.get("password") or "").strip()

    if not username or not password:
        return jsonify({"ok": False, "error": "Username and password required"}), 400

    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "Database unavailable"}), 503

    user = get_user(conn, username)
    conn.close()

    if not user:
        return jsonify({"ok": False, "error": "User not found"}), 404
    if user["password"] != hash_password(password):
        return jsonify({"ok": False, "error": "Wrong password"}), 401
    if user["is_banned"]:
        return jsonify({"ok": False, "error": "Account banned"}), 403

    token = make_token(username, is_admin=bool(user.get("is_admin")))
    return jsonify({
        "ok": True,
        "token": token,
        "username": username,
        "credits": user["credits"],
        "is_admin": bool(user.get("is_admin")),
    })

@app.route("/api/auth/me", methods=["GET"])
@require_auth
def auth_me():
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    user = get_user(conn, request.username)
    conn.close()
    if not user:
        return jsonify({"ok": False, "error": "User not found"}), 404
    return jsonify({
        "ok": True,
        "username": user["username"],
        "email": user["email"],
        "credits": user["credits"],
        "is_banned": user["is_banned"],
        "created_at": str(user["created_at"]),
    })

# Admin login (separate — returns admin JWT)
@app.route("/api/auth/admin-login", methods=["POST"])
def admin_login():
    data = request.json or {}
    pw = (data.get("password") or "").strip()
    if pw != ADMIN_PASSWORD:
        return jsonify({"ok": False, "error": "Wrong password"}), 401
    token = make_token("admin", is_admin=True)
    return jsonify({"ok": True, "token": token})

# ═════════════════════════════════════════════════════════════════════════════
#  CREDITS & PAYMENT
# ═════════════════════════════════════════════════════════════════════════════
@app.route("/api/payment/plans", methods=["GET"])
def payment_plans():
    return jsonify({
        "ok": True,
        "upi_id": UPI_ID,
        "plans": [
            {"id": "plan_50",  "credits": 1, "price": 50,  "label": "1 Credit  — ₹50"},
            {"id": "plan_100", "credits": 3, "price": 100, "label": "3 Credits — ₹100"},
        ]
    })

@app.route("/api/payment/submit-utr", methods=["POST"])
@require_auth
def submit_utr():
    data = request.json or {}
    utr    = (data.get("utr") or "").strip().upper()
    plan   = (data.get("plan") or "").strip()

    if not utr:
        return jsonify({"ok": False, "error": "UTR required"}), 400
    if not validate_utr(utr):
        return jsonify({"ok": False, "error": "Invalid UTR format (10-22 alphanumeric)"}), 400
    if plan not in ("plan_50", "plan_100"):
        return jsonify({"ok": False, "error": "Invalid plan"}), 400

    amount  = 50  if plan == "plan_50"  else 100
    credits = 1   if plan == "plan_50"  else 3

    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503

    # Check duplicate UTR
    cur = conn.cursor(cursor_factory=RealDictCursor)
    cur.execute("SELECT id,status FROM transactions WHERE utr=%s", (utr,))
    existing = cur.fetchone()
    if existing:
        cur.close(); conn.close()
        status_map = {"pending": "pending review", "approved": "already approved", "rejected": "rejected"}
        return jsonify({"ok": False, "error": f"UTR already submitted — {status_map.get(existing['status'], existing['status'])}"}), 409

    # Insert transaction
    cur.execute(
        "INSERT INTO transactions (username,utr,amount,credits,status) VALUES (%s,%s,%s,%s,'pending')",
        (request.username, utr, amount, credits)
    )
    conn.commit()
    cur.close(); conn.close()

    # Notify owner on Telegram
    notify_owner(
        f"💰 <b>New Payment</b>\n"
        f"User: <code>{request.username}</code>\n"
        f"UTR: <code>{utr}</code>\n"
        f"Amount: ₹{amount} → {credits} credit(s)\n\n"
        f"<b>/approve {utr}</b> — to approve\n"
        f"<b>/reject {utr}</b> — to reject"
    )

    return jsonify({"ok": True, "message": "UTR submitted — pending review. Credits will be added after approval."})

@app.route("/api/payment/history", methods=["GET"])
@require_auth
def payment_history():
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    cur = conn.cursor(cursor_factory=RealDictCursor)
    cur.execute(
        "SELECT id,utr,amount,credits,status,submitted_at,resolved_at FROM transactions WHERE username=%s ORDER BY submitted_at DESC LIMIT 20",
        (request.username,)
    )
    rows = cur.fetchall()
    cur.close(); conn.close()
    # Normalize: expose submitted_at as created_at for frontend compatibility
    result = []
    for r in rows:
        d = dict(r)
        d["created_at"] = str(d.get("submitted_at") or "")
        result.append(d)
    return jsonify({"ok": True, "history": result, "transactions": result})

# ═════════════════════════════════════════════════════════════════════════════
#  RESUBSCRIBE (credits-gated)
# ═════════════════════════════════════════════════════════════════════════════
@app.route("/api/resubscribe", methods=["POST"])
@require_auth
def web_resubscribe():
    data = request.json or {}
    email    = (data.get("email") or "").strip()
    username_garena = (data.get("garena_username") or "").strip()
    locale   = (data.get("locale") or "en-SG").strip()
    datadome = (data.get("datadome_cookie") or "").strip()

    if not email or not username_garena:
        return jsonify({"ok": False, "error": "Email and Garena username required"}), 400

    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503

    # Check credits
    user = get_user(conn, request.username)
    if not user:
        conn.close()
        return jsonify({"ok": False, "error": "User not found"}), 404
    if user["credits"] < 1:
        conn.close()
        return jsonify({"ok": False, "error": "Insufficient credits", "need_credits": True}), 402

    # Deduct 1 credit atomically
    cur = conn.cursor()
    cur.execute(
        "UPDATE users SET credits=credits-1 WHERE username=%s AND credits>0 RETURNING credits",
        (request.username,)
    )
    row = cur.fetchone()
    if not row:
        conn.rollback(); cur.close(); conn.close()
        return jsonify({"ok": False, "error": "Insufficient credits", "need_credits": True}), 402

    # Send OTP to Garena
    params = {
        "username": username_garena,
        "email": email,
        "locale": locale,
        "format": "json",
        "id": str(int(time.time() * 1000)),
    }
    headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0",
        "Origin": "https://auth.garena.com",
        "Referer": "https://auth.garena.com/",
    }
    if datadome:
        headers["Cookie"] = f"datadome={datadome}"

    try:
        r = _req.post(
            "https://auth.garena.com/api/send_register_code_email",
            data=params, headers=headers, timeout=15
        )
        if r.status_code == 403:
            # Refund credit
            cur.execute("UPDATE users SET credits=credits+1 WHERE username=%s", (request.username,))
            conn.commit(); cur.close(); conn.close()
            return jsonify({"ok": False, "captcha_required": True,
                            "captcha_url": "https://geo.captcha-delivery.com/captcha/"})
        if r.status_code == 429:
            cur.execute("UPDATE users SET credits=credits+1 WHERE username=%s", (request.username,))
            conn.commit(); cur.close(); conn.close()
            return jsonify({"ok": False, "error": "Rate limited — try again in a few minutes"})

        j = r.json()
        if j.get("result") == 0:
            # Log OTP send
            cur.execute(
                "INSERT INTO otp_log (username,email) VALUES (%s,%s)",
                (request.username, email)
            )
            conn.commit()
            # Return remaining credits
            cur2 = conn.cursor()
            cur2.execute("SELECT credits FROM users WHERE username=%s", (request.username,))
            cr = cur2.fetchone()
            cur2.close(); cur.close(); conn.close()
            return jsonify({"ok": True, "message": "OTP sent to your email!", "credits_remaining": cr[0] if cr else 0})

        # Garena error — refund
        cur.execute("UPDATE users SET credits=credits+1 WHERE username=%s", (request.username,))
        conn.commit(); cur.close(); conn.close()
        return jsonify({"ok": False, "error": j.get("msg") or j.get("error") or "Garena error"})

    except Exception as e:
        cur.execute("UPDATE users SET credits=credits+1 WHERE username=%s", (request.username,))
        conn.commit(); cur.close(); conn.close()
        return jsonify({"ok": False, "error": f"Network error: {str(e)}"})

# ═════════════════════════════════════════════════════════════════════════════
#  ADMIN ENDPOINTS
# ═════════════════════════════════════════════════════════════════════════════
@app.route("/api/admin/stats", methods=["GET"])
@require_admin
def admin_stats():
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    cur = conn.cursor(cursor_factory=RealDictCursor)

    cur.execute("SELECT COUNT(*) AS total FROM users")
    total_users = cur.fetchone()["total"]

    cur.execute("SELECT COUNT(*) AS total FROM users WHERE created_at > NOW() - INTERVAL '24 hours'")
    new_today = cur.fetchone()["total"]

    cur.execute("SELECT COUNT(*) AS total FROM otp_log WHERE sent_at > NOW() - INTERVAL '24 hours'")
    otp_today = cur.fetchone()["total"]

    cur.execute("SELECT COALESCE(SUM(amount),0) AS total FROM transactions WHERE status='approved'")
    total_revenue = cur.fetchone()["total"]

    cur.execute("SELECT COUNT(*) AS total FROM transactions WHERE status='pending'")
    pending_payments = cur.fetchone()["total"]

    cur.execute("""
        SELECT DATE(submitted_at) AS day, SUM(amount) AS revenue, COUNT(*) AS txns
        FROM transactions WHERE status='approved' AND submitted_at > NOW() - INTERVAL '7 days'
        GROUP BY DATE(submitted_at) ORDER BY day
    """)
    chart = cur.fetchall()

    cur.execute("""
        SELECT DATE(sent_at) AS day, COUNT(*) AS otps
        FROM otp_log WHERE sent_at > NOW() - INTERVAL '7 days'
        GROUP BY DATE(sent_at) ORDER BY day
    """)
    otp_chart = cur.fetchall()

    cur.execute("SELECT COUNT(*) AS total FROM users WHERE is_banned=FALSE")
    active_users = cur.fetchone()["total"]

    cur.execute("SELECT COALESCE(SUM(amount),0) AS total FROM transactions WHERE status='pending'")
    pending_revenue = cur.fetchone()["total"]

    cur.execute("SELECT COALESCE(SUM(credits),0) AS total FROM transactions WHERE status='approved'")
    credits_issued = cur.fetchone()["total"]

    cur.execute("SELECT COUNT(*) AS total FROM otp_log")
    credits_used = cur.fetchone()["total"]

    cur.close(); conn.close()
    return jsonify({
        "ok": True,
        "total_users": total_users,
        "active_users": int(active_users),
        "new_today": new_today,
        "otps_today": int(otp_today),
        "otp_today": int(otp_today),
        "total_revenue": int(total_revenue),
        "pending_revenue": int(pending_revenue),
        "pending_payments": pending_payments,
        "credits_issued": int(credits_issued),
        "credits_used": int(credits_used),
        "revenue_chart": [{"day": str(r["day"]), "revenue": int(r["revenue"]), "txns": r["txns"]} for r in chart],
        "otp_chart": [{"day": str(r["day"]), "otps": r["otps"]} for r in otp_chart],
    })

@app.route("/api/admin/users", methods=["GET"])
@require_admin
def admin_users():
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    search = request.args.get("q", "").strip()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    q = """
        SELECT u.id, u.username, u.email, u.credits, u.is_banned, u.is_admin, u.created_at,
               COUNT(o.id) AS otp_count
        FROM users u
        LEFT JOIN otp_log o ON o.username = u.username
        {where}
        GROUP BY u.id
        ORDER BY u.created_at DESC
        LIMIT 100
    """
    if search:
        cur.execute(
            q.format(where="WHERE u.username ILIKE %s OR u.email ILIKE %s"),
            (f"%{search}%", f"%{search}%")
        )
    else:
        cur.execute(q.format(where=""))
    rows = cur.fetchall()
    cur.close(); conn.close()
    return jsonify({"ok": True, "users": [dict(r) for r in rows]})

@app.route("/api/admin/ban", methods=["POST"])
@require_admin
def admin_ban():
    data = request.json or {}
    username = (data.get("username") or "").strip().lower()
    banned   = bool(data.get("banned", True))
    if not username:
        return jsonify({"ok": False, "error": "Username required"}), 400
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    cur = conn.cursor()
    cur.execute("UPDATE users SET is_banned=%s WHERE username=%s", (banned, username))
    conn.commit(); cur.close(); conn.close()
    return jsonify({"ok": True, "banned": banned, "username": username})

@app.route("/api/admin/add-credits", methods=["POST"])
@require_admin
def admin_add_credits():
    data = request.json or {}
    username = (data.get("username") or "").strip().lower()
    amount   = int(data.get("amount") or 0)
    if not username or amount == 0:
        return jsonify({"ok": False, "error": "Username and amount required"}), 400
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    cur = conn.cursor(cursor_factory=RealDictCursor)
    cur.execute("UPDATE users SET credits=credits+%s WHERE username=%s RETURNING credits", (amount, username))
    row = cur.fetchone()
    conn.commit(); cur.close(); conn.close()
    if not row:
        return jsonify({"ok": False, "error": "User not found"}), 404
    return jsonify({"ok": True, "username": username, "new_balance": row["credits"]})

@app.route("/api/admin/transactions", methods=["GET"])
@require_admin
def admin_transactions():
    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    status = request.args.get("status", "pending")
    cur = conn.cursor(cursor_factory=RealDictCursor)
    if status == "all":
        cur.execute("SELECT * FROM transactions ORDER BY submitted_at DESC LIMIT 200")
    else:
        cur.execute(
            "SELECT * FROM transactions WHERE status=%s ORDER BY submitted_at DESC LIMIT 100",
            (status,)
        )
    rows = cur.fetchall()
    cur.close(); conn.close()
    result = []
    for r in rows:
        d = dict(r)
        d["created_at"] = str(d.get("submitted_at") or "")
        result.append(d)
    return jsonify({"ok": True, "transactions": result})

@app.route("/api/admin/approve-utr", methods=["POST"])
@require_admin
def admin_approve_utr():
    data = request.json or {}
    utr    = (data.get("utr") or "").strip().upper()
    action = (data.get("action") or "approve").strip()  # approve | reject
    if not utr:
        return jsonify({"ok": False, "error": "UTR required"}), 400

    conn = get_db()
    if not conn:
        return jsonify({"ok": False, "error": "DB unavailable"}), 503
    cur = conn.cursor(cursor_factory=RealDictCursor)
    cur.execute("SELECT * FROM transactions WHERE utr=%s AND status='pending'", (utr,))
    txn = cur.fetchone()
    if not txn:
        cur.close(); conn.close()
        return jsonify({"ok": False, "error": "Transaction not found or already resolved"}), 404

    if action == "approve":
        cur.execute(
            "UPDATE transactions SET status='approved', resolved_at=NOW() WHERE utr=%s",
            (utr,)
        )
        cur.execute(
            "UPDATE users SET credits=credits+%s WHERE username=%s RETURNING credits",
            (txn["credits"], txn["username"])
        )
        new_bal = cur.fetchone()
        conn.commit()
        cur.close(); conn.close()
        notify_owner(f"✅ Approved UTR {utr} — {txn['username']} got {txn['credits']} credit(s). New balance: {new_bal['credits'] if new_bal else '?'}")
        return jsonify({"ok": True, "action": "approved", "username": txn["username"], "credits_added": txn["credits"]})
    else:
        cur.execute(
            "UPDATE transactions SET status='rejected', resolved_at=NOW() WHERE utr=%s",
            (utr,)
        )
        conn.commit(); cur.close(); conn.close()
        notify_owner(f"❌ Rejected UTR {utr} — {txn['username']}")
        return jsonify({"ok": True, "action": "rejected", "username": txn["username"]})

# ═════════════════════════════════════════════════════════════════════════════
#  GARENA BIND ENDPOINTS (bot-facing, API key protected)
# ═════════════════════════════════════════════════════════════════════════════
def _garena(endpoint, body):
    hdrs = {"Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0"}
    try:
        r = _req.post("https://api.garena.com" + endpoint, data=body, headers=hdrs, timeout=15)
        return r.json()
    except Exception as e:
        return {"ok": False, "error": str(e)}

@app.route("/api/bind_info", methods=["POST"])
@require_api_key
def bind_info():
    d = request.json or {}
    j = _garena("/openapi/account/bindInfo/get", {"access_token": d.get("access_token","")})
    if j.get("code") == 0:
        bd = j.get("data", {})
        return jsonify({"ok": True, "data": {
            "email": bd.get("email"), "mobile": bd.get("mobile"),
            "email_to_be": bd.get("emailToBe"),
            "secondary_password_set": bd.get("secondaryPasswordSet"),
            "request_exec_countdown": bd.get("requestExecCountdown", 0),
        }})
    return jsonify({"ok": False, "error": j.get("message", "Unknown error"), "code": j.get("code")})

@app.route("/api/bind_email/send_otp", methods=["POST"])
@require_api_key
def bind_email_send_otp():
    d = request.json or {}
    j = _garena("/openapi/account/bindEmail/sendOtp",
                {"access_token": d.get("access_token",""), "email": d.get("email","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/bind_email/verify_otp", methods=["POST"])
@require_api_key
def bind_email_verify_otp():
    d = request.json or {}
    j = _garena("/openapi/account/bindEmail/verifyOtp",
                {"access_token": d.get("access_token",""),
                 "email": d.get("email",""), "otp": d.get("otp","")})
    if j.get("code") == 0:
        return jsonify({"ok": True, "verifier_token": j.get("data",{}).get("verifierToken","")})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/bind_email/create", methods=["POST"])
@require_api_key
def bind_email_create():
    d = request.json or {}
    body = {"access_token": d.get("access_token",""),
            "email": d.get("email",""), "verifier_token": d.get("verifier_token","")}
    if d.get("security_code"):
        body["security_code"] = d["security_code"]
    j = _garena("/openapi/account/bindEmail/create", body)
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/unbind_email/send_otp", methods=["POST"])
@require_api_key
def unbind_send_otp():
    d = request.json or {}
    j = _garena("/openapi/account/unbindEmail/sendOtp",
                {"access_token": d.get("access_token",""), "email": d.get("email","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/unbind_email/verify_identity", methods=["POST"])
@require_api_key
def unbind_verify():
    d = request.json or {}
    body = {"access_token": d.get("access_token",""), "email": d.get("email","")}
    if d.get("otp"):        body["otp"] = d["otp"]
    if d.get("security_code"): body["security_code"] = d["security_code"]
    j = _garena("/openapi/account/unbindEmail/verifyIdentity", body)
    if j.get("code") == 0:
        return jsonify({"ok": True, "identity_token": j.get("data",{}).get("identityToken","")})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/unbind_email/create", methods=["POST"])
@require_api_key
def unbind_create():
    d = request.json or {}
    j = _garena("/openapi/account/unbindEmail/create",
                {"access_token": d.get("access_token",""),
                 "identity_token": d.get("identity_token","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/change_email/send_otp_old", methods=["POST"])
@require_api_key
def change_send_otp_old():
    d = request.json or {}
    j = _garena("/openapi/account/changeEmail/sendOtpOld",
                {"access_token": d.get("access_token",""), "email": d.get("email","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/change_email/verify_identity", methods=["POST"])
@require_api_key
def change_verify_identity():
    d = request.json or {}
    j = _garena("/openapi/account/changeEmail/verifyIdentity",
                {"access_token": d.get("access_token",""),
                 "email": d.get("email",""), "otp": d.get("otp","")})
    if j.get("code") == 0:
        return jsonify({"ok": True, "identity_token": j.get("data",{}).get("identityToken","")})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/change_email/send_otp_new", methods=["POST"])
@require_api_key
def change_send_otp_new():
    d = request.json or {}
    j = _garena("/openapi/account/changeEmail/sendOtpNew",
                {"access_token": d.get("access_token",""), "new_email": d.get("new_email","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/change_email/verify_otp_new", methods=["POST"])
@require_api_key
def change_verify_otp_new():
    d = request.json or {}
    j = _garena("/openapi/account/changeEmail/verifyOtpNew",
                {"access_token": d.get("access_token",""),
                 "new_email": d.get("new_email",""), "otp": d.get("otp","")})
    if j.get("code") == 0:
        return jsonify({"ok": True, "verifier_token": j.get("data",{}).get("verifierToken","")})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/change_email/create", methods=["POST"])
@require_api_key
def change_create():
    d = request.json or {}
    j = _garena("/openapi/account/changeEmail/create", {
        "access_token": d.get("access_token",""),
        "new_email": d.get("new_email",""),
        "identity_token": d.get("identity_token",""),
        "verifier_token": d.get("verifier_token",""),
    })
    if j.get("code") == 0:
        return jsonify({"ok": True, "data": j.get("data",{})})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/cancel_bind", methods=["POST"])
@require_api_key
def cancel_bind():
    d = request.json or {}
    j = _garena("/openapi/account/bindEmail/cancel", {"access_token": d.get("access_token","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/check_recovery", methods=["POST"])
@require_api_key
def check_recovery():
    d = request.json or {}
    j = _garena("/openapi/account/recoveryEmail/get", {"access_token": d.get("access_token","")})
    if j.get("code") == 0:
        bd = j.get("data", {})
        return jsonify({"ok": True,
                        "email": bd.get("email"),
                        "email_to_be": bd.get("emailToBe"),
                        "countdown_seconds": bd.get("requestExecCountdown", 0)})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/get_eat", methods=["POST"])
@require_api_key
def get_eat():
    d = request.json or {}
    j = _garena("/openapi/oauth/token/get", {"access_token": d.get("access_token","")})
    if j.get("code") == 0:
        return jsonify({"ok": True, "eat": j.get("data",{}).get("eat","")})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/revoke_token", methods=["POST"])
@require_api_key
def revoke_token():
    d = request.json or {}
    j = _garena("/openapi/oauth/token/revoke", {"access_token": d.get("access_token","")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/token_details", methods=["POST"])
@require_api_key
def token_details():
    """Return UID, nickname, region and other info for a given access_token."""
    d = request.json or {}
    token = d.get("access_token", "")
    # Get user info from Garena
    j = _garena("/openapi/user/info/get", {"access_token": token})
    if j.get("code") == 0:
        data = j.get("data", {})
        return jsonify({
            "ok": True,
            "data": {
                "uid":          data.get("uid") or data.get("userId") or data.get("open_id"),
                "nickname":     data.get("nickname") or data.get("name"),
                "region":       data.get("region") or data.get("serverRegion"),
                "account_type": data.get("accountType") or data.get("account_type"),
                "level":        data.get("level"),
                "exp":          data.get("exp"),
            }
        })
    return jsonify({"ok": False, "error": j.get("message") or "Failed to fetch token details", "code": j.get("code")})

@app.route("/api/update_bio", methods=["POST"])
@require_api_key
def update_bio():
    """Short bio via access_token (bot calls this for UpdateBio feature)."""
    d = request.json or {}
    access_token = d.get("access_token", "")
    bio = d.get("bio", "")
    # Try plain first; fall back to AES if endpoint requires it
    j = _garena("/openapi/user/bio/update", {"access_token": access_token, "bio": bio})
    if j.get("code") == 0:
        return jsonify({"ok": True})
    # AES fallback
    if AES_AVAILABLE:
        try:
            cipher = AES.new(AES_KEY, AES.MODE_CBC, AES_IV)
            encrypted = base64.b64encode(cipher.encrypt(pad(bio.encode(), AES.block_size))).decode()
            j2 = _garena("/openapi/user/bio/update",
                         {"access_token": access_token, "bio": encrypted})
            return jsonify({"ok": j2.get("code") == 0, "error": j2.get("message"), "code": j2.get("code")})
        except Exception as e:
            return jsonify({"ok": False, "error": str(e)})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

# ── NEW: Player info endpoint (platform, visit, bio) ─────────────────────────
# Calls Garena's GetPlayerPersonalShow proto API.
# Region → server host mapping (best-effort; verify on actual traffic).
_FF_HOSTS = {
    "IND": "https://client.ind.freefire.garena.com",
    "BD":  "https://client.bd.freefire.garena.com",
    "PK":  "https://client.pk.freefire.garena.com",
    "SG":  "https://client.sg.freefire.garena.com",
    "BR":  "https://client.br.freefire.garena.com",
    "RU":  "https://client.ru.freefire.garena.com",
    "ID":  "https://client.id.freefire.garena.com",
    "TW":  "https://client.tw.freefire.garena.com",
    "TH":  "https://client.th.freefire.garena.com",
    "VN":  "https://client.vn.freefire.garena.com",
    "US":  "https://client.us.freefire.garena.com",
    "ME":  "https://client.me.freefire.garena.com",
    "CIS": "https://client.cis.freefire.garena.com",
}
_FF_HEADERS = {
    "Content-Type": "application/json",
    "User-Agent": "Dalvik/2.1.0 (Linux; U; Android 9; SM-G975F Build/PPR1.180610.011)",
}

def _ff_player(uid: str, region: str) -> dict:
    """
    Fetch player info from Garena's internal FF API.
    Returns parsed dict or {"ok": False, "error": "..."}.
    Endpoint: POST /GetPlayerPersonalShow  (region-specific host)
    -- IMPORTANT: exact endpoint path & payload must be confirmed from actual
       network traffic. This is based on community research; verify before deploy.
    """
    host = _FF_HOSTS.get(region.upper(), _FF_HOSTS["IND"])
    url  = f"{host}/GetPlayerPersonalShow"
    payload = {"uid": int(uid), "region": region.upper()}
    try:
        r = _req.post(url, json=payload, headers=_FF_HEADERS, timeout=12)
        data = r.json()
        # Garena wraps in {"basicInfo": {...}, "socialinfo": {...}, ...}
        basic  = data.get("basicInfo", data)
        social = data.get("socialinfo", {})
        return {
            "ok": True,
            "uid":          basic.get("accountId") or uid,
            "nickname":     basic.get("nickname") or basic.get("name", ""),
            "level":        basic.get("level", 0),
            "exp":          basic.get("exp", 0),
            "region":       basic.get("region", region),
            "externaltype": basic.get("externaltype", 0),   # platform
            "account_type": basic.get("accountType", 0),
            "bio_msg":      basic.get("selfSignature") or social.get("selfSignature", ""),
            "visit_count":  social.get("profilevisitCount", 0),
            "like_count":   social.get("likeCount", 0),
            "guild_name":   data.get("clanBasicInfo", {}).get("clanName", ""),
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}

@app.route("/api/ff_info", methods=["GET"])
@require_api_key
def ff_info():
    """GET /api/ff_info?uid=&region=  — used by bot for platform/visit/bio."""
    uid    = request.args.get("uid", "").strip()
    region = request.args.get("region", "IND").strip().upper()
    if not uid.isdigit():
        return jsonify({"ok": False, "error": "Invalid UID"}), 400
    return jsonify(_ff_player(uid, region))

# ── NEW: Send visit ───────────────────────────────────────────────────────────
@app.route("/api/send_visit", methods=["POST"])
@require_api_key
def send_visit():
    """POST {uid, region} — sends a profile visit to that player."""
    d      = request.json or {}
    uid    = str(d.get("uid", "")).strip()
    region = d.get("region", "IND").strip().upper()
    if not uid.isdigit():
        return jsonify({"ok": False, "error": "Invalid UID"}), 400
    host = _FF_HOSTS.get(region, _FF_HOSTS["IND"])
    try:
        r = _req.post(f"{host}/VisitProfile",
                      json={"visitorId": 0, "profileId": int(uid)},
                      headers=_FF_HEADERS, timeout=10)
        data = r.json()
        return jsonify({"ok": True, "data": data})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)})

# ── NEW: Set long bio ─────────────────────────────────────────────────────────
@app.route("/api/set_long_bio", methods=["POST"])
@require_api_key
def set_long_bio():
    """POST {access_token, bio} — sets long bio via Garena openapi."""
    d = request.json or {}
    j = _garena("/openapi/user/longbio/update",
                {"access_token": d.get("access_token", ""), "bio": d.get("bio", "")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

# ── NEW: Get token details (FIXED: Changed function name to avoid duplicate) ──
@app.route("/api/token_details", methods=["POST"])
@require_api_key
def get_token_details():
    """POST {access_token} — returns UID, nickname, region from token."""
    d = request.json or {}
    j = _garena("/openapi/user/info/get", {"access_token": d.get("access_token", "")})
    if j.get("code") == 0:
        info = j.get("data", {})
        return jsonify({"ok": True, "data": {
            "uid":          info.get("uid") or info.get("accountId"),
            "nickname":     info.get("nickname") or info.get("name"),
            "region":       info.get("region"),
            "account_type": info.get("accountType"),
            "level":        info.get("level"),
            "exp":          info.get("exp"),
        }})
    return jsonify({"ok": False, "error": j.get("message"), "code": j.get("code")})

# ── NEW: Send single unsubscribe OTP ─────────────────────────────────────────
@app.route("/api/send_unsubscribe_otp", methods=["POST"])
@require_api_key
def send_unsubscribe_otp():
    """POST {access_token} — triggers single unsubscribe OTP to bound email."""
    d = request.json or {}
    j = _garena("/openapi/account/resubscribe/sendOtp",
                {"access_token": d.get("access_token", "")})
    return jsonify({"ok": j.get("code") == 0, "error": j.get("message"), "code": j.get("code")})

@app.route("/api/how_to_use", methods=["GET"])
def how_to_use():
    guide = (
        "Garena Bind Manager — How to Use\n"
        "──────────────────────────────────\n"
        "1. Bind Info      : Get account email & security info\n"
        "2. Add Recovery   : Add recovery email\n"
        "3. Unbind Email   : Remove bound email (OTP or security code)\n"
        "4. Change Email   : Change to new email (verify both)\n"
        "5. Cancel Email   : Cancel pending email bind request\n"
        "6. Check Recovery : View recovery email status\n"
        "7. EAT → Token    : Exchange EAT for Access Token\n"
        "8. Revoke Token   : Invalidate Access Token\n"
        "9. Resubscribe    : Send OTP to re-activate email notifications\n"
        "──────────────────────────────────\n"
        "Need help? Contact @StillRare"
    )
    return jsonify({"ok": True, "guide": guide})

# ── Serve files from public/ (QR codes etc.) ─────────────────────────────────
PUBLIC_DIR = os.path.join(os.path.dirname(__file__), "public")
@app.route("/public/<path:filename>")
def serve_public(filename):
    return send_from_directory(PUBLIC_DIR, filename)

# React's vite build copies public/ into dist/ automatically,
# so /qr_50.jpg and /qr_100.jpg will also work from dist/ after build.

# ── SPA fallback (serve React app for all non-API routes) ────────────────────
@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path):
    if path and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    index = os.path.join(app.static_folder, "index.html")
    if os.path.exists(index):
        return send_from_directory(app.static_folder, "index.html")
    return jsonify({"status": "Garena API running", "ui": "Build React app and place dist/ here"})

# ── Startup ───────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)

# For gunicorn: init DB on import
with app.app_context():
    try:
        init_db()
    except Exception as e:
        log.warning(f"DB init skipped: {e}")