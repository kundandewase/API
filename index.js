// index.js
// GLOBAL TREND – API Integration Assignment
// Public API used: https://jsonplaceholder.typicode.com
//
// Features:
// - Fetch data from two endpoints: /posts and /users
// - In-memory caching with TTL
// - List posts with filters
// - Get single post by ID with author details
// - Basic error handling for network issues, timeouts, invalid data

const express = require("express");
const axios = require("axios");

const app = express();
const PORT = process.env.PORT || 3000;

// Base URL of the public API
const API_BASE_URL = "https://jsonplaceholder.typicode.com";

// Simple in-memory cache object
// Structure: { posts: { data: [...], fetchedAt: timestamp }, users: {...} }
const cache = {
  posts: { data: null, fetchedAt: 0 },
  users: { data: null, fetchedAt: 0 },
};

// Cache Time-To-Live (TTL) in milliseconds (5 minutes)
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Utility: check if cached data for a key is still valid.
 */
function isCacheValid(key) {
  const entry = cache[key];
  if (!entry || !entry.data) return false;
  const age = Date.now() - entry.fetchedAt;
  return age < CACHE_TTL_MS;
}

/**
 * Utility: fetch data from API with caching.
 * - key: "posts" or "users"
 * - url: API endpoint URL
 */
async function fetchWithCache(key, url) {
  if (isCacheValid(key)) {
    return cache[key].data;
  }

  try {
    const response = await axios.get(url, {
      timeout: 5000, // 5-second timeout
    });

    // Basic validation: ensure response data is an array
    if (!Array.isArray(response.data)) {
      throw new Error("Invalid response format: expected an array");
    }

    cache[key] = {
      data: response.data,
      fetchedAt: Date.now(),
    };

    return response.data;
  } catch (error) {
    // Normalize error messages
    if (error.code === "ECONNABORTED") {
      throw new Error("Request to external API timed out");
    } else if (error.response) {
      throw new Error(
        `External API responded with status ${error.response.status}`
      );
    } else {
      throw new Error("Network error while calling external API");
    }
  }
}

/**
 * GET /posts
 * List posts with optional filters:
 *   - userId: filter by author (e.g. /posts?userId=1)
 *   - title: substring search in title (e.g. /posts?title=lorem)
 * 
 */
app.get("/", (req, res) => {
  res.send("API is running. Try /posts or /users");
});

app.get("/posts", async (req, res, next) => {
  try {
    const { userId, title } = req.query;

    const posts = await fetchWithCache("posts", `${API_BASE_URL}/posts`);

    let filtered = posts;

    if (userId) {
      filtered = filtered.filter((p) => String(p.userId) === String(userId));
    }

    if (title) {
      const q = title.toLowerCase();
      filtered = filtered.filter((p) =>
        (p.title || "").toLowerCase().includes(q)
      );
    }

    res.json({
      count: filtered.length,
      filters: { userId, title },
      data: filtered,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /posts/:id
 * Show detailed view of a single post by ID.
 * Also joins user data (author) from /users endpoint.
 */
app.get("/posts/:id", async (req, res, next) => {
  try {
    const postId = req.params.id;

    const posts = await fetchWithCache("posts", `${API_BASE_URL}/posts`);
    const users = await fetchWithCache("users", `${API_BASE_URL}/users`);

    const post = posts.find((p) => String(p.id) === String(postId));
    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    const author = users.find((u) => String(u.id) === String(post.userId));

    res.json({
      post,
      author: author || null, // in case user info is missing
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /users
 * Simple listing of users to demonstrate second endpoint usage.
 */
app.get("/users", async (req, res, next) => {
  try {
    const users = await fetchWithCache("users", `${API_BASE_URL}/users`);
    res.json({
      count: users.length,
      data: users,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Global error-handling middleware.
 * Catches errors from routes and sends a clean JSON response.
 */
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(500).json({
    error: "Internal Server Error",
    message: err.message,
  });
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
