// STUB (do not edit). Tests set req.user directly or send header x-user: <name>|<role>.
function requireAuth(req, res, next) { if (!req.user && req.headers && req.headers['x-user']) { const [username, role] = req.headers['x-user'].split('|'); req.user = { username, role }; } return req.user ? next() : res.status(401).json({ error: 'sign in' }); }
const requireRole = roles => (req, res, next) => (roles.includes(req.user && req.user.role) ? next() : res.status(403).json({ error: 'not allowed' }));
module.exports = { requireAuth, requireRole, authenticate: requireAuth };
