"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const cookieParser = require("cookie-parser");
const { createClientCorsMiddleware } = require("../utils/clientCors");

test("credentialed cookie mutations reject unapproved browser origins before route execution", async () => {
  const app = express();
  let mutationCount = 0;

  app.use(cookieParser());
  app.use(createClientCorsMiddleware(["https://erp.example.test"]));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.post("/api/mutate", (req, res) => {
    mutationCount += 1;
    return res.json({ success: true, mutationCount, cookieReceived: Boolean(req.cookies?.token) });
  });
  app.use((err, req, res, next) => {
    res.status(500).json({ success: false, message: "Request origin rejected" });
  });

  const server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    instance.once("error", reject);
  });
  const baseUrl = "http://127.0.0.1:" + server.address().port;

  try {
    const blocked = await fetch(baseUrl + "/api/mutate", {
      method: "POST",
      headers: {
        Origin: "https://attacker.example",
        Cookie: "token=synthetic-auth-cookie",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "action=delete"
    });
    assert.equal(blocked.status, 500);
    assert.equal(blocked.headers.get("access-control-allow-origin"), null);
    assert.equal(mutationCount, 0, "a disallowed Origin must never reach the mutation handler");

    const preflight = await fetch(baseUrl + "/api/mutate", {
      method: "OPTIONS",
      headers: {
        Origin: "https://attacker.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type"
      }
    });
    assert.equal(preflight.status, 500);
    assert.equal(mutationCount, 0);

    const allowed = await fetch(baseUrl + "/api/mutate", {
      method: "POST",
      headers: {
        Origin: "https://erp.example.test",
        Cookie: "token=synthetic-auth-cookie",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ action: "allowed" })
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get("access-control-allow-origin"), "https://erp.example.test");
    assert.equal(allowed.headers.get("access-control-allow-credentials"), "true");
    assert.equal(mutationCount, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
