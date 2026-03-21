var express = require('express');
var router = express.Router();

router.get('/', function(req, res, next) {
  res.json({
    message: 'Users route available. Use /api/admin/users for protected admin user management.',
  });
});

module.exports = router;
