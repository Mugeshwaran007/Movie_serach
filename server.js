require("dotenv").config();
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
const cors = require("cors");

const app = express();
app.use(cors());

const client = new MongoClient(process.env.MONGO_URI);

let movies;

// ✅ START SERVER ONLY AFTER DB CONNECT
async function start() {
  try {
    await client.connect();

    const db = client.db("my_movies");
    movies = db.collection("movies");

    console.log("✅ MongoDB connected");

    // 🚀 START SERVER HERE (IMPORTANT)
    app.listen(process.env.PORT || 5000, () =>
      console.log(`🚀 Server running on port ${process.env.PORT || 5000}`)
    );

  } catch (err) {
    console.error("❌ DB Connection Error:", err);
  }
}

start();


// 🔍 SEARCH
app.get("/search", async (req, res) => {
  if (!movies) return res.status(500).json({ error: "DB not ready" });

  const q = req.query.q;
  if (!q) return res.json([]);

  try {
    const searchResults = await movies.aggregate([
      {
        $search: {
          index: "default",
          compound: {
            should: [
              {
                autocomplete: {
                  query: q,
                  path: "title",
                  fuzzy: { maxEdits: 2 }
                }
              },
              {
                text: {
                  query: q,
                  path: "actors",
                  fuzzy: { maxEdits: 2 }
                }
              },
              {
                text: {
                  query: q,
                  path: "director"
                }
              },
              {
                text: {
                  query: q,
                  path: "genres"
                }
              }
            ]
          }
        }
      },
      {
        $addFields: {
          score: { $meta: "searchScore" }
        }
      },
      {
        $sort: { score: -1 }
      },
      { $limit: 20 }
    ]).toArray();

    // 🔢 NUMBER SEARCH
    const num = parseFloat(q);
    let extraResults = [];

    if (!isNaN(num)) {
      if (q.length === 4) {
        extraResults = await movies.find({ year: num }).limit(10).toArray();
      } else {
        extraResults = await movies.find({ rating: { $gte: num } }).limit(10).toArray();
      }
    }

    // 🔥 REMOVE DUPLICATES
    const allResults = [...searchResults, ...extraResults];
    const seen = new Set();
    const finalResults = [];

    for (let movie of allResults) {
      const id = movie._id.toString();
      if (!seen.has(id)) {
        seen.add(id);
        finalResults.push(movie);
      }
    }

    // 🔥 SORT
    finalResults.sort((a, b) => (b.rating || 0) - (a.rating || 0));

    res.json(finalResults.slice(0, 20));

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// 🔥 TRENDING
app.get("/trending", async (req, res) => {
  if (!movies) return res.status(500).json({ error: "DB not ready" });

  const data = await movies.find()
    .sort({ rating: -1 })
    .limit(15)
    .toArray();

  res.json(data);
});


// 🎬 MOVIE DETAIL
app.get("/movie/:id", async (req, res) => {
  if (!movies) return res.status(500).json({ error: "DB not ready" });

  const movie = await movies.findOne({
    _id: new ObjectId(req.params.id)
  });

  res.json(movie);
});