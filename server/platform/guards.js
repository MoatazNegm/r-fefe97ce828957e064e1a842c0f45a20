



function forbidSystemAdmin(req, res, next) {
  if (req.user && req.user.role === 'System Administrator') {
    return res.status(403).json({
      error: 'Forbidden: System Administrator is restricted to system settings and configurations and cannot access operational production data or reports.'
    });
  }
  next();
}

module.exports = { forbidSystemAdmin };
