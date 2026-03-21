const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Recipe = require('../models/Recipe');
const { auth, adminOnly } = require('../middleware/auth');

const router = express.Router();

const tokenFor = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });

router.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hashedPassword,
    });

    return res.status(201).json({
      message: 'Registration successful',
      token: tokenFor(user),
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Registration failed', error: error.message });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }
    if (user.isBlocked) {
      return res.status(403).json({ message: 'Your account has been blocked' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    return res.json({
      message: 'Login successful',
      token: tokenFor(user),
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Login failed', error: error.message });
  }
});

router.put('/auth/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const isMatch = await bcrypt.compare(currentPassword, req.user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    req.user.password = await bcrypt.hash(newPassword, 10);
    await req.user.save();
    return res.json({ message: 'Password updated successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Could not update password', error: error.message });
  }
});

router.get('/profile', auth, async (req, res) => {
  const recipes = await Recipe.find({ user: req.user._id }).sort({ createdAt: -1 });
  return res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      bio: req.user.bio,
      isBlocked: req.user.isBlocked,
    },
    recipes,
  });
});

router.put('/profile', auth, async (req, res) => {
  const { name, bio } = req.body;
  req.user.name = name ?? req.user.name;
  req.user.bio = bio ?? req.user.bio;
  await req.user.save();
  return res.json({ message: 'Profile updated', user: req.user });
});

router.post('/recipes', auth, async (req, res) => {
  try {
    const { title, ingredients, steps, cookingTime, difficulty, imageUrl } = req.body;
    const recipe = await Recipe.create({
      title,
      ingredients: Array.isArray(ingredients) ? ingredients : [],
      steps: Array.isArray(steps) ? steps : [],
      cookingTime,
      difficulty,
      imageUrl: imageUrl || '',
      user: req.user._id,
    });
    return res.status(201).json({ message: 'Recipe created', recipe });
  } catch (error) {
    return res.status(500).json({ message: 'Could not create recipe', error: error.message });
  }
});

router.get('/recipes', async (req, res) => {
  const query = req.query.q?.trim();
  const filters = { isHidden: false };

  if (query) {
    filters.$or = [
      { title: { $regex: query, $options: 'i' } },
      { ingredients: { $elemMatch: { $regex: query, $options: 'i' } } },
    ];
  }

  const recipes = await Recipe.find(filters)
    .populate('user', 'name')
    .sort({ createdAt: -1 });
  return res.json(recipes);
});

router.get('/recipes/user/me', auth, async (req, res) => {
  const recipes = await Recipe.find({ user: req.user._id }).sort({ createdAt: -1 });
  return res.json(recipes);
});

router.get('/recipes/:id', async (req, res) => {
  const recipe = await Recipe.findById(req.params.id).populate('user', 'name');
  if (!recipe || recipe.isHidden) {
    return res.status(404).json({ message: 'Recipe not found' });
  }
  recipe.views += 1;
  await recipe.save();
  return res.json(recipe);
});

router.put('/recipes/:id', auth, async (req, res) => {
  const recipe = await Recipe.findById(req.params.id);
  if (!recipe) {
    return res.status(404).json({ message: 'Recipe not found' });
  }
  if (recipe.user.toString() !== req.user._id.toString()) {
    return res.status(403).json({ message: 'You can edit only your recipes' });
  }

  const fields = ['title', 'ingredients', 'steps', 'cookingTime', 'difficulty', 'imageUrl'];
  fields.forEach((field) => {
    if (req.body[field] !== undefined) {
      recipe[field] = req.body[field];
    }
  });
  await recipe.save();
  return res.json({ message: 'Recipe updated', recipe });
});

router.delete('/recipes/:id', auth, async (req, res) => {
  const recipe = await Recipe.findById(req.params.id);
  if (!recipe) {
    return res.status(404).json({ message: 'Recipe not found' });
  }
  if (recipe.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Not allowed to delete this recipe' });
  }
  await recipe.deleteOne();
  return res.json({ message: 'Recipe deleted' });
});

router.get('/admin/users', auth, adminOnly, async (req, res) => {
  const users = await User.find().select('-password').sort({ createdAt: -1 });
  return res.json(users);
});

router.get('/admin/dashboard', auth, adminOnly, async (req, res) => {
  const [totalUsers, blockedUsers, totalRecipes, hiddenRecipes, topRecipes] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'user', isBlocked: true }),
    Recipe.countDocuments(),
    Recipe.countDocuments({ isHidden: true }),
    Recipe.find({ isHidden: false }).sort({ views: -1 }).limit(5).populate('user', 'name'),
  ]);

  return res.json({
    totalUsers,
    blockedUsers,
    totalRecipes,
    hiddenRecipes,
    topRecipes,
  });
});

router.patch('/admin/users/:id/block', auth, adminOnly, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }
  if (user.role === 'admin') {
    return res.status(400).json({ message: 'Cannot block an admin account' });
  }

  user.isBlocked = !user.isBlocked;
  await user.save();
  return res.json({ message: `User ${user.isBlocked ? 'blocked' : 'unblocked'}`, user });
});

router.get('/admin/users/:id/recipes', auth, adminOnly, async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }
  const recipes = await Recipe.find({ user: req.params.id }).sort({ createdAt: -1 });
  return res.json({ user, recipes });
});

router.get('/admin/recipes', auth, adminOnly, async (req, res) => {
  const query = req.query.q?.trim();
  const filters = {};
  if (query) {
    filters.$or = [
      { title: { $regex: query, $options: 'i' } },
      { ingredients: { $elemMatch: { $regex: query, $options: 'i' } } },
    ];
  }
  const recipes = await Recipe.find(filters).populate('user', 'name email').sort({ createdAt: -1 });
  return res.json(recipes);
});

router.patch('/admin/recipes/:id/toggle-hide', auth, adminOnly, async (req, res) => {
  const recipe = await Recipe.findById(req.params.id);
  if (!recipe) {
    return res.status(404).json({ message: 'Recipe not found' });
  }
  recipe.isHidden = !recipe.isHidden;
  await recipe.save();
  return res.json({ message: `Recipe ${recipe.isHidden ? 'hidden' : 'visible'}`, recipe });
});

router.get('/admin/recipes/most-viewed', auth, adminOnly, async (req, res) => {
  const recipes = await Recipe.find({ isHidden: false })
    .populate('user', 'name')
    .sort({ views: -1 })
    .limit(5);
  return res.json(recipes);
});

module.exports = router;
