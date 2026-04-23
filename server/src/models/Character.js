import mongoose from 'mongoose'

const CharacterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, index: true },
    imageUrl: { type: String, default: null },
    wiki: {
      extract: { type: String, default: null },
      pageUrl: { type: String, default: null },
      lastFetchedAt: { type: Date, default: null },
    },

    // A few "standard" fields (easy to query + seed)
    isReal: { type: Boolean, default: null },
    isFictional: { type: Boolean, default: null },
    gender: { type: String, default: null }, // e.g. "male" | "female" | "nonbinary"
    profession: { type: String, default: null }, // e.g. "actor" | "politician" | "athlete" ...
    nationality: { type: String, default: null }, // e.g. "USA" | "India"
    era: { type: String, default: null }, // e.g. "ancient" | "1900s" | "modern"

    // Flexible attributes (boolean / categorical / multi)
    attributes: { type: mongoose.Schema.Types.Mixed, default: {} },

    // Optional: embedding used for vector similarity reranking
    embedding: { type: [Number], default: null },
    embeddingModel: { type: String, default: null },

    stats: {
      timesGuessed: { type: Number, default: 0 },
      timesCorrect: { type: Number, default: 0 },
      timesLearnedFromUser: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
)

CharacterSchema.index({ name: 'text' })

export const Character =
  mongoose.models.Character || mongoose.model('Character', CharacterSchema)

