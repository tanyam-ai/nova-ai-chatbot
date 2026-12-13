
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// Initialize Firebase Admin only once
function getFirebaseAuth() {
  if (getApps().length === 0) {
    const encodedServiceAccount =
      process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;

    if (!encodedServiceAccount) {
      throw new Error("Firebase server credentials are missing.");
    }

    const serviceAccount = JSON.parse(
      Buffer.from(encodedServiceAccount, "base64").toString("utf8")
    );

    initializeApp({
      credential: cert(serviceAccount),
    });
  }

  return getAuth();
}

// Basic in-memory rate limiter.
// Note: This is suitable for local testing, not distributed production use.
const rateLimitStore = new Map();

function checkRateLimit(uid) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxRequests = 10;

  const previous = rateLimitStore.get(uid);

  if (!previous || now - previous.start > windowMs) {
    rateLimitStore.set(uid, {
      start: now,
      count: 1,
    });
    return true;
  }

  if (previous.count >= maxRequests) {
    return false;
  }

  previous.count++;
  return true;
}

export default async function handler(req, res) {
  // Only accept POST requests
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed.",
    });
  }

  try {
    // Verify Firebase authentication token
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required.",
      });
    }

    const token = authorization.slice(7);

    if (!token || token.length > 10000) {
      return res.status(401).json({
        error: "Invalid authentication token.",
      });
    }

    const firebaseAuth = getFirebaseAuth();

    const decodedToken = await firebaseAuth.verifyIdToken(token);

    const uid = decodedToken.uid;

    // Rate limiting
    if (!checkRateLimit(uid)) {
      return res.status(429).json({
        error: "Too many requests. Please wait a minute.",
      });
    }

    // Validate request body
    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Please provide a valid conversation.",
      });
    }

    if (messages.length > 20) {
      return res.status(400).json({
        error: "Conversation is too long.",
      });
    }

    const allowedMessages = messages.map((message) => {
      if (
        !message ||
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" ||
        !message.content.trim() ||
        message.content.length > 4000
      ) {
        throw new Error("INVALID_MESSAGE");
      }

      return {
        role: message.role,
        content: message.content.trim(),
      };
    });

    if (allowedMessages[allowedMessages.length - 1].role !== "user") {
      return res.status(400).json({
        error: "The latest message must be from the user.",
      });
    }

    // Verify Groq configuration
    const apiKey = process.env.GROQ_API_KEY;
    const model = process.env.GROQ_MODEL;

    if (!apiKey || !model) {
      throw new Error("AI configuration is missing.");
    }

    // Call Groq from the backend only
    const groqResponse = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You are Nova AI, a helpful, accurate and friendly AI assistant.",
            },
            ...allowedMessages,
          ],
          temperature: 0.7,
          max_tokens: 1024,
        }),
        signal: AbortSignal.timeout(30000),
      }
    );

    if (!groqResponse.ok) {
      console.error("Groq API returned status:", groqResponse.status);

      return res.status(502).json({
        error: "AI service is temporarily unavailable.",
      });
    }

    const data = await groqResponse.json();

    const reply = data.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("INVALID_AI_RESPONSE");
    }

    return res.status(200).json({
      reply,
    });
  } catch (error) {
    if (error.message === "INVALID_MESSAGE") {
      return res.status(400).json({
        error: "One or more messages are invalid.",
      });
    }

    if (
      error.code === "auth/argument-error" ||
      error.code === "auth/id-token-expired" ||
      error.code === "auth/invalid-id-token"
    ) {
      return res.status(401).json({
        error: "Your session is invalid. Please sign in again.",
      });
    }

    console.error("Chat API error:", error.message);

    return res.status(500).json({
      error: "Something went wrong. Please try again.",
    });
  }
}
