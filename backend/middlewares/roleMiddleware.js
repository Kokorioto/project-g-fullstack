export const requireRole = (...roles) => {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ message: "No autenticado" });

    // Superadmin bypasses all checks
    if (user.isSuperadmin) return next();

    if (!user.role || !roles.includes(user.role)) {
      return res.status(403).json({ message: "No autorizado" });
    }
    return next();
  };
};

export const requireSuperadmin = (req, res, next) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "No autenticado" });
  if (!user.isSuperadmin) return res.status(403).json({ message: "No autorizado" });
  return next();
};

