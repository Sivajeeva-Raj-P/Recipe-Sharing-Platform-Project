var express = require('express');
var router = express.Router();

router.get('/', function(req, res, next) {
  if (req.accepts('html')) {
    return res.render('index', { title: 'Recipe Sharing Platform API' });
  }
  return res.json({ message: 'Recipe Sharing Platform API is running' });
});

router.get('/admin/login', function(req, res) {
  res.render('login', { title: 'Admin Login' });
});

router.get('/admin/home', function(req, res) {
  res.render('home', { title: 'Admin Home' });
});

router.get('/admin/recipebook', function(req, res) {
  res.render('recipebook', { title: 'Admin Recipe Book' });
});

router.get('/admin/recipedescription/:id', function(req, res) {
  res.render('recipedescription', { title: 'Recipe Description', recipeId: req.params.id });
});

router.get('/admin/usermanagement', function(req, res) {
  res.render('usermanagement', { title: 'User Management' });
});

router.get('/admin/reports', function(req, res) {
  res.render('reports', { title: 'Reports' });
});

router.get('/admin/changepassword', function(req, res) {
  res.render('changepassword', { title: 'Change Password' });
});

module.exports = router;
