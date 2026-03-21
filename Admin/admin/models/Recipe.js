const mongoose = require('mongoose');

const recipeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    ingredients: [{ type: String, required: true }],
    steps: [{ type: String, required: true }],
    cookingTime: { type: Number, required: true },
    difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], required: true },
    imageUrl: { type: String, default: '' },
    views: { type: Number, default: 0 },
    isHidden: { type: Boolean, default: false },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Recipe', recipeSchema);
