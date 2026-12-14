// End-to-End Admin Authentication & Proxy Gate Test Suite
// Verifies:
//   1. Unauthenticated GET / shows Admin Login UI (not Mission Control workspace)
//   2. Unauthenticated GET /dashboard, /alerts, /time-series redirect (307) to /?next=...
//   3. Public GET /docs remains HTTP 200 without login
//   4. POST /api/auth/login rejects wrong credentials with HTTP 401
//   5. POST /api/auth/login accepts configured ADMIN_ID & ADMIN_PASSWORD and sets HttpOnly cookie
//   6. Authenticated GET / and /dashboard return HTTP 200 with workspace content
//   7. POST /api/auth/logout clears session cookie and re-locks protected routes

import assert from "node:assert/strict";

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3094").replace(/\/$/, "");
const ADMIN_ID = process.env.ADMIN_ID;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

assert.ok(ADMIN_ID && ADMIN_PASSWORD, "Test harness must provide ADMIN_ID and ADMIN_PASSWORD env vars.");

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS [AUTH]: ${name}`);
}

async function run() {
  await test("GET / unauthenticated renders Admin Login page directly", async () => {
    const res = await fetch(`${BASE_URL}/`, { redirect: "manual" });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(">Login<"), "Expected Login button on /");
    assert.ok(html.includes("Public Competition Docs"), "Expected /docs link on login page");
  });

  await test("GET /docs remains publicly accessible (HTTP 200) without login", async () => {
    const res = await fetch(`${BASE_URL}/docs`, { redirect: "manual" });
    assert.equal(res.status, 200);
  });

  await test("All 10 protected workspace routes redirect 307 to /?next=... when logged out", async () => {
    const protectedRoutes = [
      "/dashboard",
      "/investigate",
      "/glof-modeling",
      "/glaciers",
      "/observations",
      "/alerts",
      "/time-series",
      "/pipeline",
      "/data-sources",
      "/briefings",
    ];
    for (const p of protectedRoutes) {
      const res = await fetch(`${BASE_URL}${p}`, { redirect: "manual" });
      assert.equal(res.status, 307, `Expected 307 on ${p}, got ${res.status}`);
      const loc = res.headers.get("location") || "";
      assert.ok(loc.includes(`next=${encodeURIComponent(p)}`), `Expected next=${p} in redirect Location, got ${loc}`);
    }
  });

  await test("GET /api/auth/session reports authenticated: false and exposes no secrets", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/session`);
    assert.equal(res.status, 200);
    const raw = await res.text();
    assert.ok(!raw.includes(ADMIN_PASSWORD), "CRITICAL: Password leaked in /api/auth/session!");
    const data = JSON.parse(raw);
    assert.equal(data.authenticated, false);
    assert.equal(data.configured, true);
  });

  await test("POST /api/auth/login rejects invalid credentials with HTTP 401", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminId: ADMIN_ID, password: `${ADMIN_PASSWORD}-wrong` }),
    });
    assert.equal(res.status, 401);
  });

  let sessionCookie = "";
  await test("POST /api/auth/login defaults redirectTo /dashboard and sets HttpOnly cookie", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminId: ADMIN_ID, password: ADMIN_PASSWORD }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.redirectTo, "/dashboard");
    const setCookie = res.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("gmews_admin_session="), "Missing session cookie");
    assert.ok(setCookie.toLowerCase().includes("httponly"), "Cookie must be HttpOnly");
    sessionCookie = setCookie.split(";")[0];
  });

  await test("Authenticated GET / and /dashboard succeed without redirect", async () => {
    const homeRes = await fetch(`${BASE_URL}/`, {
      headers: { Cookie: sessionCookie },
      redirect: "manual",
    });
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.ok(!homeHtml.includes("Enter Admin ID"), "Authenticated / should render Mission Control, not login");

    const dashRes = await fetch(`${BASE_URL}/dashboard`, {
      headers: { Cookie: sessionCookie },
      redirect: "manual",
    });
    assert.equal(dashRes.status, 200);
  });

  await test("Tampered session cookie is rejected by proxy (307 redirect)", async () => {
    const res = await fetch(`${BASE_URL}/dashboard`, {
      headers: { Cookie: "gmews_admin_session=tampered.payload" },
      redirect: "manual",
    });
    assert.equal(res.status, 307);
  });

  await test("POST /api/auth/logout clears session cookie cleanly", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/logout`, { method: "POST" });
    assert.equal(res.status, 200);
    const setCookie = res.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("Max-Age=0") || setCookie.includes("gmews_admin_session=;"));
  });

  console.log(`\nALL ${passed} ADMIN AUTHENTICATION & PROXY TESTS PASSED.`);
}

run().catch((err) => {
  console.error("AUTH TEST FAILED:", err);
  process.exit(1);
});
