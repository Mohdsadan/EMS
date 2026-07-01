import jwt from "jsonwebtoken";

export const protect = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader) {
            return res.status(401).json({ error: "Authorization header missing" });
        }

        const [scheme, token] = authHeader.split(" ");

        if (scheme !== "Bearer" || !token) {
            return res.status(401).json({ error: "Invalid authorization format" });
        }

        const session = jwt.verify(token, process.env.JWT_SECRET);

        req.session = session;

        next();
    } catch (error) {
        console.log("JWT Error:", error.message);

        return res.status(401).json({
            error: error.message,
        });
    }
};

export const protectAdmin = (req, res, next) => {
    if (req.session?.role !== "ADMIN") {
        return res.status(403).json({
            error: "Admin access required",
        });
    }

    next();
};