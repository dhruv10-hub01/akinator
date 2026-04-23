import mongoose from 'mongoose'

const QuestionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    text: { type: String, required: true },
    type: { type: String, required: true, enum: ['boolean', 'categorical'] },
    options: { type: [String], default: [] }, // for categorical

    // Optional weight (lets you bias strong questions if desired)
    weight: { type: Number, default: 1 },
    enabled: { type: Boolean, default: true },
    source: { type: String, default: 'seed' }, // seed | llm | user
  },
  { timestamps: true },
)

export const Question =
  mongoose.models.Question || mongoose.model('Question', QuestionSchema)

