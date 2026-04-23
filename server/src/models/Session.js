import mongoose from 'mongoose'

const AnswerSchema = new mongoose.Schema(
  {
    questionKey: { type: String, required: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null }, // true/false/string/null
  },
  { _id: false },
)

const SessionSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['active', 'guessed', 'finished'],
      default: 'active',
    },
    answers: { type: [AnswerSchema], default: [] },
    topGuess: {
      characterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Character' },
      probability: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
)

export const Session =
  mongoose.models.Session || mongoose.model('Session', SessionSchema)

